import React from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ProtectedRoute from './components/ProtectedRoute';
import Navbar from './components/Navbar';

import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import SetupPage from './pages/SetupPage';
import TextInterviewPage from './pages/TextInterviewPage';
import VideoInterviewPage from './pages/VideoInterviewPage';
import PeerInterviewPage from './pages/PeerInterviewPage';
import ResultPage from './pages/ResultPage';
import HistoryPage from './pages/HistoryPage';
import ResumeInterviewPage from './pages/ResumeInterviewPage';
import NotFoundPage from './pages/NotFoundPage';

function AppLayout() {
  const location = useLocation();
  // Hide standard Navbar on the full-screen Video Interview room
  const isVideoRoom = location.pathname.startsWith('/interview/video');

  return (
    <div className="app-container">
      {!isVideoRoom && <Navbar />}
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* Protected Routes */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/setup"
          element={
            <ProtectedRoute>
              <SetupPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/resume-interview"
          element={
            <ProtectedRoute>
              <ResumeInterviewPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/interview"
          element={
            <ProtectedRoute>
              <TextInterviewPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/interview/video"
          element={
            <ProtectedRoute>
              <VideoInterviewPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/peer-interview"
          element={
            <ProtectedRoute>
              <PeerInterviewPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/result/:id"
          element={
            <ProtectedRoute>
              <ResultPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/history"
          element={
            <ProtectedRoute>
              <HistoryPage />
            </ProtectedRoute>
          }
        />

        {/* 404 Route */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppLayout />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
