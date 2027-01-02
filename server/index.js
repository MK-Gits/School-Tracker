/* global process */
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import pool from './db.js';
import { initDb } from './init-db.js';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

const authSessions = new Map();

const hashPassword = (password, salt = randomBytes(16).toString('hex')) => ({
  salt,
  hash: scryptSync(password, salt, 64).toString('hex'),
});

const verifyPassword = (password, salt, expectedHash) => {
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

// --- LOGIN AUTH ---
app.post('/api/auth/register', async (req, res) => {
  const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!/^[A-Za-z0-9_-]{3,50}$/.test(userId)) return res.status(400).json({ error: 'User ID must be 3-50 characters using letters, numbers, underscores, or hyphens.' });
  if (name.length < 2) return res.status(400).json({ error: 'Name must be at least 2 characters.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email.' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });

  try {
    const { salt, hash } = hashPassword(password);
    const result = await pool.query(
      `INSERT INTO auth_users (id, name, email, password_hash, password_salt)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, name, email`,
      [userId, name, email, hash, salt]
    );
    const user = result.rows[0];
    const token = randomBytes(32).toString('hex');
    authSessions.set(token, user);
    res.status(201).json({ user, token });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'That User ID or email is already in use.' });
    }
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const identifier = typeof req.body?.identifier === 'string'
    ? req.body.identifier.trim()
    : (typeof req.body?.email === 'string' ? req.body.email.trim() : '');
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  try {
    const result = await pool.query(
      `SELECT id, name, email, password_hash, password_salt
       FROM auth_users
       WHERE id = $1 OR email = LOWER($1)
       LIMIT 1`,
      [identifier]
    );
    const account = result.rows[0];
    if (!account || !verifyPassword(password, account.password_salt, account.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const user = { id: account.id, name: account.name, email: account.email };
    const token = randomBytes(32).toString('hex');
    authSessions.set(token, user);
    res.json({ user, token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/logout', (req, res) => {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (token) authSessions.delete(token);
  res.json({ loggedOut: true });
});

// --- STUDENTS ---
app.get('/api/students', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM students ORDER BY created_at ASC');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/students', async (req, res) => {
  const { id, name, grade } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO students (id, name, grade) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, grade = EXCLUDED.grade RETURNING *',
      [id, name, grade]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/students/:id', async (req, res) => {
  const { name, grade } = req.body;
  try {
    const result = await pool.query(
      'UPDATE students SET name = $1, grade = $2 WHERE id = $3 RETURNING *',
      [name, grade, req.params.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/students/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM students WHERE id = $1', [req.params.id]);
    res.json({ message: 'Student deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- SYLLABUS ---
app.get('/api/syllabus/:studentId', async (req, res) => {
  try {
    const { studentId } = req.params;
    const subjects = await pool.query('SELECT * FROM subjects WHERE student_id = $1', [studentId]);
    
    const result = [];
    for (let i = 0; i < subjects.rows.length; i++) {
      const subject = subjects.rows[i];
      const topics = await pool.query('SELECT * FROM topics WHERE subject_id = $1', [subject.id]);
      const topicsWithTasks = [];
      
      for (let j = 0; j < topics.rows.length; j++) {
        const topic = topics.rows[j];
        const tasks = await pool.query('SELECT * FROM topic_tasks WHERE topic_id = $1', [topic.id]);
        topicsWithTasks.push({
          ...topic,
          ixl: topic.ixl_code,
          homework: topic.legacy_homework,
          completedAt: topic.completed_at,
          tasks: tasks.rows.map(t => ({ id: t.id, text: t.task_text, completed: t.is_completed }))
        });
      }
      
      result.push({
        id: subject.id,
        name: subject.name,
        topics: topicsWithTasks
      });
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/syllabus/:studentId/replace', async (req, res) => {
  const { studentId } = req.params;
  const subjects = req.body || [];
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM subjects WHERE student_id = $1', [studentId]);
    
    if (Array.isArray(subjects)) {
      for (let i = 0; i < subjects.length; i++) {
        const subject = subjects[i];
        await client.query(
          'INSERT INTO subjects (id, student_id, name) VALUES ($1, $2, $3)',
          [subject.id, studentId, subject.name]
        );
        
        const topics = Array.isArray(subject.topics) ? subject.topics : [];
        for (let j = 0; j < topics.length; j++) {
          const topic = topics[j];
          await client.query(
            'INSERT INTO topics (id, subject_id, name, ixl_code, status, legacy_homework, completed_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
            [topic.id, subject.id, topic.name, topic.ixl || '', topic.status, topic.homework || '', topic.completedAt || null]
          );
          
          const tasks = Array.isArray(topic.tasks) ? topic.tasks : [];
          for (let k = 0; k < tasks.length; k++) {
            const task = tasks[k];
            await client.query(
              'INSERT INTO topic_tasks (id, topic_id, task_text, is_completed) VALUES ($1, $2, $3, $4)',
              [task.id, topic.id, task.text, task.completed]
            );
          }
        }
      }
    }
    
    await client.query('COMMIT');
    res.json({ message: 'Syllabus updated successfully' });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// --- ACTIVITIES ---
app.get('/api/activities/:studentId', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM activities WHERE student_id = $1', [req.params.studentId]);
    const formatted = result.rows.map(a => ({
      ...a,
      completedAt: a.completed_at
    }));
    res.json(formatted);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/activities/:studentId/replace', async (req, res) => {
  const { studentId } = req.params;
  const activities = req.body || [];
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM activities WHERE student_id = $1', [studentId]);
    
    if (Array.isArray(activities)) {
      for (let i = 0; i < activities.length; i++) {
        const act = activities[i];
        await client.query(
          'INSERT INTO activities (id, student_id, name, category, progress, notes, completed_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
          [act.id, studentId, act.name, act.category, act.progress, act.notes, act.completedAt || null]
        );
      }
    }
    
    await client.query('COMMIT');
    res.json({ message: 'Activities updated successfully' });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// --- STUDY NOTES ---
app.get('/api/notes/:studentId', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM study_notes WHERE student_id = $1', [req.params.studentId]);
    res.json(result.rows.map(note => ({
      id: note.id,
      title: note.title,
      content: note.content,
      formulas: note.formulas || '',
      category: note.category,
      pinned: note.pinned || false,
      createdAt: note.created_at,
      updatedAt: note.updated_at,
    })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/notes/:studentId/replace', async (req, res) => {
  const { studentId } = req.params;
  const notes = req.body || [];
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM study_notes WHERE student_id = $1', [studentId]);
    
    if (Array.isArray(notes)) {
      for (let i = 0; i < notes.length; i++) {
        const note = notes[i];
        await client.query(
          `INSERT INTO study_notes
            (id, student_id, title, content, formulas, category, pinned, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            note.id,
            studentId,
            note.title,
            note.content,
            note.formulas || '',
            note.category,
            note.pinned || false,
            note.createdAt ? new Date(note.createdAt) : new Date(),
            note.updatedAt ? new Date(note.updatedAt) : new Date(),
          ]
        );
      }
    }
    
    await client.query('COMMIT');
    res.json({ message: 'Notes updated successfully' });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// --- DIAGRAMS ---
app.get('/api/diagrams/:studentId', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM diagrams WHERE student_id = $1 ORDER BY updated_at DESC, created_at DESC', [req.params.studentId]);
    const formatted = result.rows.map(diagram => ({
      ...diagram,
      content: diagram.content ? JSON.parse(diagram.content) : { title: diagram.title || 'My Diagram', elements: [] }
    }));
    res.json(formatted);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/diagrams/:studentId/replace', async (req, res) => {
  const { studentId } = req.params;
  const diagrams = req.body || [];
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM diagrams WHERE student_id = $1', [studentId]);

    if (Array.isArray(diagrams)) {
      for (let i = 0; i < diagrams.length; i++) {
        const diagram = diagrams[i];
        const payload = {
          id: diagram.id,
          title: diagram.title || 'My Diagram',
          elements: Array.isArray(diagram.elements) ? diagram.elements : [],
          updatedAt: diagram.updatedAt || new Date().toISOString()
        };
        await client.query(
          'INSERT INTO diagrams (id, student_id, title, content, updated_at) VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)',
          [payload.id, studentId, payload.title, JSON.stringify(payload)]
        );
      }
    }

    await client.query('COMMIT');
    res.json({ message: 'Diagrams updated successfully' });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// --- DAILY TASKS ---
app.get('/api/daily/:studentId', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM daily_tasks WHERE student_id = $1', [req.params.studentId]);
    const formatted = {};
    result.rows.forEach(t => {
      const dateKey = t.task_date ? t.task_date.toISOString().split('T')[0] : t.created_at.toISOString().split('T')[0];
      if (!formatted[dateKey]) formatted[dateKey] = [];
      formatted[dateKey].push({ id: t.id, text: t.text, completed: t.is_completed });
    });
    res.json(formatted);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/daily/:studentId/replace', async (req, res) => {
  const { studentId } = req.params;
  const allDailyTasks = req.body || {};
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM daily_tasks WHERE student_id = $1', [studentId]);
    
    if (allDailyTasks && typeof allDailyTasks === 'object') {
      const entries = Object.entries(allDailyTasks);
      for (let i = 0; i < entries.length; i++) {
        const [date, tasks] = entries[i];
        if (Array.isArray(tasks)) {
          for (let j = 0; j < tasks.length; j++) {
            const task = tasks[j];
            await client.query(
              'INSERT INTO daily_tasks (id, student_id, text, is_completed, task_date) VALUES ($1, $2, $3, $4, $5)',
              [task.id, studentId, task.text, task.completed, date]
            );
          }
        }
      }
    }
    
    await client.query('COMMIT');
    res.json({ message: 'Daily tasks updated successfully' });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// --- GRADEBOOK ---
app.get('/api/grades/:studentId', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM grades WHERE student_id = $1', [req.params.studentId]);
    const tests = result.rows.map(r => ({
      id: r.id,
      subject: r.subject_name,
      name: r.test_name,
      score: r.grade_value,
      date: r.test_date ? r.test_date.toISOString().split('T')[0] : ''
    }));
    res.json(tests);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/grades/:studentId/replace', async (req, res) => {
  const { studentId } = req.params;
  const tests = req.body || [];
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM grades WHERE student_id = $1', [studentId]);
    
    if (Array.isArray(tests)) {
      for (let i = 0; i < tests.length; i++) {
        const test = tests[i];
        await client.query(
          'INSERT INTO grades (id, student_id, subject_name, test_name, grade_value, test_date) VALUES ($1, $2, $3, $4, $5, $6)',
          [test.id, studentId, test.subject, test.name, test.score, test.date || null]
        );
      }
    }
    
    await client.query('COMMIT');
    res.json({ message: 'Grades updated successfully' });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// --- TEST PRACTICE ---
app.get('/api/test-practice/:studentId', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT data FROM test_practice_sets WHERE student_id = $1 ORDER BY created_at DESC',
      [req.params.studentId]
    );
    res.json(result.rows.map(row => row.data));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/test-practice/:studentId/replace', async (req, res) => {
  const { studentId } = req.params;
  const testSets = req.body;
  if (!Array.isArray(testSets) || testSets.some(testSet =>
    !testSet || typeof testSet.id !== 'string' || !testSet.id || !Array.isArray(testSet.questions)
  )) {
    return res.status(400).json({ error: 'Test practice data must be an array of test sets with IDs and questions.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM test_practice_sets WHERE student_id = $1', [studentId]);
    for (const testSet of testSets) {
      await client.query(
        'INSERT INTO test_practice_sets (id, student_id, data) VALUES ($1, $2, $3::jsonb)',
        [testSet.id, studentId, JSON.stringify(testSet)]
      );
    }
    await client.query('COMMIT');
    res.json({ message: 'Test practice sets updated successfully' });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// --- ANALYTICS ---
const trackedPagePaths = new Set([
  '/',
  '/daily',
  '/syllabus',
  '/gradebook',
  '/activities',
  '/notes',
  '/notebook',
  '/diagram',
  '/clubs',
  '/test-practice',
  '/analytics',
  '/help',
]);

app.get('/api/analytics/:studentId/page-usage', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT page_path AS path, COUNT(*)::int AS count, MAX(visited_at) AS "lastVisited"
       FROM analytics_page_visits
       WHERE student_id = $1
       GROUP BY page_path`,
      [req.params.studentId]
    );
    res.json({ pages: result.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/analytics/:studentId/page-visits', async (req, res) => {
  const { visitId, pagePath } = req.body || {};
  if (typeof visitId !== 'string' || !visitId || visitId.length > 255 || !trackedPagePaths.has(pagePath)) {
    return res.status(400).json({ error: 'A valid visit ID and tracked page path are required.' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO analytics_page_visits (student_id, visit_id, page_path)
       VALUES ($1, $2, $3)
       ON CONFLICT (student_id, visit_id) DO NOTHING
       RETURNING id`,
      [req.params.studentId, visitId, pagePath]
    );
    res.status(result.rowCount ? 201 : 200).json({ recorded: result.rowCount > 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- CLUBS ---
app.get('/api/clubs/:studentId', async (req, res) => {
  try {
    const { studentId } = req.params;
    const clubs = await pool.query('SELECT * FROM clubs WHERE student_id = $1 ORDER BY joined_at DESC', [studentId]);
    const result = [];
    for (let i = 0; i < clubs.rows.length; i++) {
      const club = clubs.rows[i];
      const tasks = await pool.query('SELECT * FROM club_tasks WHERE club_id = $1 ORDER BY is_completed ASC, due_date ASC', [club.id]);
      const events = await pool.query('SELECT * FROM club_events WHERE club_id = $1 ORDER BY event_date ASC', [club.id]);
      const activities = await pool.query('SELECT * FROM club_activities WHERE club_id = $1 ORDER BY activity_date DESC', [club.id]);
      const updates = await pool.query('SELECT * FROM club_updates WHERE club_id = $1 ORDER BY created_at DESC', [club.id]);
      
      result.push({
        id: club.id,
        name: club.name,
        role: club.role,
        description: club.description,
        color: club.color,
        joinedAt: club.joined_at,
        tasks: tasks.rows.map(t => ({
          id: t.id,
          text: t.text,
          dueDate: t.due_date ? t.due_date.toISOString().split('T')[0] : '',
          completed: t.is_completed
        })),
        events: events.rows.map(e => ({
          id: e.id,
          title: e.title,
          date: e.event_date ? e.event_date.toISOString().split('T')[0] : '',
          location: e.location,
          notes: e.notes
        })),
        activities: activities.rows.map(a => ({
          id: a.id,
          date: a.activity_date ? a.activity_date.toISOString().split('T')[0] : '',
          hours: parseFloat(a.hours) || 0,
          description: a.description
        })),
        updates: updates.rows.map(u => ({
          id: u.id,
          title: u.title,
          content: u.content,
          createdAt: u.created_at
        }))
      });
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/clubs/:studentId/replace', async (req, res) => {
  const { studentId } = req.params;
  const clubs = req.body || [];
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM clubs WHERE student_id = $1', [studentId]);
    
    if (Array.isArray(clubs)) {
      for (let i = 0; i < clubs.length; i++) {
        const club = clubs[i];
        await client.query(
          'INSERT INTO clubs (id, student_id, name, role, description, color, joined_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
          [club.id, studentId, club.name, club.role || 'Member', club.description || '', club.color || 'primary', club.joinedAt ? new Date(club.joinedAt) : new Date()]
        );
        
        const tasks = Array.isArray(club.tasks) ? club.tasks : [];
        for (let j = 0; j < tasks.length; j++) {
          const task = tasks[j];
          await client.query(
            'INSERT INTO club_tasks (id, club_id, text, due_date, is_completed) VALUES ($1, $2, $3, $4, $5)',
            [task.id, club.id, task.text, task.dueDate ? new Date(task.dueDate) : null, task.completed || false]
          );
        }

        const events = Array.isArray(club.events) ? club.events : [];
        for (let j = 0; j < events.length; j++) {
          const event = events[j];
          await client.query(
            'INSERT INTO club_events (id, club_id, title, event_date, location, notes) VALUES ($1, $2, $3, $4, $5, $6)',
            [event.id, club.id, event.title, new Date(event.date), event.location || '', event.notes || '']
          );
        }

        const activities = Array.isArray(club.activities) ? club.activities : [];
        for (let j = 0; j < activities.length; j++) {
          const activity = activities[j];
          await client.query(
            'INSERT INTO club_activities (id, club_id, activity_date, hours, description) VALUES ($1, $2, $3, $4, $5)',
            [activity.id, club.id, new Date(activity.date), activity.hours || 0, activity.description || '']
          );
        }

        const updates = Array.isArray(club.updates) ? club.updates : [];
        for (let j = 0; j < updates.length; j++) {
          const update = updates[j];
          await client.query(
            'INSERT INTO club_updates (id, club_id, title, content, created_at) VALUES ($1, $2, $3, $4, $5)',
            [update.id, club.id, update.title, update.content, update.createdAt ? new Date(update.createdAt) : new Date()]
          );
        }
      }
    }
    
    await client.query('COMMIT');
    res.json({ message: 'Clubs updated successfully' });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// --- MIGRATION ---
app.post('/api/migrate', async (req, res) => {
  const { profiles, syllabus, activities, notes, dailyTasks, gradebook } = req.body;
  const client = await pool.connect();

  try {
    console.log('--- STARTING BULK MIGRATION (V4 - ULTRA STABLE) ---');
    await client.query('BEGIN');

    const profileList = Array.isArray(profiles) ? profiles : [];
    
    for (let pIdx = 0; pIdx < profileList.length; pIdx++) {
      const p = profileList[pIdx];
      console.log(`> CHECKPOINT 1: Student ${p.name}`);
      
      // 1. Student Profile
      await client.query(
        'INSERT INTO students (id, name, grade) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, grade = EXCLUDED.grade',
        [p.id, p.name, p.grade]
      );

      // 2. Syllabus
      console.log('  - CHECKPOINT 2: Syllabus');
      const stSyllabus = (syllabus || {})[p.id === 'default' ? 'syllabus_data' : `s_${p.id}_syllabus_data` ] || [];
      if (Array.isArray(stSyllabus)) {
        for (let i = 0; i < stSyllabus.length; i++) {
          const subject = stSyllabus[i];
          await client.query(
            'INSERT INTO subjects (id, student_id, name) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING',
            [subject.id, p.id, subject.name]
          );
          const topics = Array.isArray(subject.topics) ? subject.topics : [];
          for (let j = 0; j < topics.length; j++) {
            const topic = topics[j];
            await client.query(
              'INSERT INTO topics (id, subject_id, name, ixl_code, status, legacy_homework, completed_at) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING',
              [topic.id, subject.id, topic.name, topic.ixl || '', topic.status, topic.homework || '', topic.completedAt || null]
            );
            const tasks = Array.isArray(topic.tasks) ? topic.tasks : [];
            for (let k = 0; k < tasks.length; k++) {
              const task = tasks[k];
              await client.query(
                'INSERT INTO topic_tasks (id, topic_id, task_text, is_completed) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING',
                [task.id, topic.id, task.text, task.completed]
              );
            }
          }
        }
      }

      // 3. Activities
      console.log('  - CHECKPOINT 3: Activities');
      const stActs = (activities || {})[p.id === 'default' ? 'activities_data' : `s_${p.id}_activities_data`] || [];
      if (Array.isArray(stActs)) {
        for (let i = 0; i < stActs.length; i++) {
          const act = stActs[i];
          await client.query(
            'INSERT INTO activities (id, student_id, name, category, progress, notes, completed_at) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING',
            [act.id, p.id, act.name, act.category, act.progress, act.notes, act.completedAt || null]
          );
        }
      }

      // 4. Notes
      console.log('  - CHECKPOINT 4: Notes');
      const stNotes = (notes || {})[p.id === 'default' ? 'study_notes_data' : `s_${p.id}_study_notes_data`] || [];
      if (Array.isArray(stNotes)) {
        for (let i = 0; i < stNotes.length; i++) {
          const note = stNotes[i];
          await client.query(
            `INSERT INTO study_notes
              (id, student_id, title, content, formulas, category, pinned, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             ON CONFLICT (id) DO NOTHING`,
            [
              note.id,
              p.id,
              note.title,
              note.content,
              note.formulas || '',
              note.category,
              note.pinned || false,
              note.createdAt ? new Date(note.createdAt) : new Date(),
              note.updatedAt ? new Date(note.updatedAt) : new Date(),
            ]
          );
        }
      }

      // 5. Daily Tasks (RENAMED VARIABLE TO TEST FOR OLD FILE RUNNING)
      console.log('  - CHECKPOINT 5: Daily Tasks');
      const dailyTasksBatch = (dailyTasks || {})[p.id === 'default' ? 'daily_tasks_data' : `s_${p.id}_daily_tasks_data`] || [];
      if (Array.isArray(dailyTasksBatch)) {
        const today = new Date().toISOString().split('T')[0];
        for (let i = 0; i < dailyTasksBatch.length; i++) {
          const task = dailyTasksBatch[i];
          await client.query(
            'INSERT INTO daily_tasks (id, student_id, text, is_completed, task_date) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING',
            [task.id, p.id, task.text, task.completed, today]
          );
        }
      } else if (dailyTasksBatch && typeof dailyTasksBatch === 'object') {
        const dEntries = Object.entries(dailyTasksBatch);
        for (let i = 0; i < dEntries.length; i++) {
          const [date, tasks] = dEntries[i];
          if (Array.isArray(tasks)) {
            for (let j = 0; j < tasks.length; j++) {
              const task = tasks[j];
              await client.query(
                'INSERT INTO daily_tasks (id, student_id, text, is_completed, task_date) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING',
                [task.id, p.id, task.text, task.completed, date]
              );
            }
          }
        }
      }
      
      // 6. Grades
      console.log('  - CHECKPOINT 6: Grades');
      const stGradesRaw = (gradebook || {})[p.id === 'default' ? 'tests_data' : `s_${p.id}_tests_data`] || [];
      const stGrades = Array.isArray(stGradesRaw) ? stGradesRaw : (typeof stGradesRaw === 'object' ? Object.entries(stGradesRaw).map(([subject, data]) => ({
        id: 'legacy_' + Date.now() + Math.random(),
        subject,
        name: 'Legacy Test',
        score: data.grade,
        date: data.testDate || null
      })) : []);

      for (let i = 0; i < stGrades.length; i++) {
        const test = stGrades[i];
        await client.query(
          'INSERT INTO grades (id, student_id, subject_name, test_name, grade_value, test_date) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING',
          [test.id, p.id, test.subject, test.name || 'Test', test.score, test.date || null]
        );
      }
    }

    await client.query('COMMIT');
    console.log('--- MIGRATION SUCCESSFUL ---');
    res.json({ message: 'Migration completed successfully!' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('--- MIGRATION FAILED ---');
    console.error('Error Details:', err.message);
    res.status(500).json({ error: 'DEBUG: ' + err.message });
  } finally {
    client.release();
  }
});

const PORT = process.env.PORT || 3000;
initDb()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running on port ${PORT} and listening on 0.0.0.0`);
    });
  })
  .catch(err => {
    console.error('Failed to initialize database; server was not started:', err);
    process.exitCode = 1;
  });
