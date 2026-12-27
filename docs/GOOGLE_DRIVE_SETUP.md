# Google Login + Automatic Google Drive Sync Setup Guide

TRIZHAX IDE uses **OAuth 2.0 Authorization Code Flow with PKCE (`S256`)** via a dedicated Node.js backend (`server/auth-server.mjs`).

- **Minimum scope requested:** `openid email profile https://www.googleapis.com/auth/drive.file`
- **No client secret in the browser.**
- **No refresh tokens in `localStorage`.**
- **Tokens are encrypted at rest with AES-256-GCM** using `TOKEN_ENCRYPTION_KEY` and bound to an `HttpOnly; SameSite=Lax` session cookie.
- **Files live in the user's own My Drive** under `TRIZHAX IDE/Projects/`, `Backups/`, and `Workspace/`.
- **Guest Mode always works without signing in.**

---

## Step 1 — Create a Google Cloud Project & Enable Drive API

1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project (e.g., `TRIZHAX IDE`).
3. Go to **APIs & Services → Library**.
4. Search for **Google Drive API** and click **Enable**.

## Step 2 — Configure OAuth Consent Screen

1. Go to **APIs & Services → OAuth consent screen** (or **Google Auth Platform → Branding / Audience**).
2. Choose **External** (for any Google account) or **Internal** (Workspace org).
3. Fill in:
   - **App name:** `TRIZHAX IDE`
   - **User support email:** your email
   - **Developer contact email:** your email
4. Under **Scopes / Data Access**, add:
   - `openid`
   - `.../auth/userinfo.email`
   - `.../auth/userinfo.profile`
   - `https://www.googleapis.com/auth/drive.file` *(non-sensitive minimal scope — only files created/opened by TRIZHAX IDE!)*
5. While in **Testing** publishing status, add your Google account(s) under **Test users**.

## Step 3 — Create OAuth 2.0 Web Client Credentials

1. Go to **APIs & Services → Credentials → + Create Credentials → OAuth client ID**.
2. Application type: **Web application**.
3. Name: `TRIZHAX IDE Web`.
4. **Authorized JavaScript origins:**
   - `http://localhost:5173`
   - *(and your production HTTPS origin, e.g. `https://ide.yourdomain.com`)*
5. **Authorized redirect URIs:**
   - `http://localhost:5173/api/auth/google/callback`
   - *(and your production HTTPS callback, e.g. `https://ide.yourdomain.com/api/auth/google/callback`)*
6. Copy the **Client ID** and **Client Secret**.

## Step 4 — Configure `.env`

Copy `.env.example` to `.env` in the project root:

```powershell
Copy-Item .env.example .env
```

Generate cryptographic keys:

```powershell
node -e "console.log('TOKEN_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('SESSION_SECRET=' + require('crypto').randomBytes(32).toString('base64url'))"
```

Fill in `.env`:
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `TOKEN_ENCRYPTION_KEY`
- `SESSION_SECRET`
- `GOOGLE_REDIRECT_URI=http://localhost:5173/api/auth/google/callback`
- `APP_ORIGIN=http://localhost:5173`

*(Never commit `.env` or `server/data/vault.enc.json` to Git!)*

## Step 5 — Start Both Servers

Terminal 1 (Auth + Drive Token Proxy Server):
```powershell
npm run auth-server
```

Terminal 2 (Vite Frontend with `/api/auth` & `/api/drive` proxy):
```powershell
npm run dev
```

Open **http://localhost:5173** and click **Continue with Google** in the top toolbar!

## Step 6 — Production Deployment Checklist

- Set `COOKIE_SECURE=true` and serve over **HTTPS** behind a reverse proxy (Nginx, Caddy, Cloudflare).
- Set `APP_ORIGIN` and `GOOGLE_REDIRECT_URI` to your exact HTTPS domain.
- Store `TOKEN_ENCRYPTION_KEY` and `SESSION_SECRET` in a secret manager (AWS Secrets Manager, GCP Secret Manager, Vault, Fly secrets) — rotate cleanly.
- Move `vault.enc.json` storage to PostgreSQL/Redis with encrypted columns for multi-instance horizontal scaling.
- Submit the OAuth app for Google verification if serving public users beyond the 100 test-user cap.

## Drive Folder Structure Created Automatically

```
My Drive/
└── TRIZHAX IDE/
    ├── Projects/
    │   └── <Project Name>/
    │       ├── src/
    │       ├── assets/
    │       ├── tests/
    │       └── ...
    ├── Backups/
    └── Workspace/
```

## Security Guarantees
- Server enforces **strict session → Google `sub` account isolation** on every `/api/drive/*` request.
- Switching between multiple Google accounts creates isolated vault slots keyed by `sub`.
- Revoked permissions (`401` / `invalid_grant`) immediately notify the client to reconnect without losing local files.
- Guest projects are **never** deleted during migration to Google Drive.
