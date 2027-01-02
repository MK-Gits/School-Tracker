const API_URL = import.meta.env.VITE_API_URL
    || `${window.location.protocol}//${window.location.hostname}:3000/api`;
const SYNC_QUEUE_KEY = 'api_sync_queue';
let flushPromise = null;

const throwIfResponseNotOk = async (response, action) => {
  if (!response.ok) {
    const responseText = await response.text();
    throw new Error(`${action} failed (${response.status}): ${responseText}`);
  }
};

const readSyncQueue = () => {
  try {
    const queue = JSON.parse(localStorage.getItem(SYNC_QUEUE_KEY) || '[]');
    return Array.isArray(queue) ? queue : [];
  } catch {
    localStorage.removeItem(SYNC_QUEUE_KEY);
    return [];
  }
};

const addToQueue = (type, studentId, data) => {
  const queue = readSyncQueue();
  // Latest version of a specific data type for a student wins
  const filtered = queue.filter(item => !(item.type === type && item.studentId === studentId));
  filtered.push({ type, studentId, data, timestamp: Date.now() });
  localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(filtered));
  window.dispatchEvent(new Event('sync_queue_updated'));
};

const addPageVisitToQueue = (studentId, visit) => {
  const queue = readSyncQueue();
  const filtered = queue.filter(item => !(
    item.type === 'analytics-page-visit' &&
    item.studentId === studentId &&
    item.data.visitId === visit.visitId
  ));
  filtered.push({ type: 'analytics-page-visit', studentId, data: visit, timestamp: Date.now() });
  localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(filtered));
  window.dispatchEvent(new Event('sync_queue_updated'));
};

const sanitizeJsonValue = (value) => {
  if (typeof value === 'string') {
    let sanitized = '';
    for (let index = 0; index < value.length; index += 1) {
      const code = value.charCodeAt(index);
      if (code >= 0xd800 && code <= 0xdbff) {
        const low = value.charCodeAt(index + 1);
        if (low >= 0xdc00 && low <= 0xdfff) {
          sanitized += String.fromCodePoint(((code - 0xd800) * 0x400) + (low - 0xdc00) + 0x10000);
          index += 1;
        } else {
          sanitized += '\uFFFD';
        }
      } else if (code >= 0xdc00 && code <= 0xdfff) {
        sanitized += '\uFFFD';
      } else if ((code >= 0 && code <= 0x1f) && code !== 0x09 && code !== 0x0a && code !== 0x0d) {
        continue;
      } else {
        sanitized += value[index];
      }
    }
    return sanitized;
  }
  if (Array.isArray(value)) return value.map(sanitizeJsonValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, sanitizeJsonValue(item)]));
  }
  return value;
};

export const api = {
  // --- SYNC MANAGEMENT ---
  getSyncQueue() {
    return readSyncQueue();
  },

  async flushSyncQueue() {
    if (flushPromise) return flushPromise;

    flushPromise = (async () => {
      const queue = this.getSyncQueue();
      if (queue.length === 0) {
        window.dispatchEvent(new Event('sync_queue_updated'));
        return;
      }

      console.log(`Attempting to sync ${queue.length} items...`);
      const remaining = [];
      let syncedPageVisit = false;

      for (const item of queue) {
        try {
          let success = false;
          switch (item.type) {
            case 'syllabus': await this.saveSyllabus(item.studentId, item.data, true); success = true; break;
            case 'activities': await this.saveActivities(item.studentId, item.data, true); success = true; break;
            case 'notes': await this.saveNotes(item.studentId, item.data, true); success = true; break;
            case 'diagrams': await this.saveDiagrams(item.studentId, item.data, true); success = true; break;
            case 'daily': await this.saveDailyTasks(item.studentId, item.data, true); success = true; break;
            case 'grades': await this.saveGrades(item.studentId, item.data, true); success = true; break;
            case 'test-practice': await this.saveTestPracticeSets(item.studentId, item.data, true); success = true; break;
            case 'clubs': await this.saveClubs(item.studentId, item.data, true); success = true; break;
            case 'analytics-page-visit': await this.recordPageVisit(item.studentId, item.data, true); success = true; syncedPageVisit = true; break;
          }
          if (!success) remaining.push(item);
        } catch (err) {
          console.error(`Failed to sync ${item.type} for ${item.studentId}`, err);
          remaining.push(item);
        }
      }

      localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(remaining));
      window.dispatchEvent(new Event('sync_queue_updated'));
      if (syncedPageVisit) window.dispatchEvent(new Event('page_usage_updated'));
    })();

    try {
      await flushPromise;
    } finally {
      flushPromise = null;
    }
  },

  // --- STUDENTS ---
  async getStudents() {
    const res = await fetch(`${API_URL}/students`);
    return res.json();
  },
  async addStudent(student) {
    const res = await fetch(`${API_URL}/students`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(student)
    });
    return res.json();
  },
  async updateStudent(id, updates) {
    const res = await fetch(`${API_URL}/students/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates)
    });
    return res.json();
  },
  async deleteStudent(id) {
    await fetch(`${API_URL}/students/${id}`, { method: 'DELETE' });
  },

  // --- SYLLABUS ---
  async getSyllabus(studentId) {
    const res = await fetch(`${API_URL}/syllabus/${studentId}`);
    return res.json();
  },
  async saveSyllabus(studentId, syllabusData, isSyncing = false) {
    try {
      const res = await fetch(`${API_URL}/syllabus/${studentId}/replace`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(syllabusData)
      });
      await throwIfResponseNotOk(res, 'Save syllabus');
      return res.json();
    } catch (err) {
      if (isSyncing) throw err;
      console.warn("Offline: Saving syllabus to sync queue");
      addToQueue('syllabus', studentId, syllabusData);
      return { offline: true };
    }
  },

  // --- ACTIVITIES ---
  async getActivities(studentId) {
    const res = await fetch(`${API_URL}/activities/${studentId}`);
    return res.json();
  },
  async saveActivities(studentId, activities, isSyncing = false) {
    try {
      const res = await fetch(`${API_URL}/activities/${studentId}/replace`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(activities)
      });
      await throwIfResponseNotOk(res, 'Save activities');
      return res.json();
    } catch (err) {
      if (isSyncing) throw err;
      console.warn("Offline: Saving activities to sync queue");
      addToQueue('activities', studentId, activities);
      return { offline: true };
    }
  },

  // --- STUDY NOTES ---
  async getNotes(studentId) {
    const res = await fetch(`${API_URL}/notes/${studentId}`);
    return res.json();
  },
  async saveNotes(studentId, notes, isSyncing = false) {
    try {
      const res = await fetch(`${API_URL}/notes/${studentId}/replace`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(notes)
      });
      await throwIfResponseNotOk(res, 'Save notes');
      return res.json();
    } catch (err) {
      if (isSyncing) throw err;
      console.warn("Offline: Saving notes to sync queue");
      addToQueue('notes', studentId, notes);
      return { offline: true };
    }
  },

  // --- DIAGRAMS ---
  async getDiagrams(studentId) {
    const res = await fetch(`${API_URL}/diagrams/${studentId}`);
    return res.json();
  },
  async saveDiagrams(studentId, diagrams, isSyncing = false) {
    try {
      const res = await fetch(`${API_URL}/diagrams/${studentId}/replace`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(diagrams)
      });
      await throwIfResponseNotOk(res, 'Save diagrams');
      return res.json();
    } catch (err) {
      if (isSyncing) throw err;
      console.warn('Offline: Saving diagrams to sync queue');
      addToQueue('diagrams', studentId, diagrams);
      return { offline: true };
    }
  },

  // --- DAILY TASKS ---
  async getDailyTasks(studentId) {
    const res = await fetch(`${API_URL}/daily/${studentId}`);
    return res.json();
  },
  async saveDailyTasks(studentId, tasks, isSyncing = false) {
    try {
      const res = await fetch(`${API_URL}/daily/${studentId}/replace`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tasks)
      });
      await throwIfResponseNotOk(res, 'Save daily tasks');
      return res.json();
    } catch (err) {
      if (isSyncing) throw err;
      console.warn("Offline: Saving daily tasks to sync queue");
      addToQueue('daily', studentId, tasks);
      return { offline: true };
    }
  },

  // --- GRADEBOOK ---
  async getGrades(studentId) {
    const res = await fetch(`${API_URL}/grades/${studentId}`);
    return res.json();
  },
  async saveGrades(studentId, grades, isSyncing = false) {
    try {
      const res = await fetch(`${API_URL}/grades/${studentId}/replace`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(grades)
      });
      await throwIfResponseNotOk(res, 'Save grades');
      return res.json();
    } catch (err) {
      if (isSyncing) throw err;
      console.warn("Offline: Saving grades to sync queue");
      addToQueue('grades', studentId, grades);
      return { offline: true };
    }
  },

  // --- TEST PRACTICE ---
  async getTestPracticeSets(studentId) {
    const res = await fetch(`${API_URL}/test-practice/${studentId}`);
    if (!res.ok) throw new Error(`Failed to load practice tests (${res.status})`);
    return res.json();
  },
  async getPageUsage(studentId) {
    const res = await fetch(`${API_URL}/analytics/${studentId}/page-usage`);
    if (!res.ok) throw new Error(`Failed to load page usage (${res.status})`);
    return res.json();
  },
  async recordPageVisit(studentId, visit, isSyncing = false) {
    try {
      const res = await fetch(`${API_URL}/analytics/${studentId}/page-visits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(visit),
      });
      if (!res.ok) throw new Error(`Failed to save page visit (${res.status}): ${await res.text()}`);
      return res.json();
    } catch (err) {
      if (isSyncing) throw err;
      if (!(err instanceof TypeError)) throw err;
      addPageVisitToQueue(studentId, visit);
      return { offline: true };
    }
  },
  async saveTestPracticeSets(studentId, testSets, isSyncing = false) {
    try {
      const sanitizedTestSets = sanitizeJsonValue(testSets);
      const res = await fetch(`${API_URL}/test-practice/${studentId}/replace`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sanitizedTestSets)
      });
      await throwIfResponseNotOk(res, 'Save practice tests');
      return res.json();
    } catch (err) {
      if (isSyncing) throw err;
      addToQueue('test-practice', studentId, sanitizeJsonValue(testSets));
      return { offline: true };
    }
  },

  // --- CLUBS ---
  async getClubs(studentId) {
    const res = await fetch(`${API_URL}/clubs/${studentId}`);
    return res.json();
  },
  async saveClubs(studentId, clubs, isSyncing = false) {
    try {
      const res = await fetch(`${API_URL}/clubs/${studentId}/replace`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(clubs)
      });
      await throwIfResponseNotOk(res, 'Save clubs');
      return res.json();
    } catch (err) {
      if (isSyncing) throw err;
      console.warn("Offline: Saving clubs to sync queue");
      addToQueue('clubs', studentId, clubs);
      return { offline: true };
    }
  },

  // --- MIGRATION ---
  async migrateData(payload) {
    const res = await fetch(`${API_URL}/migrate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  }
};
