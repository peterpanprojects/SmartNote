# Marginalia — Digital Notebook

A beautiful canvas-based digital notebook with **Supabase** backend authentication, cloud storage, and real-time persistence.

---

## 🚀 Quick Setup

### 1. Create a Supabase Project

1. Go to [supabase.com](https://supabase.com) → **New Project**
2. Copy your **Project URL** and **anon public key** from **Settings → API**

### 2. Set Your Supabase Keys

Open [`js/config.js`](js/config.js) and fill in your credentials:

```js
export const SUPABASE_URL  = 'https://YOUR_PROJECT_REF.supabase.co';
export const SUPABASE_ANON_KEY = 'YOUR_ANON_PUBLIC_KEY';
```

### 3. Run the Database Setup SQL

1. Supabase Dashboard → **SQL Editor → New Query**
2. Paste the contents of [`supabase_setup.sql`](supabase_setup.sql) and click **Run**

### 4. Create the Storage Bucket

1. Supabase Dashboard → **Storage → New Bucket**
2. Name: `canvas-pages` | Access: **Private** → Create

> The storage RLS policies are included at the bottom of `supabase_setup.sql` — run them after creating the bucket.

### 5. Set Up Auth Providers

**Email/Password:**
- Authentication → Providers → Email → Enable ✅

**Google OAuth:**
1. [Google Cloud Console](https://console.cloud.google.com) → APIs & Services → Credentials → Create OAuth 2.0 Client
   - Authorized Redirect URI: `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`
2. Supabase Dashboard → Authentication → Providers → Google → paste Client ID + Secret → Enable ✅
3. Supabase Dashboard → Authentication → URL Configuration:
   - **Site URL:** `http://localhost` (dev) or `https://yourdomain.com`
   - **Redirect URLs:** add `http://localhost/auth/callback.html`

### 6. Serve the App

You **must** serve this over HTTP (not `file://`) for Supabase Auth to work:

```bash
# Python (simplest)
python -m http.server 80

# Node.js
npx serve .

# VS Code: use the "Live Server" extension
```

Then open `http://localhost` in your browser.

---

## 📁 Project Structure

```
SmartNote/
├── index.html              ← Main app (all screens)
├── css/
│   └── style.css           ← All styles
├── js/
│   ├── config.js           ← Supabase URL + key ← EDIT THIS
│   ├── app.js              ← Entry point, auth routing, keyboard shortcuts
│   ├── auth.js             ← Sign up/in/out, Google OAuth, forgot password
│   ├── dashboard.js        ← Course CRUD, grid, stats
│   ├── editor.js           ← Canvas engine, tools, auto-save to storage
│   └── export.js           ← PDF, JPG, JSON export
├── auth/
│   ├── callback.html       ← Google OAuth redirect handler
│   └── reset.html          ← Password reset page (from email link)
├── supabase_setup.sql      ← Run this in Supabase SQL Editor
└── digital-notebook.html  ← Original single-file reference (unchanged)
```

---

## ✨ Features

| Feature | Details |
|---|---|
| 🔐 Auth | Email/password + Google OAuth via Supabase Auth |
| 📧 Email flows | Confirmation email on sign-up, password reset via email link |
| 🗄️ Database | Courses + pages stored in PostgreSQL (Supabase) |
| ☁️ Storage | Canvas pages auto-saved as PNG to Supabase Storage |
| 💾 Auto-save | Saves 1.5 seconds after each stroke with visual indicator |
| 📝 Page modes | Lined writing, graph, dotted drawing |
| 🖊 Tools | Pen, ballpoint, fountain pen, brush, marker, text, shapes, eraser |
| ↶ Undo/Redo | 40-step undo stack per page |
| 📤 Export | PDF (all pages), JPG (current page), JSON backup |
| ⌨️ Shortcuts | Ctrl+S save, Ctrl+Z undo, Ctrl+Y redo, P/B/F/H/E/T/L tool keys |

---

## 🔑 Demo Credentials

No demo account — create a real account via sign-up (a confirmation email will be sent).
