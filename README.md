# InterviewRoom — AI Mock Interview Platform

A lightweight full-stack mock interview project built with **Node.js, Express, EJS and plain CSS/JavaScript**.

The UI is intentionally simple and human-looking rather than a glossy dashboard. The project works locally without any paid AI API.

## Features

- Name-based local session (no signup friction)
- Role selection:
  - Full Stack Developer
  - Node.js Developer
  - Backend Developer
  - Frontend Developer
  - Python Developer
- Fresher and intermediate difficulty
- Technical, behavioral or mixed rounds
- 3, 5 or 7-question sessions
- One-question-at-a-time interview experience
- Optional browser speech-to-text button when supported
- Local answer evaluation with:
  - score out of 100
  - strengths
  - improvement points
  - missing concepts
  - coach note
- Interview history
- Average and best score dashboard
- JSON persistence so the project stays easy to understand
- Responsive UI

## Important note about the “AI” layer

The included evaluator is a **local scoring engine**, not an external LLM. It uses answer length, expected concepts, structure and clarity signals so the project is fully runnable without an API key.

For a production version, replace `src/evaluator.js` with an LLM call and keep the same return structure. That gives you a clean upgrade path without changing the rest of the app.

## Project structure

```text
ai-mock-interview-platform/
├── data/
│   └── interviews.json
├── public/
│   ├── css/style.css
│   └── js/interview.js
├── src/
│   ├── evaluator.js
│   ├── questionBank.js
│   └── store.js
├── views/
│   ├── partials/
│   ├── dashboard.ejs
│   ├── history.ejs
│   ├── index.ejs
│   ├── interview.ejs
│   ├── result.ejs
│   └── setup.ejs
├── .env.example
├── package.json
└── server.js
```

## Run locally

### 1. Install dependencies

```bash
npm install
```

### 2. Create `.env`

Copy `.env.example` to `.env`:

```env
PORT=3000
SESSION_SECRET=replace-this-with-a-long-random-string
```

### 3. Start the application

```bash
npm run dev
```

Or:

```bash
npm start
```

Open:

```text
http://localhost:3000
```

## How scoring works

Each answer is scored on four areas:

- Technical relevance/depth — 45 points
- Completeness — 25 points
- Structure — 15 points
- Clarity — 15 points

This is intentionally transparent and easy to modify while learning Node.js.

## Good next upgrades

1. Add MongoDB or PostgreSQL instead of JSON storage.
2. Add user registration and password hashing.
3. Connect a real LLM for dynamic interview questions and evaluation.
4. Add resume upload and generate questions from the candidate's resume.
5. Add a job-description input and tailor the round to that JD.
6. Add webcam recording and interview replay.
7. Add charts for progress across multiple attempts.
8. Add a recruiter mode that creates custom interview rounds.

## Why this is a good portfolio project

It demonstrates more than a static frontend:

- Express routing
- sessions
- server-side rendering
- form processing
- persistence
- evaluation logic
- reusable modules
- responsive frontend
- browser APIs
- real interview workflow

It is also small enough that you can explain every part of the code during an interview.
