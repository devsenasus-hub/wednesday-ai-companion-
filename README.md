# NOVA AI — Personal AI Chatbot

NOVA AI is a modern, responsive personal AI chatbot built with **React (Vite)**, **Node.js + Express**, and the official **Google Gen AI JavaScript SDK (`@google/genai`)**. Chat history and theme preferences are stored locally in your browser's `LocalStorage`—no database or authentication setup required.

---

## Project Structure

```text
nova-ai/
├── README.md
├── backend/
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── config/
│       │   └── env.js
│       ├── routes/
│       │   └── chatRoutes.js
│       ├── services/
│       │   └── geminiService.js
│       └── server.js
└── frontend/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── components/
        │   ├── ChatHeader.jsx
        │   ├── ChatInput.jsx
        │   ├── MarkdownRenderer.jsx
        │   ├── MessageBubble.jsx
        │   ├── MessageList.jsx
        │   ├── Sidebar.jsx
        │   ├── Toast.jsx
        │   └── WelcomeScreen.jsx
        ├── services/
        │   └── api.js
        ├── styles/
        │   ├── index.css
        │   └── themes.css
        ├── utils/
        │   └── storage.js
        ├── App.jsx
        └── main.jsx
```

---

## Prerequisites

- **Node.js** `v18.18+` (recommended `v20+` or `v22+`)
- **npm** `v9+`
- A **Google Gemini API Key** from [Google AI Studio](https://aistudio.google.com/apikey)

---

## Setup & Installation

### 1. Get Your Gemini API Key
1. Visit [Google AI Studio](https://aistudio.google.com/apikey) and sign in with your Google account.
2. Click **Create API Key** and copy the generated key.

### 2. Configure & Install Backend
```bash
cd nova-ai/backend
npm install
cp .env.example .env
```
Open `nova-ai/backend/.env` and replace `your_gemini_api_key_here` with your real API key:
```env
PORT=5000
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:5173
GEMINI_API_KEY=your_actual_api_key_here
GEMINI_MODEL=gemini-4-hydrogen
```
> **Note:** You can change `GEMINI_MODEL` anytime (for example, `gemini-4-hydrogen`, `gemini-3.5-flash-lite`, or `gemini-3.8-flash`) without touching the source code.

### 3. Install Frontend
Open a second terminal:
```bash
cd nova-ai/frontend
npm install
```

---

## Running the Application Locally

1. **Start the Backend** (Terminal 1):
   ```bash
   cd nova-ai/backend
   npm run dev
   ```
   You should see: `NOVA AI backend running on http://localhost:5000`

2. **Start the Frontend** (Terminal 2):
   ```bash
   cd nova-ai/frontend
   npm run dev
   ```
   Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## Dependencies

### Backend (`backend/package.json`)
- `@google/genai` — Official Google Gen AI JavaScript SDK
- `express` — Web framework for API routes and SSE streaming
- `dotenv` — Loads environment variables from `.env`
- `cors` — Cross-Origin Resource Sharing middleware
- `express-rate-limit` — Protects API routes from excessive requests

### Frontend (`frontend/package.json`)
- `react` & `react-dom` — UI library
- `vite` & `@vitejs/plugin-react` — Fast dev server and bundler
- `react-markdown` & `remark-gfm` — Rich Markdown & table rendering
- `react-syntax-highlighter` — Syntax-highlighted code blocks
- `lucide-react` — Crisp UI icons

---

## Troubleshooting

- **"Cannot connect to NOVA AI backend"**: Ensure the backend is running on port `5000` (`npm run dev` in `backend/`) and `CLIENT_ORIGIN` in `backend/.env` matches your frontend URL (`http://localhost:5173`).
- **"GEMINI_API_KEY is missing" / 401 error**: Verify `backend/.env` exists (not just `.env.example`), has no extra quotes/spaces around the key, and restart the backend server after editing `.env`.
- **429 Rate Limit / Quota Exceeded**: You may have hit the free-tier requests-per-minute limit. Wait 30–60 seconds and click **Retry**, or switch `GEMINI_MODEL` to `gemini-3.5-flash-lite` in `backend/.env`.
- **Model not found (400/404)**: Check that `GEMINI_MODEL` in `backend/.env` is a currently supported model ID from [Google AI Studio Models](https://aistudio.google.com/docs/models) (e.g., `gemini-4-hydrogen` or `gemini-3.5-flash-lite`).
