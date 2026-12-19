import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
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
import Login from './pages/Login';

import { StudentProvider } from './context/StudentContext';
import { AuthProvider, useAuth } from './context/AuthContext';

const ProtectedLayout = ({ children }) => {
  const { auth } = useAuth();
  if (!auth) {
    return <Navigate to="/login" replace />;
  }
  return (
    <StudentProvider>
      <Layout>{children}</Layout>
    </StudentProvider>
  );
};

function App() {
  return (
    <Router>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/dashboard" element={<ProtectedLayout><Dashboard /></ProtectedLayout>} />
          <Route path="/daily" element={<ProtectedLayout><DailyTracker /></ProtectedLayout>} />
          <Route path="/syllabus" element={<ProtectedLayout><SyllabusTracker /></ProtectedLayout>} />
          <Route path="/gradebook" element={<ProtectedLayout><Gradebook /></ProtectedLayout>} />
          <Route path="/activities" element={<ProtectedLayout><ActivitiesTracker /></ProtectedLayout>} />
          <Route path="/notes" element={<ProtectedLayout><StudyNotes /></ProtectedLayout>} />
          <Route path="/notebook" element={<ProtectedLayout><GoogleNotebook /></ProtectedLayout>} />
          <Route path="/diagram" element={<ProtectedLayout><DiagramPage /></ProtectedLayout>} />
          <Route path="/clubs" element={<ProtectedLayout><ClubsTracker /></ProtectedLayout>} />
          <Route path="/test-practice" element={<ProtectedLayout><TestPractice /></ProtectedLayout>} />
          <Route path="/analytics" element={<ProtectedLayout><Analytics /></ProtectedLayout>} />
          <Route path="/help" element={<ProtectedLayout><Documentation /></ProtectedLayout>} />
        </Routes>
      </AuthProvider>
    </Router>
  );
}


export default App;
