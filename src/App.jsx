import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';

import SyllabusTracker from './pages/SyllabusTracker';

// Placeholders for now
import ActivitiesTracker from './pages/ActivitiesTracker';
import StudyNotes from './pages/StudyNotes';
import DailyTracker from './pages/DailyTracker';

import Gradebook from './pages/Gradebook';
import ClubsTracker from './pages/ClubsTracker';
import DiagramPage from './pages/DiagramPage';
import GoogleNotebook from './pages/GoogleNotebook';
import TestPractice from './pages/TestPractice';
import Analytics from './pages/Analytics';
import Documentation from './pages/Documentation';

import { StudentProvider } from './context/StudentContext';

function App() {
  return (
    <Router>
      <StudentProvider>
        <Layout>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/daily" element={<DailyTracker />} />
            <Route path="/syllabus" element={<SyllabusTracker />} />
            <Route path="/gradebook" element={<Gradebook />} />
            <Route path="/activities" element={<ActivitiesTracker />} />
            <Route path="/notes" element={<StudyNotes />} />
            <Route path="/notebook" element={<GoogleNotebook />} />
            <Route path="/diagram" element={<DiagramPage />} />
            <Route path="/clubs" element={<ClubsTracker />} />
            <Route path="/test-practice" element={<TestPractice />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/help" element={<Documentation />} />
          </Routes>
        </Layout>
      </StudentProvider>
    </Router>
  );
}


export default App;
