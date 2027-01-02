import pool from './db.js';

export const initDb = async () => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Create a specific schema for our user to avoid "public" schema permission issues
    // Note: AUTHORIZATION dbuser requires the role to exist. If it doesn't, we just create the schema.
    try {
      await client.query('CREATE SCHEMA IF NOT EXISTS dbuser');
    } catch (e) {
      console.warn('Schema creation warning:', e.message);
    }
    
    await client.query('SET search_path TO dbuser');

    // Create Tables
    await client.query(`
      CREATE TABLE IF NOT EXISTS auth_users (
        id VARCHAR(255) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS students (
        id VARCHAR(255) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        grade VARCHAR(50),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS subjects (
        id VARCHAR(255) PRIMARY KEY,
        student_id VARCHAR(255) REFERENCES students(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS topics (
        id VARCHAR(255) PRIMARY KEY,
        subject_id VARCHAR(255) REFERENCES subjects(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        ixl_code VARCHAR(50),
        status VARCHAR(50) DEFAULT 'pending',
        legacy_homework TEXT,
        completed_at TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS topic_tasks (
        id VARCHAR(255) PRIMARY KEY,
        topic_id VARCHAR(255) REFERENCES topics(id) ON DELETE CASCADE,
        task_text TEXT NOT NULL,
        is_completed BOOLEAN DEFAULT false
      );

      CREATE TABLE IF NOT EXISTS activities (
        id VARCHAR(255) PRIMARY KEY,
        student_id VARCHAR(255) REFERENCES students(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        category VARCHAR(100),
        progress INTEGER DEFAULT 0,
        notes TEXT,
        completed_at TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS study_notes (
        id VARCHAR(255) PRIMARY KEY,
        student_id VARCHAR(255) REFERENCES students(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        content TEXT,
        formulas TEXT,
        category VARCHAR(100),
        pinned BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS diagrams (
        id VARCHAR(255) PRIMARY KEY,
        student_id VARCHAR(255) REFERENCES students(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        content TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS daily_tasks (
        id VARCHAR(255) PRIMARY KEY,
        student_id VARCHAR(255) REFERENCES students(id) ON DELETE CASCADE,
        text TEXT NOT NULL,
        is_completed BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      
      CREATE TABLE IF NOT EXISTS grades (
        id VARCHAR(255) PRIMARY KEY,
        student_id VARCHAR(255) REFERENCES students(id) ON DELETE CASCADE,
        subject_name VARCHAR(255) NOT NULL,
        test_name VARCHAR(255),
        grade_value VARCHAR(10),
        test_date TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS test_practice_sets (
        id VARCHAR(255) PRIMARY KEY,
        student_id VARCHAR(255) REFERENCES students(id) ON DELETE CASCADE,
        data JSONB NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS analytics_page_visits (
        id BIGSERIAL PRIMARY KEY,
        student_id VARCHAR(255) NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        visit_id VARCHAR(255) NOT NULL,
        page_path VARCHAR(100) NOT NULL,
        visited_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT analytics_page_visits_student_visit_unique UNIQUE (student_id, visit_id),
        CONSTRAINT analytics_page_visits_known_page CHECK (
          page_path IN ('/', '/daily', '/syllabus', '/gradebook', '/activities', '/notes',
            '/notebook', '/diagram', '/clubs', '/test-practice', '/analytics', '/help')
        )
      );

      CREATE INDEX IF NOT EXISTS analytics_page_visits_student_page_idx
        ON analytics_page_visits (student_id, page_path);

      CREATE INDEX IF NOT EXISTS analytics_page_visits_student_time_idx
        ON analytics_page_visits (student_id, visited_at DESC);

      CREATE TABLE IF NOT EXISTS clubs (
        id VARCHAR(255) PRIMARY KEY,
        student_id VARCHAR(255) REFERENCES students(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        role VARCHAR(100) DEFAULT 'Member',
        description TEXT,
        color VARCHAR(50) DEFAULT 'primary',
        joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS club_tasks (
        id VARCHAR(255) PRIMARY KEY,
        club_id VARCHAR(255) REFERENCES clubs(id) ON DELETE CASCADE,
        text TEXT NOT NULL,
        due_date TIMESTAMP,
        is_completed BOOLEAN DEFAULT false
      );

      CREATE TABLE IF NOT EXISTS club_events (
        id VARCHAR(255) PRIMARY KEY,
        club_id VARCHAR(255) REFERENCES clubs(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        event_date TIMESTAMP NOT NULL,
        location VARCHAR(255),
        notes TEXT
      );

      CREATE TABLE IF NOT EXISTS club_activities (
        id VARCHAR(255) PRIMARY KEY,
        club_id VARCHAR(255) REFERENCES clubs(id) ON DELETE CASCADE,
        activity_date TIMESTAMP NOT NULL,
        hours NUMERIC(5, 2) DEFAULT 0.00,
        description TEXT
      );

      CREATE TABLE IF NOT EXISTS club_updates (
        id VARCHAR(255) PRIMARY KEY,
        club_id VARCHAR(255) REFERENCES clubs(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        content TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await client.query(`
      ALTER TABLE study_notes ADD COLUMN IF NOT EXISTS formulas TEXT;
      ALTER TABLE study_notes ADD COLUMN IF NOT EXISTS pinned BOOLEAN DEFAULT FALSE;
      ALTER TABLE study_notes ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
      ALTER TABLE study_notes ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
    `);

    await client.query('COMMIT');
    console.log('Database tables initialized successfully!');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error initializing database:', error);
    throw error;
  } finally {
    client.release();
  }
};

// Auto-run if executed directly
if (process.argv[1].endsWith('init-db.js')) {
  initDb().then(() => pool.end()).catch(() => process.exit(1));
}
