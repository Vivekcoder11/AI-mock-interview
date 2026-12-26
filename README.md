# InterviewRoom — AI Mock Interview Platform

A full-stack AI mock interview and peer collaboration platform built with **React 19, Node.js, Express, MongoDB, Socket.io, WebRTC, and Google Gemini 2.5 Flash**.

Originally built with server-rendered Express + EJS and flat-file JSON storage, the platform has been upgraded to a decoupled **React SPA (Vite + React Router v7)** backed by a REST API, WebSocket signaling server, and persistent **MongoDB** database.

---

## Key Features

- **11 Engineering Tracks** across 5 categories: Full Stack, Frontend, React, Backend Systems, Node.js Core, Python, Enterprise Java, DevOps & Cloud, Data Science & ML, System Design, and DSA (`fresher` & `intermediate` tiers; `mixed`, `technical`, and `behavioral` formats).
- **Four Practice Modes**:
  - **Interactive Written Simulator**: Structured answer drafting with live word count and optional voice dictation.
  - **Live AI Video Interview Room**: Real-time webcam preview (`getUserMedia`), AI question narration (`speechSynthesis`), live voice-to-text transcription (`SpeechRecognition`), configurable **Pressure Timer**, and real-time microphone waveform visualization.
  - **Resume-Tailored Deep Dive**: Upload a PDF resume (up to 10 MB via Multer + `pdf-parse`) or paste text. Gemini extracts your skills and projects and generates custom technical & behavioral questions (with a built-in heuristic fallback when no API key is set).
  - **Peer-to-Peer Live Mock Interview**: Direct WebRTC video/audio rooms coordinated via Socket.io signaling with synchronized question selection, collaborative notes/code scratchpad, shared stopwatch timer, live chat, LAN IP invite links, and real-time interviewer scorecards.
- **4-Pillar AI Diagnostic Evaluation (Google Gemini 2.5 Flash)**:
  - Structured JSON output via `responseMimeType: 'application/json'`
  - **Technical Relevance & Depth** (0–45 pts)
  - **Completeness & Edge Cases** (0–25 pts)
  - **Structure & Organization** (0–15 pts)
  - **Clarity & Articulation** (0–15 pts)
- **Real-Time Speech & Audio Analytics**:
  - Web Audio API (`AnalyserNode`) live frequency visualization
  - Live speaking pace (**WPM**), **12 filler-word/phrase patterns** (`um`, `uh`, `like`, `you know`, `basically`, etc.), and **Fluency Score**
- **4-Tab Diagnostic Report & Export**:
  - **Performance Overview** (Concept Mastery %, WPM, Fluency, 4-pillar rubric bars)
  - **Time & Pressure** (per-question duration chart vs target timer)
  - **Speech & Delivery** (filler-word breakdown & concept coverage cloud)
  - **Questions Breakdown** (transcript, rubric split, strengths, actionable improvements, matched/missed keywords, coach tips)
  - One-click **Share Link** and **Print / PDF** export
- **Performance Dashboard**: Rolling average scores, personal bests, distinct tracks practiced, and readiness benchmarking (`Interview Ready (Strong)`, `Good Progress`, `Benchmarking Baseline`, `Ready to Practice`).
- **Authentication & Persistent Sessions**:
  - Local registration/login with `bcryptjs` password hashing and case-insensitive unique username indexing
  - **Google OAuth 2.0** sign-in (`google-auth-library`)
  - Zero-friction **Guest Candidate** mode
  - Persistent MongoDB session store (`connect-mongo`, 14-day TTL)
- **Light / Dark Theme**: Persistent UI theme switcher via `ThemeContext`.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, React Router v7, `socket.io-client`, Vanilla CSS Design System |
| **Browser APIs** | WebRTC (`RTCPeerConnection`, `getUserMedia`), Web Audio API (`AudioContext`, `AnalyserNode`), Web Speech API (`SpeechRecognition`, `speechSynthesis`) |
| **Backend** | Node.js, Express 4, Socket.io 4, Multer (in-memory PDF uploads) |
| **Database & Sessions** | MongoDB (official `mongodb` driver v7.6), `connect-mongo` |
| **AI & Documents** | Google Gemini 2.5 Flash (`@google/genai`), `pdf-parse` (v1 & v2 compatible) |
| **Authentication** | `express-session`, `bcryptjs`, `google-auth-library` |

---

## Project Structure

```text
ai-mock-interview-platform/
├── client/                              # React 19 Single Page Application (Vite)
│   ├── src/
│   │   ├── components/
│   │   │   ├── AudioWaveVisualizer.jsx  # Live mic waveform renderer
│   │   │   ├── GoogleSignInButton.jsx   # Google Identity Services wrapper
│   │   │   ├── Icons.jsx                # SVG icon components
│   │   │   ├── Navbar.jsx               # Global navigation bar
│   │   │   ├── PressureTimer.jsx        # Countdown pressure timer
│   │   │   ├── ProtectedRoute.jsx       # Route authentication guard
│   │   │   └── ThemeToggle.jsx          # Light / dark mode switch
│   │   ├── context/
│   │   │   ├── AuthContext.jsx          # User session & auth helpers
│   │   │   └── ThemeContext.jsx         # Theme persistence
│   │   ├── hooks/
│   │   │   └── useAudioAnalyzer.js      # Web Audio API, WPM & filler analyzer
│   │   ├── pages/
│   │   │   ├── LandingPage.jsx
│   │   │   ├── LoginPage.jsx
│   │   │   ├── RegisterPage.jsx
│   │   │   ├── DashboardPage.jsx
│   │   │   ├── SetupPage.jsx
│   │   │   ├── TextInterviewPage.jsx
│   │   │   ├── VideoInterviewPage.jsx
│   │   │   ├── ResumeInterviewPage.jsx
│   │   │   ├── PeerInterviewPage.jsx
│   │   │   ├── ResultPage.jsx
│   │   │   ├── HistoryPage.jsx
│   │   │   └── NotFoundPage.jsx
│   │   ├── App.jsx                      # React Router v7 layout & routes
│   │   ├── index.css                    # Design system (light & dark tokens)
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js                   # Proxies /api and /socket.io -> :3000
├── src/                                 # Backend business logic & services
│   ├── authStore.js                     # Local & Google OAuth user store
│   ├── db.js                            # MongoDB singleton & indexes
│   ├── evaluator.js                     # Gemini 2.5 Flash 4-pillar scorer
│   ├── migrate.js                       # Idempotent JSON -> MongoDB migration
│   ├── questionBank.js                  # Curated questions (~70 across 11 tracks)
│   ├── resumeGenerator.js               # Gemini resume Q generator + fallback
│   ├── resumeParser.js                  # PDF text extraction (pdf-parse v1/v2)
│   ├── rolesData.js                     # Metadata for 11 tracks & 5 categories
│   └── store.js                         # Interview persistence queries
├── views/ & public/                     # Legacy EJS templates & static assets
├── server.js                            # Express REST API, Socket.io & SPA server
├── package.json
├── .env.example
└── .gitignore
```

---

## API Endpoints

### Auth & Profile
- `GET  /api/auth/me` — Get current session user (or `null`)
- `POST /api/auth/guest` — Start an instant guest candidate session
- `POST /api/auth/register` — Register with username & password (`bcryptjs`)
- `POST /api/auth/login` — Authenticate with local credentials
- `POST /api/auth/logout` — Destroy session and clear cookie
- `GET  /api/auth/google-client-id` — Fetch public Google OAuth Client ID
- `POST /api/auth/google` — Verify Google ID token & sign in

### Interviews, Dashboard & History
- `GET  /api/roles` — List all 11 engineering tracks & categories
- `GET  /api/dashboard` — Stats, readiness level & recent interviews
- `GET  /api/history` — Full chronological interview history
- `POST /api/interview/start` — Start a new session-bound interview
- `GET  /api/interview/current` — Get active question, timer & progress
- `POST /api/interview/answer` — Evaluate answer via Gemini & advance/complete
- `POST /api/interview/quit` — Abort the active interview
- `GET  /api/result/:id` — Fetch full diagnostic report

### Resume & Peer Collaboration
- `POST /api/resume/analyze-and-start` — Parse PDF/text resume & launch tailored interview
- `GET  /api/peer/questions` — Browse question bank inside peer room
- `GET  /api/network-ip` — Return host LAN IPv4 for local network peer invites

### Socket.io Events (Peer Rooms)
- Authenticated handshake via HMAC-SHA256 join token (`auth: { token }`) issued by `POST /api/peer/rooms` or `POST /api/peer/rooms/:roomId/join`
- `room-state-init`, `peer-joined`, `peer-left`, `peer-role-updated` — Presence & late-joiner state hydration (strictly max 2 participants per room)
- `peer-signal` — Relay WebRTC SDP offers, answers & ICE candidates (with client-side ICE queuing & ICE restart recovery)
- `sync-question`, `sync-notes`, `sync-scorecard`, `sync-timer`, `sync-role`, `send-chat` — Real-time room synchronization
- `end-interview` / `room-ended` — Host-only interview termination (blocks rejoin)

### Free Production Signaling Architecture (Vercel + Render)
Vercel Serverless Functions cannot hold persistent WebSocket connections, so production peer-to-peer rooms use a **$0/month, no-credit-card** hybrid setup:
- **Vercel** hosts the React SPA, REST API, MongoDB Atlas persistence, Gemini AI, and issues short-lived HMAC-SHA256 room join tokens (`PEER_TOKEN_SECRET`).
- **Render Free Web Service** (`render.yaml` → `signaling-server/index.js`) hosts the lightweight stateless Socket.IO signaling server with **zero database or AI secrets**.
- **Video, audio, and screen share** travel directly peer-to-peer over encrypted WebRTC (`STUN`, plus optional `TURN_*` env vars).

**Free-tier limitations to know:**
- Render Free instances spin down after 15 minutes of inactivity; the first connection after sleep takes ~30–60 seconds to wake up (the UI shows a waking-up indicator and retries automatically).
- Public STUN servers connect most home, Wi-Fi, and mobile networks directly; strict corporate/symmetric NAT firewalls may require optional TURN relay credentials (`TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL`).

---

## Getting Started

### 1. Prerequisites
- **Node.js** v18+ (tested on v24)
- **MongoDB** running locally (`mongodb://localhost:27017`) or a **MongoDB Atlas** URI

### 2. Environment Configuration
Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

```env
PORT=3000
SESSION_SECRET=replace-this-with-a-long-random-string
GEMINI_API_KEY=your-gemini-api-key-here
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB=interviewroom
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret
```

### 3. Install Dependencies

```bash
npm install
npm install --prefix client
```

### 4. *(Optional)* Migrate Legacy JSON Data to MongoDB

```bash
node src/migrate.js
```

### 5. Run in Development Mode

```bash
npm run dev
```

Open **[http://localhost:5173](http://localhost:5173)** (Vite proxies `/api` and `/socket.io` to Express on port `3000`).

### 6. Build & Run in Production

```bash
npm run build
npm start
```

Open **[http://localhost:3000](http://localhost:3000)**.

### Additional Scripts

| Script | Description |
| :--- | :--- |
| `npm run server` | Run backend only with `node --watch server.js` |
| `npm run client` | Run Vite React dev server only |
| `npm run share` | Run backend + frontend + `localtunnel` for remote peer testing |
| `npm run build` | Build production React bundle into `client/dist` |

---

## License

MIT
