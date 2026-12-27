# TRIZHAX IDE

**Code · Run · Create · Anywhere — Guest Mode (No Sign-In) or Google Drive Auto-Sync.**

TRIZHAX IDE is a responsive, browser-based online IDE built for **desktop, tablet, and mobile** browsers. Open it to code immediately in **Guest Mode** (local OPFS + IndexedDB storage) or sign in with **Google** for automatic **Google Drive** sync across devices.

---

## Key Features

- **Guest Mode + Optional Google Login**: Start coding immediately with no account, or sign in via OAuth 2.0 Authorization Code Flow + PKCE (`S256`) to auto-sync projects into your own Google Drive (`TRIZHAX IDE/Projects/`, `Backups/`, `Workspace/`).
- **Responsive Design (`320px` → `1920px+`)**:
  - **Desktop**: Left Activity Bar (`Explorer`, `Search`, `Git`, `Drive`, `Extensions`, `Settings`), resizable panels, multi-tab Monaco Editor, live sandboxed preview, and bottom `Terminal` / `Output` / `Problems` / `Debug Console` panel.
  - **Tablet**: Auto-collapsed sidebar with slide-over overlay drawer and touch-friendly controls.
  - **Mobile**: Dedicated compact workspace with bottom navigation (`Editor`, `Files`, `Terminal`, `Preview`, `Add-ons`), always-accessible `Run`/`Stop`, full-screen preview & terminal, and zero horizontal overflow.
- **Monaco Editor**: Offline-bundled workers, 85 built-in Monaco syntax grammars, multi-tab auto-scroll, find/replace, code folding, minimap toggle, Prettier formatting, Emmet HTML/JSX expansion, 6 dark themes, 3 icon packs, and static diagnostics markers.
- **Real Execution Runtimes (No Fake Output)**:
  - **Browser Live**: HTML, CSS, JavaScript (isolated Web Worker), TypeScript (Sucrase + Worker), React JSX/TSX (virtual module bundler + opaque-origin sandboxed iframe), Markdown (`marked` + `DOMPurify`), JSON, SVG, and Workspace Virtual Shell.
  - **WASM Local**: **Python** (Pyodide WebAssembly Worker + matplotlib plot preview) and **SQLite SQL** (`sql.js` WebAssembly with schema viewer & result tables).
  - **Cloud Linux Sandbox (`cloud-runner/`)**: Hardened Docker + Xvfb + Fluxbox + x11vnc + noVNC runner for **Python Tkinter / PyQt**, **Java / Swing**, **C / C++**, **Node.js**, **PHP**, **Ruby**, **Go**, and extensible toolchains.
- **File Manager, Storage & Local Git VCS**: Full CRUD, drag-and-drop upload & move, Zip Slip-safe ZIP import/export, OPFS + IndexedDB durable persistence, full JSON backup/restore, URL-hash sharing, and local Git (`status`, `stage`, `commit`, `branch`, inline diff).
- **Google Drive Sync Engine**: Minimal `drive.file` scope, AES-256-GCM server-side encrypted token vault, `HttpOnly` session cookies, SHA-256 deduplication (no duplicate files on save), per-file debounced autosave (1–3 s), offline queue with exponential backoff retries, conflict detection & resolution (`Save Both` / `Keep Cloud` / `Keep Local`), guest-to-Google migration (never deletes local files), cross-device pull, multi-account switching, and resumable uploads for files `> 4 MB`.
- **Extensions & Add-ons**: Documented browser-safe Extension API v1.0 ([docs/EXTENSION_API.md](docs/EXTENSION_API.md)) with built-in Color Themes, Icon Themes, Color Picker, Prettier, ESLint Static Analyzer, Emmet, Live Server, Markdown Preview, Python Tools, Code Snippets, and Local Git Tools.

---

## Prerequisites

- **Node.js** `20+` (verified on `v26.14.0`) and **npm**
- *(Optional)* **Google Cloud Console OAuth 2.0 Web Client** — only if you want Google Login + Google Drive Sync
- *(Optional)* **Docker Desktop** — only if you want the Cloud Linux & Desktop GUI (Tkinter / PyQt / Swing / C / C++ / Java / Go / PHP / Ruby) runner

---

## 1. Quick Start — Guest Mode (No Sign-In Needed)

### Install Dependencies
```bash
npm install
```

### Run in Development Mode
```bash
npm run dev
```
Open **http://localhost:5173** in your browser.

### Run the Production Build
```bash
npm run build
npm run preview
```
Open **http://localhost:4173** in your browser.

### Test on Your Phone / Tablet (Same Wi-Fi)
```bash
npm run dev -- --host
```
Vite prints a `Network:` URL (for example `http://192.168.1.25:5173`) you can open on your phone or tablet.

---

## 2. Enable Google Login + Automatic Google Drive Sync (Optional)

TRIZHAX IDE never simulates Google Sign-In or stores refresh tokens/client secrets in the browser. To connect your real Google Drive account, run the included OAuth 2.0 + PKCE backend (`server/auth-server.mjs`) alongside Vite.

### Step A — Create Google OAuth Credentials
1. Open [Google Cloud Console](https://console.cloud.google.com/) and create/select a project.
2. Enable **Google Drive API** under **APIs & Services → Library**.
3. Configure the **OAuth consent screen** and add scopes:
   - `openid`
   - `.../auth/userinfo.email`
   - `.../auth/userinfo.profile`
   - `https://www.googleapis.com/auth/drive.file`
   *(Add your email under **Test users** while in Testing mode.)*
4. Go to **Credentials → Create Credentials → OAuth client ID → Web application**:
   - **Authorized JavaScript origins**: `http://localhost:5173`
   - **Authorized redirect URIs**: `http://localhost:5173/api/auth/google/callback`

### Step B — Configure `.env`
**Windows PowerShell:**
```powershell
Copy-Item .env.example .env
```
**macOS / Linux / Git Bash:**
```bash
cp .env.example .env
```

Generate the two required secrets:
```bash
node -e "console.log('TOKEN_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('SESSION_SECRET=' + require('crypto').randomBytes(32).toString('base64url'))"
```

Edit `.env` and set:
| Variable | Purpose |
|---|---|
| `AUTH_SERVER_PORT` | Port for `server/auth-server.mjs` (default `8788`) |
| `APP_ORIGIN` | Frontend URL (`http://localhost:5173` in dev) |
| `GOOGLE_CLIENT_ID` | OAuth Web Client ID from Google Cloud Console |
| `GOOGLE_CLIENT_SECRET` | OAuth Web Client Secret (server-only, never exposed) |
| `GOOGLE_REDIRECT_URI` | Must exactly match Google Cloud Console (`http://localhost:5173/api/auth/google/callback`) |
| `TOKEN_ENCRYPTION_KEY` | 32-byte key (64 hex chars) for AES-256-GCM encrypted token storage |
| `SESSION_SECRET` | Random secret signing `HttpOnly` session & OAuth state cookies |
| `COOKIE_SECURE` | `false` on localhost HTTP, **`true` in HTTPS production** |
| `TOKEN_STORE_PATH` | Encrypted vault file path (default `./server/data/vault.enc.json`, gitignored) |

### Step C — Run Both Servers
Open **two terminals** in the project root:

**Terminal 1 — Auth & Google Drive Token Proxy:**
```bash
npm run auth-server
```

**Terminal 2 — Vite Frontend (proxies `/api/auth` & `/api/drive` automatically):**
```bash
npm run dev
```

Open **http://localhost:5173**, click **Sign in / Continue with Google** (or open the **Drive** tab in the left Activity Bar), and approve access. On first login, TRIZHAX IDE asks whether to migrate your existing local projects without deleting local copies.

> Full step-by-step setup & production deployment checklist: [docs/GOOGLE_DRIVE_SETUP.md](docs/GOOGLE_DRIVE_SETUP.md)

---

## 3. Optional Cloud Linux & Desktop GUI Runner

Needed for native languages (**C, C++, Java, Node.js, PHP, Ruby, Go**) and desktop GUI apps (**Python Tkinter, PyQt, Java Swing, etc.**) streamed over X11 + noVNC.

Requires **Docker Desktop** installed and running:
```bash
cd cloud-runner
docker compose --profile build-only build
docker compose up -d
```

Then inside TRIZHAX IDE:
1. Open **Settings → Cloud Linux & Desktop GUI Runner**.
2. Set **Runner Endpoint URL** to `http://localhost:8787`.
3. Click **Test Cloud Runner Connection**.

> Security policy & container hardening details: [cloud-runner/README.md](cloud-runner/README.md) · [cloud-runner/security-policy.md](cloud-runner/security-policy.md)

---

## 4. Available npm Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start Vite dev server at `http://localhost:5173` (with `/api/auth` & `/api/drive` proxy) |
| `npm run auth-server` | Start Google OAuth 2.0 + Drive v3 token proxy at `http://127.0.0.1:8788` |
| `npm run build` | Type-check (`tsc --noEmit`) and build production bundle to `dist/` |
| `npm run preview` | Serve production `dist/` at `http://localhost:4173` (with `/api/*` proxy) |
| `npm run typecheck` | Run TypeScript strict type checking only |
| `npm test` | Run all Vitest automated test suites (`39` tests across `7` files) |
| `npm run test:watch` | Run Vitest in watch mode |

---

## 5. Runtime Support Overview

| Tier | Languages / Tech | Setup Needed |
|---|---|---|
| **Browser Live** | HTML, CSS, JavaScript, TypeScript, React (JSX/TSX), JSON, Markdown, SVG, Virtual Shell (`bash`) | Works immediately, zero setup |
| **WASM Local** | SQLite SQL (`sql.js`), Python (Pyodide + matplotlib/numpy/scipy/pandas) | SQLite works offline; Pyodide downloads once from jsDelivr and caches via Service Worker |
| **Cloud Linux** | Node.js, C, C++, Java (incl. Swing), PHP, Ruby, Go, Python Tkinter / PyQt | Requires `cloud-runner/` Docker service |
| **Editor Highlighting Only** | Swift, Kotlin, Dart, C#, Rust, R, Perl, Scala, Lua, Objective-C, VB, Julia, Elixir, Clojure, F#, Pascal, PowerShell, Batch, GraphQL, Cypher, SPARQL, SystemVerilog, SCSS/Sass/Less, YAML/TOML/INI, etc. | Requires external compiler/toolchain in `cloud-runner/Dockerfile` to execute |

> **Honest Limitations:** Interactive `stdin` is not wired in browser Workers/Pyodide (`input()` raises a clear error) or `cloud-runner`; the Debug Console is a live expression REPL (not a DAP breakpoint debugger); only one terminal tab is mounted currently; and `npm`/`pip` interactive package install UI is not yet built.

---

## 6. Project Structure

```text
TRIZHAX IDE/
├── src/
│   ├── components/          # TopBar, ActivityBar, Mobile, Sidebar, Editor, Preview, BottomPanel, Modals
│   ├── constants/           # Languages, project templates, color & icon themes
│   ├── extensions/          # Extension API v1.0, built-in extensions, manager
│   ├── hooks/               # useMediaQuery, useResizable
│   ├── runtimes/            # JS/TS Worker, Pyodide, sql.js, web preview, Markdown, virtual shell, cloud adapter
│   ├── services/            # Local Git VCS, Prettier formatter, static linter, Emmet, share URL
│   ├── storage/             # IndexedDB (v2 schema), OPFS, storage manager, Zip Slip-safe ZIP import/export
│   ├── sync/                # Google Drive API v3 client, SHA-256 hashing, sync engine & offline queue
│   ├── types/               # Core IDE & sync TypeScript interfaces
│   └── utils/               # Path utilities, language & GUI detector, file icons
├── server/
│   ├── auth-server.mjs      # Google OAuth 2.0 + PKCE backend & AES-256-GCM encrypted token vault
│   └── auth-server.d.mts    # TypeScript declarations for tests
├── cloud-runner/            # Hardened Docker + Xvfb + Fluxbox + x11vnc + noVNC sandbox runner
├── docs/
│   ├── GOOGLE_DRIVE_SETUP.md
│   └── EXTENSION_API.md
├── tests/                   # 7 Vitest suites (39 tests: sync, OAuth, languages, GUI, security, perf, ZIP, Git)
├── .env.example             # Environment variable template (copy to .env — never commit .env)
└── vite.config.ts
```

---

## 7. Security Highlights

- Untrusted web previews execute inside an opaque-origin sandboxed iframe (`allow-scripts allow-forms allow-modals allow-downloads` — **no `allow-same-origin`**).
- ZIP imports block Zip Slip traversal (`../`, Windows drive prefixes, null bytes).
- Google OAuth uses Authorization Code + PKCE (`S256`), CSRF `state` cookies, `drive.file` minimum scope, AES-256-GCM encrypted token storage at rest, and strict per-account session isolation.
- Cloud execution runs untrusted code in isolated non-root containers (`--cap-drop=ALL`, `--read-only`, `--pids-limit=128`, CPU/RAM caps, `--network=none` for CLI runs, timeouts, rate limits).

---

## 8. Troubleshooting

- **"Auth server is not running" when clicking Sign in**: Make sure `npm run auth-server` is running in a second terminal and `.env` is configured. Check `http://localhost:5173/api/auth/config` in the browser.
- **`redirect_uri_mismatch` during Google Login**: Verify `GOOGLE_REDIRECT_URI` in `.env` **exactly** matches your Authorized Redirect URI in Google Cloud Console (`http://localhost:5173/api/auth/google/callback`).
- **Python (Pyodide) won't load offline**: Run Python once while connected to the internet so the Service Worker caches the Pyodide runtime, or self-host Pyodide and update **Settings → Pyodide CDN / Self-Host URL**.
- **Resetting local browser data**: Open the **Storage** meter at the bottom-left of the Activity Bar to export a JSON backup, clear static caches, delete individual projects, or reset local storage.
- **Note on `npm run build` chunk size warning**: Vite may print a warning because `monaco-editor` and `ts.worker` are bundled locally so the IDE works fully offline without external CDNs. This is expected.
