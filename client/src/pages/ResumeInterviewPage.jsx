import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';

export default function ResumeInterviewPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [inputMode, setInputMode] = useState('upload'); // 'upload' | 'paste'
  const [selectedFile, setSelectedFile] = useState(null);
  const [pastedText, setPastedText] = useState('');
  const [questionCount, setQuestionCount] = useState(5);
  const [interviewMode, setInterviewMode] = useState('video'); // 'video' | 'text'

  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [error, setError] = useState(null);
  const [dragOver, setDragOver] = useState(false);

  const handleFileDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      validateAndSetFile(file);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      validateAndSetFile(e.target.files[0]);
    }
  };

  const validateAndSetFile = (file) => {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setError('Please upload a PDF file (.pdf).');
      return;
    }
    if (file.size === 0) {
      setError('The selected PDF file is empty. Please choose another PDF or paste your resume text.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('File size exceeds 10MB limit.');
      return;
    }
    setError(null);
    setSelectedFile(file);
  };

  const handleStart = async (e) => {
    e.preventDefault();
    setError(null);

    if (inputMode === 'upload' && !selectedFile) {
      setError('Please select or drop a PDF resume first.');
      return;
    }
    if (inputMode === 'paste' && pastedText.trim().length < 50) {
      setError('Please paste your resume text (at least 50 characters).');
      return;
    }

    setLoading(true);
    setLoadingStep('📄 Parsing resume projects and claimed skills...');

    const formData = new FormData();
    if (inputMode === 'upload') {
      formData.append('resumeFile', selectedFile);
    } else {
      formData.append('resumeText', pastedText);
    }
    formData.append('count', questionCount);
    formData.append('mode', interviewMode);

    let stepTimer = null;
    try {
      stepTimer = setTimeout(() => {
        setLoadingStep('🧠 Gemini 2.5 Flash is tailoring custom project questions...');
      }, 1500);

      const res = await fetch('/api/resume/analyze-and-start', {
        method: 'POST',
        credentials: 'include',
        body: formData
      });

      const rawText = await res.text();
      let data = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }

      if (!res.ok || !data.success) {
        if (res.status === 401) {
          setError('Session expired or unauthorized. Redirecting to sign in...');
          setTimeout(() => navigate('/login', { state: { from: { pathname: '/resume-interview' } } }), 1200);
          return;
        }
        throw new Error(data.error || `Resume analysis failed (HTTP ${res.status}). Please try again.`);
      }

      setLoadingStep('🚀 Entering your personalized simulation room...');
      setTimeout(() => {
        if (data.mode === 'video') {
          navigate('/interview/video');
        } else {
          navigate('/interview');
        }
      }, 600);
    } catch (err) {
      setError(err.message || 'An error occurred during resume analysis.');
      setLoading(false);
    } finally {
      if (stepTimer) clearTimeout(stepTimer);
    }
  };

  return (
    <div className="page-shell resume-page-shell">
      <div className="setup-header">
        <div className="eyebrow-badge">
          <span className="dot"></span>
          <span>Personalized Interview Engine</span>
        </div>
        <h1>Resume-Tailored Mock Interview</h1>
        <p className="muted">
          Upload your resume. Our AI inspects your actual technical projects, technologies,
          and internships to grill you with custom, project-specific interview questions.
        </p>
      </div>

      {error && (
        <div className="alert-banner error">
          <span>⚠️ {error}</span>
        </div>
      )}

      {loading ? (
        <div className="resume-loading-card panel">
          <div className="spinner"></div>
          <h2>Analyzing Your Resume</h2>
          <p className="loading-step-text">{loadingStep}</p>
          <div className="loading-sub-info">
            <span>Extracting tech stack</span> · <span>Analyzing architecture</span> · <span>Formulating interview rubric</span>
          </div>
        </div>
      ) : (
        <form onSubmit={handleStart} className="resume-form">
          {/* INPUT SELECTION TABS */}
          <div className="input-mode-tabs">
            <button
              type="button"
              onClick={() => setInputMode('upload')}
              className={`mode-tab ${inputMode === 'upload' ? 'active' : ''}`}
            >
              📁 Upload PDF Resume
            </button>
            <button
              type="button"
              onClick={() => setInputMode('paste')}
              className={`mode-tab ${inputMode === 'paste' ? 'active' : ''}`}
            >
              📝 Paste Resume Text
            </button>
          </div>

          {/* DROPZONE OR TEXTAREA */}
          <section className="resume-input-section panel">
            {inputMode === 'upload' ? (
              <div
                className={`dropzone ${dragOver ? 'drag-over' : ''} ${selectedFile ? 'has-file' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleFileDrop}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf"
                  onChange={handleFileChange}
                  style={{ display: 'none' }}
                />

                {selectedFile ? (
                  <div className="selected-file-preview">
                    <div className="file-icon">📄</div>
                    <div className="file-meta">
                      <strong>{selectedFile.name}</strong>
                      <span>{(selectedFile.size / 1024).toFixed(1)} KB · PDF Document</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setSelectedFile(null); }}
                      className="file-remove-btn"
                    >
                      ✕ Remove
                    </button>
                  </div>
                ) : (
                  <div className="dropzone-content">
                    <div className="upload-cloud-icon">☁️</div>
                    <h3>Drag & Drop your Resume PDF here</h3>
                    <p className="muted">or click to browse from your device (Max 10MB)</p>
                    <span className="file-format-badge">Supported Format: PDF</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="paste-area-wrap">
                <label className="field-label">Paste Your Resume Content</label>
                <textarea
                  rows={9}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="Paste your education, skills, work experience, and project descriptions here..."
                  className="resume-textarea"
                />
              </div>
            )}
          </section>

          {/* CONFIGURATION OPTIONS */}
          <div className="setup-dual-grid">
            <section className="setup-section panel">
              <div className="step-label">Step 2</div>
              <h2>Question Count</h2>
              <p className="section-sub">Choose how many project-specific questions you want.</p>

              <div className="count-pill-selector">
                {[3, 5, 8].map(count => (
                  <button
                    type="button"
                    key={count}
                    onClick={() => setQuestionCount(count)}
                    className={`count-pill ${questionCount === count ? 'active' : ''}`}
                  >
                    <span className="count-num">{count}</span>
                    <span className="count-unit">Questions (~{count * 4} min)</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="setup-section panel">
              <div className="step-label">Step 3</div>
              <h2>Practice Interface</h2>
              <p className="section-sub">Select your interview simulation format.</p>

              <div className="mode-selector-grid">
                <label className={`mode-card ${interviewMode === 'video' ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="mode"
                    value="video"
                    checked={interviewMode === 'video'}
                    onChange={() => setInterviewMode('video')}
                  />
                  <div className="mode-icon">🎥</div>
                  <div className="mode-info">
                    <strong>Live Video Room</strong>
                    <p>Webcam preview, AI voice prompts, and live speech recognition.</p>
                  </div>
                </label>

                <label className={`mode-card ${interviewMode === 'text' ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="mode"
                    value="text"
                    checked={interviewMode === 'text'}
                    onChange={() => setInterviewMode('text')}
                  />
                  <div className="mode-icon">📝</div>
                  <div className="mode-info">
                    <strong>Interactive Text Mode</strong>
                    <p>Written response interface with optional mic dictation.</p>
                  </div>
                </label>
              </div>
            </section>
          </div>

          {/* SUBMIT */}
          <div className="setup-actions">
            <button type="submit" disabled={loading} className="button primary xl full-width">
              🚀 Analyze Resume & Launch Personalized Mock Interview
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
