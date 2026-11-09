# MaVi AI Interview Platform

A full-stack, AI-powered interview preparation and technical assessment platform featuring live mock interviews, HR simulation, resume intelligence & ATS analysis, skill intelligence gap detection, and community discussions.

---

## 🛠 Tech Stack

- **Backend**: Node.js, Express, MongoDB (Mongoose), Socket.io, Google Gemini AI (`@google/generative-ai`), JWT authentication, Winston.
- **Frontend**: React 19, Vite, Tailwind CSS, Recharts, React Router, Socket.io-client.

---

## 🚀 Quick Setup & Getting Started

### Prerequisites

- **Node.js**: v18+ (tested on v22)
- **MongoDB**: Running locally on `localhost:27017` (e.g., via MongoDB Community Server or MongoDB Compass)
- **Google Gemini API Key**: For AI question generation and evaluation (already configured in `backend/.env`)

---

### 1. Installation

Install dependencies for both backend and frontend:

```bash
npm run setup
```

Or install individually:

```bash
cd backend && npm install
cd ../frontend && npm install
```

---

### 2. Environment Configuration

#### Backend (`backend/.env`):
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://localhost:27017/mavi-interview
JWT_SECRET=your_jwt_secret_key_here
JWT_EXPIRES_IN=15m
JWT_REFRESH_SECRET=your_refresh_secret_key_here
JWT_REFRESH_EXPIRES_IN=7d
GEMINI_API_KEY=your_gemini_api_key
GEMINI_API_URL=https://api.generativeai.googleapis.com/v1
CLIENT_URL=http://localhost:5173
```

#### Frontend (`frontend/.env`):
```env
VITE_API_URL=http://localhost:5000
```

---

### 3. Running the Application

#### Start Backend:
```bash
npm run dev:backend
# or
cd backend && npm run dev
```
Backend runs at `http://localhost:5000`.

#### Start Frontend:
```bash
npm run dev:frontend
# or
cd frontend && npm run dev
```
Frontend runs at `http://localhost:5173`.

---

### 4. Build & Verification

```bash
# Build frontend
npm run build:frontend

# Lint frontend
npm run lint:frontend
```

---

## 📂 Project Structure

```
MaviAI-INterview/
├── backend/
│   ├── config/          # Database, CORS, Environment configurations
│   ├── controllers/     # API request handlers
│   ├── middleware/      # Auth, rate-limiter, error handling
│   ├── models/          # Mongoose data models
│   ├── routes/          # Express route definitions
│   ├── services/        # Business logic & AI/OpenAI services
│   ├── sockets/         # Real-time WebSocket signaling
│   ├── src/ai/          # Gemini AI integration, prompts, and analyzers
│   └── server.js        # Express application entrypoint
├── frontend/
│   ├── src/
│   │   ├── api/         # Axios instance & API service calls
│   │   ├── components/  # Reusable UI components
│   │   ├── context/     # Auth and Theme providers
│   │   ├── pages/       # Route page components
│   │   └── utils/       # Helpers and constants
│   ├── index.html       # Vite HTML entrypoint
│   └── vite.config.js   # Vite configuration and API proxy
└── package.json         # Root workspace scripts
```

