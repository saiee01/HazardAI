# Deployment Guide: AI-Powered Multi-Hazard Prediction & Evacuation System

This guide outlines deployment options for production hosting across both backend (FastAPI + ML Models) and frontend (React + Vite SPA).

---

## Architecture Overview

```
[ User Browser ]
       │
       ▼ (HTTPS)
┌──────────────────────────────────────┐
│  Frontend (Vercel / Netlify / CDN)   │
│  - React 18, Vite, TypeScript        │
│  - Leaflet Map & Recharts Dashboard  │
│  - Env: VITE_API_BASE_URL            │
└──────────────────┬───────────────────┘
                   │
                   ▼ (REST JSON via HTTPS)
┌──────────────────────────────────────┐
│  Backend (Render / Railway / Docker) │
│  - Python 3.10 + FastAPI + Uvicorn   │
│  - Pre-trained Random Forest Models  │
│  - OpenStreetMap Evacuation Graph    │
│  - cKDTree Terrain Lookup Engine     │
└──────────────────────────────────────┘
```

---

## 1. Backend Deployment

### Option A: Render.com (Recommended)
1. Fork or push this repository to GitHub.
2. In Render, select **New Blueprint** and point to `render.yaml`, or create a **Web Service**:
   - **Environment:** `Python 3`
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path:** `/health`
3. Add Environment Variable:
   - `PYTHON_VERSION`: `3.10.10`
4. The deployed URL will be: `https://your-service-name.onrender.com`.

### Option B: Railway.app
1. Link your repository in Railway.
2. Railway detects the root `Dockerfile` and `railway.json`.
3. Set the public domain in the Networking settings.

### Option C: Containerized Docker (Self-Hosted / VPS / AWS EC2)
```bash
docker build -t hazard-prediction-backend .
docker run -d -p 8000:8000 --name hazard-api hazard-prediction-backend
```

---

## 2. Frontend Deployment

### Option A: Vercel (Recommended)
1. In Vercel, click **Add New Project** and select your repository.
2. Set **Root Directory** to `frontend`.
3. Framework Preset: `Vite`.
4. Build Command: `npm run build`
5. Output Directory: `dist`
6. Add Environment Variable:
   - `VITE_API_BASE_URL`: `https://your-backend-app.onrender.com` (your deployed backend URL)
7. SPA client routes (`/landslide`, `/map`, `/evacuation`) are handled automatically by `frontend/vercel.json`.

### Option B: Netlify
1. Link repository in Netlify.
2. Set Base Directory to `frontend`.
3. Build Command: `npm run build`
4. Publish Directory: `frontend/dist`
5. Add Environment Variable:
   - `VITE_API_BASE_URL`: `https://your-backend-app.onrender.com`
6. `frontend/netlify.toml` handles single-page-app redirects.

---

## 3. Production Verification Checklist

- [ ] `GET /health` returns `status: "ok"` and confirms both models loaded.
- [ ] `POST /predict/wildfire` returns genuine probability and risk classification.
- [ ] `POST /predict/landslide` returns genuine probability and risk classification.
- [ ] `POST /route/evacuate` calculates dynamic route on OSM graph.
- [ ] `POST /recommend/homestays` evaluates MCDA accommodation safety scores.
- [ ] Leaflet map loads `/uttarakhand_boundary.geojson` without CORS or 404 errors.
- [ ] No hardcoded `localhost:8000` URLs remaining in production bundle.

