
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function loadDotEnv() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}
loadDotEnv();

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const OAUTH_SCOPES = ['openid', 'email', 'profile', DRIVE_SCOPE].join(' ');
const RESUMABLE_THRESHOLD_BYTES = 4 * 1024 * 1024;
const MAX_UPLOAD_BODY_BYTES = 50 * 1024 * 1024;

export function parseEncryptionKey(raw) {
  if (!raw) return null;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, 'hex');
  try {
    const b64 = Buffer.from(raw, 'base64');
    if (b64.length === 32) return b64;
  } catch {
  }
  if (raw.length >= 32) {
    return crypto.createHash('sha256').update(raw).digest();
  }
  return null;
}

export function encryptJson(obj, keyBuf) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuf, iv);
  const plaintext = Buffer.from(JSON.stringify(obj), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({
    v: 1,
    alg: 'aes-256-gcm',
    iv: iv.toString('base64url'),
    tag: tag.toString('base64url'),
    ct: encrypted.toString('base64url'),
  });
}

export function decryptJson(payloadStr, keyBuf) {
  const env = JSON.parse(payloadStr);
  if (!env || env.v !== 1 || env.alg !== 'aes-256-gcm') {
    throw new Error('Unsupported encrypted vault format.');
  }
  const iv = Buffer.from(env.iv, 'base64url');
  const tag = Buffer.from(env.tag, 'base64url');
  const ct = Buffer.from(env.ct, 'base64url');
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuf, iv);
  decipher.setAuthTag(tag);
  const out = Buffer.concat([decipher.update(ct), decipher.final()]);
  return JSON.parse(out.toString('utf8'));
}

function hmacSign(value, secret) {
  return crypto.createHmac('sha256', secret).update(value).digest('base64url');
}

function timingSafeEq(a, b) {
  const ba = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

function escapeDriveQuery(val) {
  return String(val || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function isValidDriveId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{4,128}$/.test(id);
}

function createVaultStore(storePath, keyBuf) {
  let state = { sessions: {} };

  async function load() {
    if (!keyBuf || !storePath || !fs.existsSync(storePath)) return;
    try {
      const raw = await fsp.readFile(storePath, 'utf8');
      state = decryptJson(raw, keyBuf);
      if (!state || typeof state.sessions !== 'object') state = { sessions: {} };
    } catch {
      state = { sessions: {} };
    }
  }

  async function persist() {
    if (!keyBuf || !storePath) return;
    const dir = path.dirname(storePath);
    await fsp.mkdir(dir, { recursive: true });
    const encrypted = encryptJson(state, keyBuf);
    const tmp = `${storePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    await fsp.writeFile(tmp, encrypted, { encoding: 'utf8', mode: 0o600 });
    await fsp.rename(tmp, storePath);
  }

  return {
    load,
    getSession(sessionId) {
      return sessionId ? state.sessions[sessionId] || null : null;
    },
    async setSession(sessionId, sessionObj) {
      state.sessions[sessionId] = sessionObj;
      await persist();
    },
    async deleteSession(sessionId) {
      if (state.sessions[sessionId]) {
        delete state.sessions[sessionId];
        await persist();
      }
    },
  };
}

export function createAuthServer(overrides = {}) {
  const cfg = {
    port: Number(overrides.port ?? process.env.AUTH_SERVER_PORT ?? 8788),
    appOrigin: (overrides.appOrigin ?? process.env.APP_ORIGIN ?? 'http://localhost:5173').replace(/\/+$/, ''),
    clientId: overrides.clientId ?? process.env.GOOGLE_CLIENT_ID ?? '',
    clientSecret: overrides.clientSecret ?? process.env.GOOGLE_CLIENT_SECRET ?? '',
    redirectUri:
      overrides.redirectUri ??
      process.env.GOOGLE_REDIRECT_URI ??
      'http://localhost:5173/api/auth/google/callback',
    encryptionKeyRaw: overrides.encryptionKeyRaw ?? process.env.TOKEN_ENCRYPTION_KEY ?? '',
    sessionSecret:
      overrides.sessionSecret ??
      process.env.SESSION_SECRET ??
      crypto.randomBytes(32).toString('base64url'),
    cookieSecure: String(overrides.cookieSecure ?? process.env.COOKIE_SECURE ?? 'false') === 'true',
    storePath:
      overrides.storePath ??
      process.env.TOKEN_STORE_PATH ??
      path.join(__dirname, 'data', 'vault.enc.json'),
    authEndpoint:
      overrides.authEndpoint ??
      process.env.GOOGLE_AUTH_ENDPOINT ??
      'https://accounts.google.com/o/oauth2/v2/auth',
    tokenEndpoint:
      overrides.tokenEndpoint ??
      process.env.GOOGLE_TOKEN_ENDPOINT ??
      'https://oauth2.googleapis.com/token',
    revokeEndpoint:
      overrides.revokeEndpoint ??
      process.env.GOOGLE_REVOKE_ENDPOINT ??
      'https://oauth2.googleapis.com/revoke',
    userinfoEndpoint:
      overrides.userinfoEndpoint ??
      process.env.GOOGLE_USERINFO_ENDPOINT ??
      'https://openidconnect.googleapis.com/v1/userinfo',
    driveApiBase: (
      overrides.driveApiBase ??
      process.env.GOOGLE_DRIVE_API_BASE ??
      'https://www.googleapis.com/drive/v3'
    ).replace(/\/+$/, ''),
    driveUploadBase: (
      overrides.driveUploadBase ??
      process.env.GOOGLE_DRIVE_UPLOAD_BASE ??
      'https://www.googleapis.com/upload/drive/v3'
    ).replace(/\/+$/, ''),
    rateLimitMax: Number(overrides.rateLimitMax ?? process.env.AUTH_RATE_LIMIT_MAX ?? 180),
  };

  const keyBuf = parseEncryptionKey(cfg.encryptionKeyRaw);
  const missingVars = [];
  if (!cfg.clientId || cfg.clientId.includes('your-client-id')) missingVars.push('GOOGLE_CLIENT_ID');
  if (!cfg.clientSecret || cfg.clientSecret.includes('your-client-secret')) missingVars.push('GOOGLE_CLIENT_SECRET');
  if (!keyBuf) missingVars.push('TOKEN_ENCRYPTION_KEY (32 bytes / 64 hex chars)');
  const configured = missingVars.length === 0;

  const vault = createVaultStore(cfg.storePath, keyBuf);
  const pendingOAuth = new Map();
  const rateBuckets = new Map();

  function checkRate(ip) {
    const now = Date.now();
    const list = (rateBuckets.get(ip) || []).filter((ts) => now - ts < 60_000);
    if (list.length >= cfg.rateLimitMax) return false;
    list.push(now);
    rateBuckets.set(ip, list);
    return true;
  }

  function makeCookie(name, value, maxAgeSec) {
    const attrs = [
      `${name}=${encodeURIComponent(value)}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      `Max-Age=${maxAgeSec}`,
    ];
    if (cfg.cookieSecure) attrs.push('Secure');
    return attrs.join('; ');
  }

  function getSessionIdFromReq(req) {
    const cookies = parseCookies(req.headers.cookie);
    const raw = cookies.tx_session;
    if (!raw) return null;
    const dot = raw.lastIndexOf('.');
    if (dot <= 0) return null;
    const sid = raw.slice(0, dot);
    const sig = raw.slice(dot + 1);
    const expected = hmacSign(sid, cfg.sessionSecret);
    return timingSafeEq(sig, expected) ? sid : null;
  }

  function applyCors(req, res) {
    const origin = req.headers.origin;
    if (origin && origin === cfg.appOrigin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Trizhax-Account');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
  }

  function sendJson(req, res, status, data, extraCookies = []) {
    applyCors(req, res);
    if (extraCookies.length > 0) res.setHeader('Set-Cookie', extraCookies);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
  }

  function checkCsrfOrigin(req) {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
    const origin = req.headers.origin;
    if (!origin) return true;
    return origin === cfg.appOrigin;
  }

  async function readJson(req, maxBytes = MAX_UPLOAD_BODY_BYTES) {
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > maxBytes) {
      req.resume();
      const err = new Error(`Payload exceeds ${Math.round(maxBytes / 1048576)}MB limit.`);
      err.statusCode = 413;
      throw err;
    }
    const chunks = [];
    let total = 0;
    for await (const ch of req) {
      total += ch.length;
      if (total > maxBytes) {
        req.resume();
        const err = new Error(`Payload exceeds ${Math.round(maxBytes / 1048576)}MB limit.`);
        err.statusCode = 413;
        throw err;
      }
      chunks.push(ch);
    }
    if (total === 0) return {};
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }

  function publicAccount(acct) {
    return {
      sub: acct.sub,
      email: acct.email,
      name: acct.name,
      picture: acct.picture,
      status: acct.status || 'connected',
      connectedAt: acct.connectedAt,
      expiresAt: acct.expiresAt,
    };
  }

  async function refreshAccessToken(sessionId, session, acct) {
    if (!acct.refreshToken) {
      acct.status = 'revoked';
      await vault.setSession(sessionId, session);
      const err = new Error('Session expired and no refresh token available. Please reconnect Google.');
      err.code = 'TOKEN_REVOKED';
      err.statusCode = 401;
      throw err;
    }
    const params = new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      grant_type: 'refresh_token',
      refresh_token: acct.refreshToken,
    });
    const r = await fetch(cfg.tokenEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.access_token) {
      if (data.error === 'invalid_grant' || r.status === 400 || r.status === 401) {
        acct.status = 'revoked';
        acct.accessToken = '';
        await vault.setSession(sessionId, session);
        const err = new Error('Google Drive access was revoked or expired. Please sign in again.');
        err.code = 'TOKEN_REVOKED';
        err.statusCode = 401;
        throw err;
      }
      const err = new Error(data.error_description || 'Failed to refresh Google access token.');
      err.statusCode = 502;
      throw err;
    }
    acct.accessToken = data.access_token;
    acct.expiresAt = Date.now() + Number(data.expires_in || 3600) * 1000;
    if (data.refresh_token) acct.refreshToken = data.refresh_token;
    acct.status = 'connected';
    await vault.setSession(sessionId, session);
    return acct.accessToken;
  }

  async function getValidTokenAndAccount(req) {
    const sid = getSessionIdFromReq(req);
    const session = vault.getSession(sid);
    if (!sid || !session || !session.activeSub || !session.accounts?.[session.activeSub]) {
      const err = new Error('Not signed in to Google.');
      err.code = 'UNAUTHENTICATED';
      err.statusCode = 401;
      throw err;
    }
    const expectedSub = req.headers['x-trizhax-account'];
    if (expectedSub && String(expectedSub) !== session.activeSub) {
      const err = new Error('Active Google account changed in another tab. Refresh before syncing.');
      err.code = 'ACCOUNT_MISMATCH';
      err.statusCode = 409;
      throw err;
    }
    const acct = session.accounts[session.activeSub];
    if (acct.status === 'revoked') {
      const err = new Error('Google Drive permissions revoked. Please reconnect.');
      err.code = 'TOKEN_REVOKED';
      err.statusCode = 401;
      throw err;
    }
    let token = acct.accessToken;
    if (!token || Date.now() >= (acct.expiresAt || 0) - 60_000) {
      token = await refreshAccessToken(sid, session, acct);
    }
    return { sid, session, acct, token };
  }

  async function driveFetch(req, url, init = {}) {
    let ctx = await getValidTokenAndAccount(req);
    const doCall = (accessToken) =>
      fetch(url, {
        ...init,
        headers: {
          ...(init.headers || {}),
          Authorization: `Bearer ${accessToken}`,
        },
      });
    let res = await doCall(ctx.token);
    if (res.status === 401) {
      const freshToken = await refreshAccessToken(ctx.sid, ctx.session, ctx.acct);
      res = await doCall(freshToken);
      if (res.status === 401) {
        ctx.acct.status = 'revoked';
        await vault.setSession(ctx.sid, ctx.session);
        const err = new Error('Google Drive access revoked. Please reconnect.');
        err.code = 'TOKEN_REVOKED';
        err.statusCode = 401;
        throw err;
      }
    }
    return res;
  }

  function buildMultipartBody(metadata, contentBuf, mimeType) {
    const boundary = `trizhax_${crypto.randomBytes(12).toString('hex')}`;
    const head = Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
      'utf8'
    );
    const tail = Buffer.from(`\r\n--${boundary}--`, 'utf8');
    return {
      boundary,
      body: Buffer.concat([head, contentBuf, tail]),
    };
  }

  const server = http.createServer(async (req, res) => {
    applyCors(req, res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const ip = req.socket.remoteAddress || 'unknown';
    if (!checkRate(ip)) {
      sendJson(req, res, 429, { error: 'Rate limit exceeded. Please wait a minute.' });
      return;
    }

    if (!checkCsrfOrigin(req)) {
      sendJson(req, res, 403, { error: 'Forbidden cross-origin request.' });
      return;
    }

    const url = new URL(req.url || '/', `http://localhost:${cfg.port}`);
    const pathname = url.pathname;

    try {
      if (pathname === '/api/auth/config' && req.method === 'GET') {
        sendJson(req, res, 200, {
          configured,
          missingVars,
          scope: DRIVE_SCOPE,
          redirectUri: cfg.redirectUri,
          appOrigin: cfg.appOrigin,
          resumableThresholdBytes: RESUMABLE_THRESHOLD_BYTES,
        });
        return;
      }

      if (pathname === '/api/auth/session' && req.method === 'GET') {
        const sid = getSessionIdFromReq(req);
        const session = vault.getSession(sid);
        if (!sid || !session || !session.accounts) {
          sendJson(req, res, 200, {
            configured,
            authenticated: false,
            activeAccount: null,
            accounts: [],
          });
          return;
        }
        const accounts = Object.values(session.accounts).map(publicAccount);
        const active = session.activeSub && session.accounts[session.activeSub]
          ? publicAccount(session.accounts[session.activeSub])
          : accounts[0] || null;
        sendJson(req, res, 200, {
          configured,
          authenticated: Boolean(active),
          activeAccount: active,
          accounts,
        });
        return;
      }

      if (pathname === '/api/auth/google/start' && req.method === 'GET') {
        if (!configured) {
          sendJson(req, res, 503, {
            error: 'Google OAuth credentials are not configured on the auth server.',
            missingVars,
          });
          return;
        }
        const now = Date.now();
        for (const [k, v] of pendingOAuth.entries()) {
          if (now - v.createdAt > 10 * 60_000) pendingOAuth.delete(k);
        }

        const state = crypto.randomBytes(24).toString('base64url');
        const codeVerifier = crypto.randomBytes(32).toString('base64url');
        const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
        const existingSessionId = getSessionIdFromReq(req);

        pendingOAuth.set(state, { codeVerifier, createdAt: now, existingSessionId });

        const params = new URLSearchParams({
          client_id: cfg.clientId,
          redirect_uri: cfg.redirectUri,
          response_type: 'code',
          scope: OAUTH_SCOPES,
          access_type: 'offline',
          prompt: url.searchParams.get('prompt') || 'select_account consent',
          state,
          code_challenge: codeChallenge,
          code_challenge_method: 'S256',
          include_granted_scopes: 'true',
        });

        const stateCookie = makeCookie('tx_oauth_state', `${state}.${hmacSign(state, cfg.sessionSecret)}`, 600);
        res.setHeader('Set-Cookie', [stateCookie]);
        res.writeHead(302, { Location: `${cfg.authEndpoint}?${params.toString()}` });
        res.end();
        return;
      }

      if (pathname === '/api/auth/google/callback' && req.method === 'GET') {
        const redirectErr = (reason) => {
          res.setHeader('Set-Cookie', [makeCookie('tx_oauth_state', '', 0)]);
          res.writeHead(302, { Location: `${cfg.appOrigin}/?auth=error&reason=${encodeURIComponent(reason)}` });
          res.end();
        };

        const errorParam = url.searchParams.get('error');
        if (errorParam) {
          redirectErr(errorParam);
          return;
        }
        const code = url.searchParams.get('code');
        const state = url.searchParams.get('state');
        if (!code || !state) {
          redirectErr('missing_code_or_state');
          return;
        }

        const cookies = parseCookies(req.headers.cookie);
        const stateCookieRaw = cookies.tx_oauth_state || '';
        const dot = stateCookieRaw.lastIndexOf('.');
        const cookieState = dot > 0 ? stateCookieRaw.slice(0, dot) : '';
        const cookieSig = dot > 0 ? stateCookieRaw.slice(dot + 1) : '';
        const sigValid = cookieState && timingSafeEq(cookieSig, hmacSign(cookieState, cfg.sessionSecret));

        const pending = pendingOAuth.get(state);
        pendingOAuth.delete(state);
        if (!pending || !sigValid || !timingSafeEq(state, cookieState)) {
          redirectErr('invalid_oauth_state');
          return;
        }

        const tokenParams = new URLSearchParams({
          client_id: cfg.clientId,
          client_secret: cfg.clientSecret,
          code,
          code_verifier: pending.codeVerifier,
          grant_type: 'authorization_code',
          redirect_uri: cfg.redirectUri,
        });
        const tokRes = await fetch(cfg.tokenEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: tokenParams.toString(),
        });
        const tokData = await tokRes.json().catch(() => ({}));
        if (!tokRes.ok || !tokData.access_token) {
          redirectErr(tokData.error || 'token_exchange_failed');
          return;
        }

        const userRes = await fetch(cfg.userinfoEndpoint, {
          headers: { Authorization: `Bearer ${tokData.access_token}` },
        });
        const userInfo = await userRes.json().catch(() => ({}));
        if (!userRes.ok || !userInfo.sub || !userInfo.email) {
          redirectErr('userinfo_failed');
          return;
        }

        const sid = pending.existingSessionId && vault.getSession(pending.existingSessionId)
          ? pending.existingSessionId
          : crypto.randomBytes(24).toString('base64url');
        const session = vault.getSession(sid) || { accounts: {}, activeSub: userInfo.sub, createdAt: Date.now() };
        const prevAcct = session.accounts[userInfo.sub];

        session.accounts[userInfo.sub] = {
          sub: userInfo.sub,
          email: userInfo.email,
          name: userInfo.name || userInfo.email.split('@')[0],
          picture: userInfo.picture || '',
          accessToken: tokData.access_token,
          refreshToken: tokData.refresh_token || prevAcct?.refreshToken || '',
          expiresAt: Date.now() + Number(tokData.expires_in || 3600) * 1000,
          scope: tokData.scope || OAUTH_SCOPES,
          status: 'connected',
          connectedAt: Date.now(),
        };
        session.activeSub = userInfo.sub;
        await vault.setSession(sid, session);

        const signedSession = `${sid}.${hmacSign(sid, cfg.sessionSecret)}`;
        res.setHeader('Set-Cookie', [
          makeCookie('tx_oauth_state', '', 0),
          makeCookie('tx_session', signedSession, 30 * 24 * 3600),
        ]);
        res.writeHead(302, { Location: `${cfg.appOrigin}/?auth=success` });
        res.end();
        return;
      }

      if (pathname === '/api/auth/switch' && req.method === 'POST') {
        const sid = getSessionIdFromReq(req);
        const session = vault.getSession(sid);
        if (!sid || !session) {
          sendJson(req, res, 401, { error: 'No active session.' });
          return;
        }
        const body = await readJson(req, 64 * 1024);
        const targetSub = String(body.sub || '');
        if (!targetSub || !session.accounts?.[targetSub]) {
          sendJson(req, res, 403, { error: 'Requested account is not signed in on this session.' });
          return;
        }
        session.activeSub = targetSub;
        await vault.setSession(sid, session);
        sendJson(req, res, 200, {
          activeAccount: publicAccount(session.accounts[targetSub]),
          accounts: Object.values(session.accounts).map(publicAccount),
        });
        return;
      }

      if (pathname === '/api/auth/logout' && req.method === 'POST') {
        const sid = getSessionIdFromReq(req);
        const session = vault.getSession(sid);
        const body = await readJson(req, 64 * 1024).catch(() => ({}));
        const revoke = Boolean(body.revoke);
        const removeAll = Boolean(body.all);
        const targetSub = body.sub || session?.activeSub;

        if (sid && session) {
          const toRemove = removeAll ? Object.keys(session.accounts) : targetSub ? [targetSub] : [];
          for (const sub of toRemove) {
            const acct = session.accounts[sub];
            if (acct && revoke) {
              const tok = acct.refreshToken || acct.accessToken;
              if (tok) {
                fetch(`${cfg.revokeEndpoint}?token=${encodeURIComponent(tok)}`, { method: 'POST' }).catch(() => {});
              }
            }
            delete session.accounts[sub];
          }
          const remaining = Object.keys(session.accounts);
          if (remaining.length === 0) {
            await vault.deleteSession(sid);
            sendJson(req, res, 200, { ok: true, authenticated: false, accounts: [] }, [
              makeCookie('tx_session', '', 0),
            ]);
            return;
          }
          session.activeSub = remaining[0];
          await vault.setSession(sid, session);
          sendJson(req, res, 200, {
            ok: true,
            authenticated: true,
            activeAccount: publicAccount(session.accounts[session.activeSub]),
            accounts: Object.values(session.accounts).map(publicAccount),
          });
          return;
        }
        sendJson(req, res, 200, { ok: true, authenticated: false, accounts: [] }, [
          makeCookie('tx_session', '', 0),
        ]);
        return;
      }

      if (pathname === '/api/drive/about' && req.method === 'GET') {
        const dr = await driveFetch(req, `${cfg.driveApiBase}/about?fields=user(emailAddress,displayName,photoLink),storageQuota(limit,usage,usageInDrive,usageInDriveTrash)`);
        const data = await dr.json().catch(() => ({}));
        sendJson(req, res, dr.status, data);
        return;
      }

      if (pathname === '/api/drive/folders/ensure' && req.method === 'POST') {
        const body = await readJson(req, 64 * 1024);
        const name = String(body.name || '').trim();
        const parentId = body.parentId ? String(body.parentId) : null;
        if (!name || name.length > 255) {
          sendJson(req, res, 400, { error: 'Valid folder name required.' });
          return;
        }
        if (parentId && !isValidDriveId(parentId)) {
          sendJson(req, res, 400, { error: 'Invalid parentId.' });
          return;
        }

        const qParts = [
          `mimeType = 'application/vnd.google-apps.folder'`,
          'trashed = false',
        ];
        if (parentId) qParts.push(`'${escapeDriveQuery(parentId)}' in parents`);
        else qParts.push(`'root' in parents`);

        if (body.appPropertyKey && body.appPropertyValue) {
          qParts.push(
            `appProperties has { key='${escapeDriveQuery(body.appPropertyKey)}' and value='${escapeDriveQuery(body.appPropertyValue)}' }`
          );
        } else {
          qParts.push(`name = '${escapeDriveQuery(name)}'`);
        }

        const searchUrl = `${cfg.driveApiBase}/files?q=${encodeURIComponent(qParts.join(' and '))}&fields=files(id,name,mimeType,modifiedTime,appProperties,webViewLink)&pageSize=5&spaces=drive`;
        const sr = await driveFetch(req, searchUrl);
        const sData = await sr.json().catch(() => ({}));
        if (!sr.ok) {
          sendJson(req, res, sr.status, sData);
          return;
        }
        if (Array.isArray(sData.files) && sData.files.length > 0) {
          sendJson(req, res, 200, { folder: sData.files[0], created: false });
          return;
        }

        const meta = {
          name,
          mimeType: 'application/vnd.google-apps.folder',
          ...(parentId ? { parents: [parentId] } : {}),
          ...(body.appPropertyKey && body.appPropertyValue
            ? { appProperties: { [String(body.appPropertyKey)]: String(body.appPropertyValue) } }
            : {}),
        };
        const cr = await driveFetch(req, `${cfg.driveApiBase}/files?fields=id,name,mimeType,modifiedTime,appProperties,webViewLink`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(meta),
        });
        const cData = await cr.json().catch(() => ({}));
        sendJson(req, res, cr.ok ? 201 : cr.status, cr.ok ? { folder: cData, created: true } : cData);
        return;
      }

      if (pathname === '/api/drive/files' && req.method === 'GET') {
        const folderId = url.searchParams.get('folderId');
        const pageToken = url.searchParams.get('pageToken');
        const qParts = ['trashed = false'];
        if (folderId) {
          if (!isValidDriveId(folderId)) {
            sendJson(req, res, 400, { error: 'Invalid folderId.' });
            return;
          }
          qParts.push(`'${escapeDriveQuery(folderId)}' in parents`);
        }
        const params = new URLSearchParams({
          q: qParts.join(' and '),
          fields: 'nextPageToken,files(id,name,mimeType,modifiedTime,size,md5Checksum,sha256Checksum,parents,appProperties,webViewLink)',
          pageSize: '200',
          spaces: 'drive',
        });
        if (pageToken) params.set('pageToken', pageToken);

        const lr = await driveFetch(req, `${cfg.driveApiBase}/files?${params.toString()}`);
        const lData = await lr.json().catch(() => ({}));
        sendJson(req, res, lr.status, lData);
        return;
      }

      if (pathname === '/api/drive/files/upload' && req.method === 'POST') {
        const body = await readJson(req, MAX_UPLOAD_BODY_BYTES);
        const fileId = body.fileId ? String(body.fileId) : null;
        const parentId = body.parentId ? String(body.parentId) : null;
        const name = String(body.name || '').trim();
        const mimeType = String(body.mimeType || 'text/plain;charset=utf-8');
        const isBase64 = Boolean(body.isBase64);
        const contentStr = typeof body.content === 'string' ? body.content : '';
        const contentBuf = isBase64 ? Buffer.from(contentStr, 'base64') : Buffer.from(contentStr, 'utf8');

        if (fileId && !isValidDriveId(fileId)) {
          sendJson(req, res, 400, { error: 'Invalid fileId.' });
          return;
        }
        if (!fileId && (!name || !parentId || !isValidDriveId(parentId))) {
          sendJson(req, res, 400, { error: 'New uploads require valid name and parentId.' });
          return;
        }

        const metadata = {
          ...(name ? { name } : {}),
          ...(fileId ? {} : { parents: [parentId] }),
          ...(body.appProperties && typeof body.appProperties === 'object'
            ? { appProperties: body.appProperties }
            : {}),
        };

        const fields = 'id,name,mimeType,modifiedTime,size,md5Checksum,sha256Checksum,parents,appProperties,webViewLink';

        if (contentBuf.length > RESUMABLE_THRESHOLD_BYTES) {
          const initUrl = fileId
            ? `${cfg.driveUploadBase}/files/${encodeURIComponent(fileId)}?uploadType=resumable&fields=${encodeURIComponent(fields)}`
            : `${cfg.driveUploadBase}/files?uploadType=resumable&fields=${encodeURIComponent(fields)}`;
          const initRes = await driveFetch(req, initUrl, {
            method: fileId ? 'PATCH' : 'POST',
            headers: {
              'Content-Type': 'application/json; charset=UTF-8',
              'X-Upload-Content-Type': mimeType,
              'X-Upload-Content-Length': String(contentBuf.length),
            },
            body: JSON.stringify(metadata),
          });
          const uploadLocation = initRes.headers.get('location');
          if (!initRes.ok || !uploadLocation) {
            const errData = await initRes.json().catch(() => ({ error: 'Failed to initiate resumable upload.' }));
            sendJson(req, res, initRes.status || 502, errData);
            return;
          }
          const putRes = await fetch(uploadLocation, {
            method: 'PUT',
            headers: {
              'Content-Type': mimeType,
              'Content-Length': String(contentBuf.length),
            },
            body: contentBuf,
          });
          const putData = await putRes.json().catch(() => ({}));
          sendJson(req, res, putRes.ok ? 200 : putRes.status, {
            file: putData,
            uploadMode: 'resumable',
            bytesUploaded: contentBuf.length,
          });
          return;
        }

        const { boundary, body: mpBody } = buildMultipartBody(metadata, contentBuf, mimeType);
        const upUrl = fileId
          ? `${cfg.driveUploadBase}/files/${encodeURIComponent(fileId)}?uploadType=multipart&fields=${encodeURIComponent(fields)}`
          : `${cfg.driveUploadBase}/files?uploadType=multipart&fields=${encodeURIComponent(fields)}`;
        const ur = await driveFetch(req, upUrl, {
          method: fileId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
          body: mpBody,
        });
        const uData = await ur.json().catch(() => ({}));
        sendJson(req, res, ur.ok ? 200 : ur.status, ur.ok ? { file: uData, uploadMode: 'multipart', bytesUploaded: contentBuf.length } : uData);
        return;
      }

      const metaMatch = pathname.match(/^\/api\/drive\/files\/([^/]+)\/meta$/);
      if (metaMatch && req.method === 'GET') {
        const fileId = decodeURIComponent(metaMatch[1]);
        if (!isValidDriveId(fileId)) {
          sendJson(req, res, 400, { error: 'Invalid fileId.' });
          return;
        }
        const mr = await driveFetch(
          req,
          `${cfg.driveApiBase}/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,modifiedTime,size,md5Checksum,sha256Checksum,trashed,parents,appProperties,webViewLink`
        );
        const mData = await mr.json().catch(() => ({}));
        sendJson(req, res, mr.status, mData);
        return;
      }

      const dlMatch = pathname.match(/^\/api\/drive\/files\/([^/]+)\/download$/);
      if (dlMatch && req.method === 'GET') {
        const fileId = decodeURIComponent(dlMatch[1]);
        if (!isValidDriveId(fileId)) {
          sendJson(req, res, 400, { error: 'Invalid fileId.' });
          return;
        }
        const isBinary = url.searchParams.get('binary') === '1';
        const dr = await driveFetch(req, `${cfg.driveApiBase}/files/${encodeURIComponent(fileId)}?alt=media`);
        if (!dr.ok) {
          const err = await dr.json().catch(() => ({ error: 'Download failed.' }));
          sendJson(req, res, dr.status, err);
          return;
        }
        const buf = Buffer.from(await dr.arrayBuffer());
        if (isBinary) {
          const mime = dr.headers.get('content-type') || 'application/octet-stream';
          sendJson(req, res, 200, { isBase64: true, mimeType: mime, content: buf.toString('base64'), size: buf.length });
        } else {
          sendJson(req, res, 200, { isBase64: false, content: buf.toString('utf8'), size: buf.length });
        }
        return;
      }

      const fileMatch = pathname.match(/^\/api\/drive\/files\/([^/]+)$/);
      if (fileMatch && req.method === 'PATCH') {
        const fileId = decodeURIComponent(fileMatch[1]);
        if (!isValidDriveId(fileId)) {
          sendJson(req, res, 400, { error: 'Invalid fileId.' });
          return;
        }
        const body = await readJson(req, 64 * 1024);
        const query = new URLSearchParams({
          fields: 'id,name,mimeType,modifiedTime,parents,appProperties,webViewLink',
        });
        if (body.addParentId && isValidDriveId(body.addParentId)) query.set('addParents', body.addParentId);
        if (body.removeParentId && isValidDriveId(body.removeParentId)) query.set('removeParents', body.removeParentId);
        const meta = {};
        if (typeof body.name === 'string' && body.name.trim()) meta.name = body.name.trim();
        if (body.appProperties && typeof body.appProperties === 'object') meta.appProperties = body.appProperties;
        const pr = await driveFetch(req, `${cfg.driveApiBase}/files/${encodeURIComponent(fileId)}?${query.toString()}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(meta),
        });
        const pData = await pr.json().catch(() => ({}));
        sendJson(req, res, pr.status, pData);
        return;
      }

      if (fileMatch && req.method === 'DELETE') {
        const fileId = decodeURIComponent(fileMatch[1]);
        if (!isValidDriveId(fileId)) {
          sendJson(req, res, 400, { error: 'Invalid fileId.' });
          return;
        }
        const tr = await driveFetch(req, `${cfg.driveApiBase}/files/${encodeURIComponent(fileId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ trashed: true }),
        });
        const tData = await tr.json().catch(() => ({}));
        sendJson(req, res, tr.ok ? 200 : tr.status, tr.ok ? { ok: true, trashed: true, id: fileId } : tData);
        return;
      }

      sendJson(req, res, 404, { error: 'Not found' });
    } catch (err) {
      const code = err?.statusCode || 500;
      sendJson(req, res, code, {
        error: err?.message || 'Internal auth/Drive proxy error.',
        code: err?.code,
      });
    }
  });

  return { server, vault, cfg, configured, missingVars };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const app = createAuthServer();
  await app.vault.load();
  app.server.listen(app.cfg.port, '127.0.0.1', () => {
    console.log(`[TRIZHAX auth-server] Listening on http://127.0.0.1:${app.cfg.port}`);
    if (!app.configured) {
      console.warn(
        `[TRIZHAX auth-server] Google OAuth NOT configured yet. Missing: ${app.missingVars.join(', ')}. See docs/GOOGLE_DRIVE_SETUP.md.`
      );
    }
  });
}
