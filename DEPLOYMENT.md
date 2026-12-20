# EDGE JOURNAL — Deployment Guide (Render + Vercel + Supabase)

This repository is pre-configured for:
- **Backend API** → **Render** (`render.yaml`)
- **Frontend SPA** → **Vercel** (`vercel.json`)
- **Database, Auth & Private Screenshot Storage** → **Supabase**

---

## 1. Deploy Backend on Render

1. Push this repository to GitHub (confirm `.gitignore` excludes `backend/.env`).
2. In **Render Dashboard → New → Blueprint**, connect your repo (it auto-detects `render.yaml`).
   - *Or* create a **Web Service** manually with:
     - **Root Directory**: *(leave BLANK — required so backend can import `shared/financeEngine.js`)*
     - **Runtime**: `Node`
     - **Build Command**: `npm --prefix backend install`
     - **Start Command**: `npm --prefix backend start`
     - **Health Check Path**: `/api/health`
3. Set these **Environment Variables** on Render:
   | Key | Value |
   | --- | --- |
   | `NODE_ENV` | `production` |
   | `STORAGE_MODE` | `supabase` |
   | `SUPABASE_URL` | Your Supabase project URL |
   | `SUPABASE_ANON_KEY` | Your Supabase publishable/anon key |
   | `FRONTEND_ORIGIN` | Your Vercel URL (add after Step 2, e.g. `https://edge-journal.vercel.app`) |

   > You do **not** need `SUPABASE_SERVICE_ROLE_KEY` in production because all backend queries run strictly as the authenticated user under Supabase RLS.

4. Once deployed, confirm:
   `https://<your-render-service>.onrender.com/api/health`
   returns `"status": "ok"` and `"storage_mode": "supabase"`.

---

## 2. Deploy Frontend on Vercel

1. In **Vercel Dashboard → Add New → Project**, import the same GitHub repository.
2. **Root Directory**: *(leave BLANK — repo root `vercel.json` handles build and SPA rewrites automatically so `../shared/financeEngine.js` resolves cleanly)*.
   - **Install Command**: `npm --prefix frontend install` *(auto-loaded from `vercel.json`)*
   - **Build Command**: `npm --prefix frontend run build` *(auto-loaded from `vercel.json`)*
   - **Output Directory**: `frontend/dist` *(auto-loaded from `vercel.json`)*
3. Add this **Environment Variable** on Vercel:
   | Key | Value |
   | --- | --- |
   | `VITE_API_URL` | `https://<your-render-service>.onrender.com` *(no trailing slash)* |
4. Click **Deploy**.

---

## 3. Connect CORS & Supabase Auth URLs

1. Back in **Render → Environment**:
   Set `FRONTEND_ORIGIN` to your exact Vercel URL (comma-separate if you have a custom domain or preview wildcard):
   ```env
   FRONTEND_ORIGIN=https://your-app.vercel.app
   ```
   Save & trigger a redeploy if Render doesn't auto-redeploy.

2. In **Supabase Dashboard → Authentication → URL Configuration**:
   - **Site URL**: `https://your-app.vercel.app`
   - **Redirect URLs**: Add `https://your-app.vercel.app/**` (and `http://localhost:5173/**` if still testing locally).

3. **Optional — Cold starts on Render Free Tier**:
   Render free web services spin down after 15 minutes of inactivity (first request takes ~30–50s). That is normal on the free tier.

---

## 4. Verify Production

1. Open `https://your-app.vercel.app`.
2. Sign up / Sign in (confirm network calls go to `https://<your-render-service>.onrender.com/api/...`).
3. Refresh directly on `/journal` and `/analytics` (confirm no Vercel 404).
4. Create a trade, upload a screenshot, and verify persistence across reloads.
