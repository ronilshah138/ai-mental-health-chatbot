# Mental Health Chatbot (FastAPI + Simple Frontend)

This project is a beginner-friendly mental health chatbot demo with:
- A FastAPI backend (`/chat`, `/health`)
- A simple frontend chat UI

## Backend

```bash
cd /Users/ronilshah/Desktop/Projects/mental-health-chatbot/backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export GEMINI_API_KEY="your_api_key_here"
python -m uvicorn main:app --reload
```

Test the API:
```bash
curl -X POST http://127.0.0.1:8000/chat \
  -H "Content-Type: application/json" \
  -d '{"message":"Hi"}'
```

Health check:
```bash
curl http://127.0.0.1:8000/health
```

## Frontend

Open this file in your browser:
```
/Users/ronilshah/Desktop/Projects/mental-health-chatbot/frontend/index.html
```

If your browser blocks `file://` to `http://127.0.0.1:8000`, use a local
static server (example):
```bash
cd /Users/ronilshah/Desktop/Projects/mental-health-chatbot/frontend
python -m http.server 5173
```
Then open:
```
http://127.0.0.1:5173
```

### Optional: Vite dev server

```bash
cd /Users/ronilshah/Desktop/Projects/mental-health-chatbot/frontend
npm install
npm run dev
```

## Deploy (Quick Guide)

### Backend (Render)
1. Create a new **Web Service**.
2. Root directory: `backend`
3. Build command:
```bash
pip install -r requirements.txt
```
4. Start command:
```bash
uvicorn main:app --host 0.0.0.0 --port 10000
```
5. After deploy, note your backend URL (example: `https://your-service.onrender.com`).

### Frontend (Netlify)
1. Create a new **Site** from the `frontend` folder.
2. Build command:
```bash
npm install && npm run build
```
3. Publish directory: `dist`
4. Update the fetch URL in `frontend/index.html` to your Render URL.

### CORS (if needed)
If deploying to a specific frontend URL, replace `allow_origins=["*"]` in
`backend/main.py` with the exact domain for better security.
