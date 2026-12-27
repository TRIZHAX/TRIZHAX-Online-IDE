import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDB } from 'idb';
import { createAuthServer, decryptJson, encryptJson, parseEncryptionKey } from '../server/auth-server.mjs';
import {
  idbClearAll,
  idbGetDriveProject,
  idbGetSyncMeta,
  idbListSyncQueue,
  idbPutSyncQueueItem,
} from '../src/storage/idb';
import {
  backupProjectZipToDrive,
  discoverCloudProjects,
  enqueueSyncOp,
  ensureRootStructure,
  migrateProjectsToDrive,
  processSyncQueue,
  pullProjectFromDrive,
  syncDeleteRemote,
  syncRenameOrMove,
  syncSingleFileUpload,
} from '../src/sync/syncEngine';
import {
  fetchAuthSession,
  logoutGoogleAccount,
  switchGoogleAccount,
} from '../src/sync/driveApi';
import { ProjectFile, ProjectRecord } from '../src/types/ide';

interface MockDriveItem {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  trashed: boolean;
  modifiedTime: string;
  content: Buffer;
  appProperties: Record<string, string>;
  webViewLink: string;
}

interface MockGoogleState {
  codes: Map<string, { sub: string; codeChallenge: string }>;
  tokens: Map<string, { sub: string; expired?: boolean; revoked?: boolean }>;
  refreshTokens: Map<string, { sub: string; revoked?: boolean }>;
  users: Record<string, { sub: string; email: string; name: string; picture: string }>;
  drives: Record<string, Map<string, MockDriveItem>>;
  resumableSessions: Map<string, { sub: string; fileId: string | null; meta: Record<string, unknown>; mimeType: string }>;
  lastUploadModes: string[];
  nextId: number;
  revokedTokens: string[];
}

function createMockGoogleServer() {
  const state: MockGoogleState = {
    codes: new Map(),
    tokens: new Map(),
    refreshTokens: new Map(),
    users: {
      'sub-alice': { sub: 'sub-alice', email: 'alice@example.com', name: 'Alice Dev', picture: 'https://example.com/alice.png' },
      'sub-bob': { sub: 'sub-bob', email: 'bob@example.com', name: 'Bob Coder', picture: 'https://example.com/bob.png' },
    },
    drives: { 'sub-alice': new Map(), 'sub-bob': new Map() },
    resumableSessions: new Map(),
    lastUploadModes: [],
    nextId: 1000,
    revokedTokens: [],
  };

  let baseUrl = '';

  function newId(prefix: string) {
    state.nextId += 1;
    return `${prefix}_${state.nextId}`;
  }

  function resolveTokenSub(req: http.IncomingMessage): { sub?: string; error?: string } {
    const auth = req.headers.authorization || '';
    const tok = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    const info = state.tokens.get(tok);
    if (!info) return { error: 'invalid_token' };
    if (info.revoked) return { error: 'revoked' };
    if (info.expired) return { error: 'expired' };
    return { sub: info.sub };
  }

  async function readRaw(req: http.IncomingMessage): Promise<Buffer> {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(Buffer.from(c));
    return Buffer.concat(chunks);
  }

  function parseMultipart(body: Buffer, contentType: string): { metadata: Record<string, unknown>; content: Buffer; mimeType: string } {
    const m = contentType.match(/boundary=([^\s;]+)/);
    if (!m) throw new Error('Missing boundary');
    const boundary = `--${m[1]}`;
    const rawStr = body.toString('latin1');
    const parts = rawStr.split(boundary).slice(1, -1);
    const metaPart = parts[0];
    const dataPart = parts[1];
    const metaJson = metaPart.slice(metaPart.indexOf('\r\n\r\n') + 4).replace(/\r\n$/, '');
    const dataHeaderEnd = dataPart.indexOf('\r\n\r\n');
    const dataHeaders = dataPart.slice(0, dataHeaderEnd);
    const ctMatch = dataHeaders.match(/Content-Type:\s*([^\r\n]+)/i);
    const dataBodyLatin1 = dataPart.slice(dataHeaderEnd + 4).replace(/\r\n$/, '');
    return {
      metadata: JSON.parse(metaJson),
      content: Buffer.from(dataBodyLatin1, 'latin1'),
      mimeType: ctMatch ? ctMatch[1].trim() : 'text/plain',
    };
  }

  function driveItemToJson(it: MockDriveItem) {
    return {
      id: it.id,
      name: it.name,
      mimeType: it.mimeType,
      parents: it.parents,
      trashed: it.trashed,
      modifiedTime: it.modifiedTime,
      size: String(it.content.length),
      appProperties: it.appProperties,
      webViewLink: it.webViewLink,
    };
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', baseUrl || 'http://127.0.0.1');
    const send = (status: number, obj: unknown, headers: Record<string, string> = {}) => {
      res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
      res.end(JSON.stringify(obj));
    };

    if (url.pathname === '/token' && req.method === 'POST') {
      const raw = (await readRaw(req)).toString('utf8');
      const params = new URLSearchParams(raw);
      const grant = params.get('grant_type');

      if (grant === 'authorization_code') {
        const code = params.get('code') || '';
        const verifier = params.get('code_verifier') || '';
        const entry = state.codes.get(code);
        if (!entry) return send(400, { error: 'invalid_grant' });
        const computedChallenge = crypto.createHash('sha256').update(verifier).digest('base64url');
        if (computedChallenge !== entry.codeChallenge) {
          return send(400, { error: 'invalid_grant', error_description: 'PKCE verifier mismatch' });
        }
        state.codes.delete(code);
        const accessToken = newId('ya29');
        const refreshToken = newId('1//ref');
        state.tokens.set(accessToken, { sub: entry.sub });
        state.refreshTokens.set(refreshToken, { sub: entry.sub });
        return send(200, { access_token: accessToken, refresh_token: refreshToken, expires_in: 3600, scope: 'openid email profile https://www.googleapis.com/auth/drive.file' });
      }

      if (grant === 'refresh_token') {
        const rt = params.get('refresh_token') || '';
        const entry = state.refreshTokens.get(rt);
        if (!entry || entry.revoked) return send(400, { error: 'invalid_grant', error_description: 'Token revoked' });
        const accessToken = newId('ya29');
        state.tokens.set(accessToken, { sub: entry.sub });
        return send(200, { access_token: accessToken, expires_in: 3600 });
      }

      return send(400, { error: 'unsupported_grant_type' });
    }

    if (url.pathname === '/revoke' && req.method === 'POST') {
      const tok = url.searchParams.get('token') || '';
      state.revokedTokens.push(tok);
      const rt = state.refreshTokens.get(tok);
      if (rt) rt.revoked = true;
      const at = state.tokens.get(tok);
      if (at) at.revoked = true;
      return send(200, { ok: true });
    }

    if (url.pathname === '/userinfo' && req.method === 'GET') {
      const auth = resolveTokenSub(req);
      if (!auth.sub) return send(401, { error: auth.error });
      return send(200, state.users[auth.sub]);
    }

    const resMatch = url.pathname.match(/^\/upload-session\/([^/]+)$/);
    if (resMatch && req.method === 'PUT') {
      const sess = state.resumableSessions.get(resMatch[1]);
      if (!sess) return send(404, { error: 'upload session not found' });
      const content = await readRaw(req);
      const drive = state.drives[sess.sub];
      state.lastUploadModes.push('resumable');
      let item: MockDriveItem;
      if (sess.fileId && drive.has(sess.fileId)) {
        item = drive.get(sess.fileId)!;
        item.content = content;
        if (typeof sess.meta.name === 'string') item.name = sess.meta.name;
        item.modifiedTime = new Date(Date.now() + 10).toISOString();
      } else {
        const id = newId('drv');
        item = {
          id,
          name: String(sess.meta.name || 'file'),
          mimeType: sess.mimeType,
          parents: (sess.meta.parents as string[]) || ['root'],
          trashed: false,
          modifiedTime: new Date().toISOString(),
          content,
          appProperties: (sess.meta.appProperties as Record<string, string>) || {},
          webViewLink: `https://drive.google.com/file/d/${id}/view`,
        };
        drive.set(id, item);
      }
      state.resumableSessions.delete(resMatch[1]);
      return send(200, driveItemToJson(item));
    }

    if (url.pathname.startsWith('/drive/v3/') || url.pathname.startsWith('/upload/drive/v3/')) {
      const auth = resolveTokenSub(req);
      if (!auth.sub) return send(401, { error: { message: 'Invalid Credentials' } });
      const drive = state.drives[auth.sub];

      if (url.pathname === '/drive/v3/about' && req.method === 'GET') {
        const usage = Array.from(drive.values()).reduce((s, f) => s + f.content.length, 0);
        return send(200, {
          user: { emailAddress: state.users[auth.sub].email, displayName: state.users[auth.sub].name },
          storageQuota: { limit: String(15 * 1024 ** 3), usage: String(usage), usageInDrive: String(usage), usageInDriveTrash: '0' },
        });
      }

      if (url.pathname === '/drive/v3/files' && req.method === 'GET') {
        const q = url.searchParams.get('q') || '';
        const list = Array.from(drive.values()).filter((it) => {
          if (q.includes('trashed = false') && it.trashed) return false;
          if (q.includes("mimeType = 'application/vnd.google-apps.folder'") && it.mimeType !== 'application/vnd.google-apps.folder') return false;
          const parentMatch = q.match(/'([^']+)' in parents/);
          if (parentMatch && !it.parents.includes(parentMatch[1])) return false;
          const nameMatch = q.match(/name = '([^']+)'/);
          if (nameMatch && it.name !== nameMatch[1]) return false;
          const propMatch = q.match(/key='([^']+)' and value='([^']+)'/);
          if (propMatch && it.appProperties[propMatch[1]] !== propMatch[2]) return false;
          return true;
        });
        return send(200, { files: list.map(driveItemToJson) });
      }

      if (url.pathname === '/drive/v3/files' && req.method === 'POST') {
        const body = JSON.parse((await readRaw(req)).toString('utf8')) as Record<string, unknown>;
        const id = newId('drv');
        const item: MockDriveItem = {
          id,
          name: String(body.name || 'folder'),
          mimeType: String(body.mimeType || 'application/vnd.google-apps.folder'),
          parents: Array.isArray(body.parents) ? (body.parents as string[]) : ['root'],
          trashed: false,
          modifiedTime: new Date().toISOString(),
          content: Buffer.alloc(0),
          appProperties: (body.appProperties as Record<string, string>) || {},
          webViewLink: `https://drive.google.com/drive/folders/${id}`,
        };
        drive.set(id, item);
        return send(200, driveItemToJson(item));
      }

      const uploadMatch = url.pathname.match(/^\/upload\/drive\/v3\/files(?:\/([^/]+))?$/);
      if (uploadMatch && (req.method === 'POST' || req.method === 'PATCH')) {
        const fileId = uploadMatch[1] ? decodeURIComponent(uploadMatch[1]) : null;
        const uploadType = url.searchParams.get('uploadType');

        if (uploadType === 'resumable') {
          const meta = JSON.parse((await readRaw(req)).toString('utf8')) as Record<string, unknown>;
          const sid = newId('up');
          state.resumableSessions.set(sid, {
            sub: auth.sub,
            fileId,
            meta,
            mimeType: String(req.headers['x-upload-content-type'] || 'application/octet-stream'),
          });
          res.writeHead(200, { Location: `${baseUrl}/upload-session/${sid}` });
          res.end();
          return;
        }

        const raw = await readRaw(req);
        const parsed = parseMultipart(raw, String(req.headers['content-type'] || ''));
        state.lastUploadModes.push('multipart');

        if (fileId) {
          const existing = drive.get(fileId);
          if (!existing) return send(404, { error: 'Not found' });
          existing.content = parsed.content;
          if (typeof parsed.metadata.name === 'string') existing.name = parsed.metadata.name;
          if (parsed.metadata.appProperties) {
            existing.appProperties = { ...existing.appProperties, ...(parsed.metadata.appProperties as Record<string, string>) };
          }
          existing.modifiedTime = new Date(Date.now() + 20).toISOString();
          return send(200, driveItemToJson(existing));
        }

        const id = newId('drv');
        const item: MockDriveItem = {
          id,
          name: String(parsed.metadata.name || 'file'),
          mimeType: parsed.mimeType,
          parents: (parsed.metadata.parents as string[]) || ['root'],
          trashed: false,
          modifiedTime: new Date().toISOString(),
          content: parsed.content,
          appProperties: (parsed.metadata.appProperties as Record<string, string>) || {},
          webViewLink: `https://drive.google.com/file/d/${id}/view`,
        };
        drive.set(id, item);
        return send(200, driveItemToJson(item));
      }

      const fileMatch = url.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/);
      if (fileMatch) {
        const id = decodeURIComponent(fileMatch[1]);
        const item = drive.get(id);
        if (!item) return send(404, { error: 'File not found' });

        if (req.method === 'GET') {
          if (url.searchParams.get('alt') === 'media') {
            res.writeHead(200, { 'Content-Type': item.mimeType });
            res.end(item.content);
            return;
          }
          return send(200, driveItemToJson(item));
        }

        if (req.method === 'PATCH') {
          const body = JSON.parse((await readRaw(req)).toString('utf8')) as Record<string, unknown>;
          if (typeof body.name === 'string') item.name = body.name;
          if (typeof body.trashed === 'boolean') item.trashed = body.trashed;
          if (body.appProperties) item.appProperties = { ...item.appProperties, ...(body.appProperties as Record<string, string>) };
          const addP = url.searchParams.get('addParents');
          const remP = url.searchParams.get('removeParents');
          if (remP) item.parents = item.parents.filter((p) => p !== remP);
          if (addP && !item.parents.includes(addP)) item.parents.push(addP);
          item.modifiedTime = new Date(Date.now() + 20).toISOString();
          return send(200, driveItemToJson(item));
        }
      }
    }

    send(404, { error: 'Mock endpoint not found' });
  });

  return {
    state,
    async start() {
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      return baseUrl;
    },
    stop() {
      return new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

describe('Google OAuth 2.0 + Drive v3 Full End-to-End Suite (All 20 Scenarios)', () => {
  let mockGoogle: ReturnType<typeof createMockGoogleServer>;
  let googleUrl = '';
  let authUrl = '';
  let authApp: ReturnType<typeof createAuthServer>;
  let tempDir = '';
  let storePath = '';
  let encKey = '';
  let cookieJar = '';
  let origFetch: typeof globalThis.fetch;

  async function doOAuthLogin(sub: 'sub-alice' | 'sub-bob') {
    const startRes = await origFetch(`${authUrl}/api/auth/google/start`, {
      redirect: 'manual',
      headers: cookieJar ? { Cookie: cookieJar } : {},
    });
    expect(startRes.status).toBe(302);
    const setCookies = startRes.headers.getSetCookie();
    const stateCookie = setCookies.find((c) => c.startsWith('tx_oauth_state='))!.split(';')[0];
    const authLoc = new URL(startRes.headers.get('location')!);
    expect(authLoc.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authLoc.searchParams.get('scope')).toContain('drive.file');
    const oauthState = authLoc.searchParams.get('state')!;
    const challenge = authLoc.searchParams.get('code_challenge')!;

    const code = `code_${crypto.randomBytes(8).toString('hex')}`;
    mockGoogle.state.codes.set(code, { sub, codeChallenge: challenge });

    const cbRes = await origFetch(
      `${authUrl}/api/auth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(oauthState)}`,
      {
        redirect: 'manual',
        headers: { Cookie: [cookieJar, stateCookie].filter(Boolean).join('; ') },
      }
    );
    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.get('location')).toContain('auth=success');
    const sessionCookie = cbRes.headers.getSetCookie().find((c) => c.startsWith('tx_session='));
    expect(sessionCookie).toBeTruthy();
    expect(sessionCookie!).toContain('HttpOnly');
    expect(sessionCookie!).toContain('SameSite=Lax');
    cookieJar = sessionCookie!.split(';')[0];
  }

  beforeAll(async () => {
    origFetch = globalThis.fetch.bind(globalThis);
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tx-oauth-test-'));
    storePath = path.join(tempDir, 'vault.enc.json');
    encKey = crypto.randomBytes(32).toString('hex');

    mockGoogle = createMockGoogleServer();
    googleUrl = await mockGoogle.start();

    authApp = createAuthServer({
      port: 0,
      appOrigin: 'http://localhost:5173',
      clientId: 'test-client.apps.googleusercontent.com',
      clientSecret: 'test-secret-never-exposed',
      redirectUri: 'http://localhost:5173/api/auth/google/callback',
      encryptionKeyRaw: encKey,
      sessionSecret: 'test-session-secret-key',
      storePath,
      authEndpoint: `${googleUrl}/auth`,
      tokenEndpoint: `${googleUrl}/token`,
      revokeEndpoint: `${googleUrl}/revoke`,
      userinfoEndpoint: `${googleUrl}/userinfo`,
      driveApiBase: `${googleUrl}/drive/v3`,
      driveUploadBase: `${googleUrl}/upload/drive/v3`,
    });
    await authApp.vault.load();
    await new Promise<void>((resolve) => authApp.server.listen(0, '127.0.0.1', () => resolve()));
    const addr = authApp.server.address() as { port: number };
    authUrl = `http://127.0.0.1:${addr.port}`;

    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      const str = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (str.startsWith('/api/')) {
        const headers = new Headers(init?.headers || {});
        if (cookieJar) headers.set('Cookie', cookieJar);
        return origFetch(`${authUrl}${str}`, { ...init, headers });
      }
      return origFetch(input, init);
    }) as typeof globalThis.fetch;
  });

  afterAll(async () => {
    globalThis.fetch = origFetch;
    await new Promise<void>((resolve) => authApp.server.close(() => resolve()));
    await mockGoogle.stop();
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
  });

  beforeEach(async () => {
    await idbClearAll();
  });

  it('validates AES-256-GCM encryption & rejects tampered ciphertext', () => {
    const key = parseEncryptionKey(encKey)!;
    const enc = encryptJson({ refreshToken: 'secret-rt' }, key);
    expect(enc).not.toContain('secret-rt');
    expect(decryptJson(enc, key)).toEqual({ refreshToken: 'secret-rt' });
    const parsed = JSON.parse(enc);
    parsed.ct = Buffer.from('tampered').toString('base64url');
    expect(() => decryptJson(JSON.stringify(parsed), key)).toThrow();
  });

  it('supports IndexedDB v1 -> v2 upgrade without losing existing v1 projects', async () => {
    const name = 'tx-upgrade-test-db';
    const db1 = await openDB(name, 1, {
      upgrade(db) {
        db.createObjectStore('projects', { keyPath: 'id' });
      },
    });
    await db1.put('projects', { id: 'legacy-1', name: 'Old Project' });
    db1.close();

    const db2 = await openDB(name, 2, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('driveRoots')) {
          db.createObjectStore('driveRoots', { keyPath: 'accountSub' });
        }
      },
    });
    expect((await db2.get('projects', 'legacy-1'))?.name).toBe('Old Project');
    expect(db2.objectStoreNames.contains('driveRoots')).toBe(true);
    db2.close();
  });

  it('rejects forged OAuth state cookies (CSRF protection)', async () => {
    const cbRes = await origFetch(`${authUrl}/api/auth/google/callback?code=fake&state=forged`, {
      redirect: 'manual',
    });
    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.get('location')).toContain('invalid_oauth_state');
  });

  it('runs scenarios 1-11, 14-16, 19, 20: OAuth login, vault persistence, folders, CRUD, conflicts, migration, cross-device, multi-account, >4MB resumable', async () => {
    await doOAuthLogin('sub-alice');
    const sess1 = await fetchAuthSession();
    expect(sess1.authenticated).toBe(true);
    expect(sess1.activeAccount?.email).toBe('alice@example.com');
    expect(JSON.stringify(sess1)).not.toContain('ya29');
    expect(JSON.stringify(sess1)).not.toContain('1//ref');
    const vaultRaw = fs.readFileSync(storePath, 'utf8');
    expect(vaultRaw).not.toContain('ya29');
    expect(vaultRaw).not.toContain('1//ref');

    const restarted = createAuthServer({
      port: 0,
      appOrigin: 'http://localhost:5173',
      clientId: 'test-client.apps.googleusercontent.com',
      clientSecret: 'test-secret-never-exposed',
      encryptionKeyRaw: encKey,
      sessionSecret: 'test-session-secret-key',
      storePath,
      tokenEndpoint: `${googleUrl}/token`,
      userinfoEndpoint: `${googleUrl}/userinfo`,
      driveApiBase: `${googleUrl}/drive/v3`,
      driveUploadBase: `${googleUrl}/upload/drive/v3`,
    });
    await restarted.vault.load();
    const sidOnly = cookieJar.split('=')[1].split('.')[0];
    expect(restarted.vault.getSession(decodeURIComponent(sidOnly))?.activeSub).toBe('sub-alice');

    const r1 = await ensureRootStructure('sub-alice', 'alice@example.com');
    const r2 = await ensureRootStructure('sub-alice', 'alice@example.com');
    expect(r1.rootId).toBe(r2.rootId);
    expect(r1.projectsId).toBe(r2.projectsId);
    expect(r1.backupsId).toBe(r2.backupsId);
    expect(r1.workspaceId).toBe(r2.workspaceId);

    const file1: ProjectFile = { path: 'src/components/App.tsx', content: 'export const v = 1;', updatedAt: Date.now() };
    const u1 = await syncSingleFileUpload('sub-alice', 'alice@example.com', 'proj-1', 'Project One', file1);
    expect(u1.outcome).toBe('synced');
    const driveFileId = u1.meta!.driveFileId!;
    const driveBefore = Array.from(mockGoogle.state.drives['sub-alice'].values()).filter((x) => x.name === 'App.tsx').length;
    expect(driveBefore).toBe(1);

    const uSkip = await syncSingleFileUpload('sub-alice', 'alice@example.com', 'proj-1', 'Project One', file1);
    expect(uSkip.outcome).toBe('skipped');

    const u2 = await syncSingleFileUpload('sub-alice', 'alice@example.com', 'proj-1', 'Project One', {
      ...file1,
      content: 'export const v = 2;',
      updatedAt: Date.now(),
    });
    expect(u2.outcome).toBe('synced');
    expect(u2.meta!.driveFileId).toBe(driveFileId);
    const driveAfter = Array.from(mockGoogle.state.drives['sub-alice'].values()).filter((x) => x.name === 'App.tsx').length;
    expect(driveAfter).toBe(1);

    await syncRenameOrMove('sub-alice', 'alice@example.com', 'proj-1', 'Project One', 'src/components/App.tsx', 'lib/Main.tsx', false);
    expect(mockGoogle.state.drives['sub-alice'].get(driveFileId)?.name).toBe('Main.tsx');
    expect(await idbGetSyncMeta('sub-alice', 'proj-1', 'src/components/App.tsx')).toBeUndefined();
    expect((await idbGetSyncMeta('sub-alice', 'proj-1', 'lib/Main.tsx'))?.driveFileId).toBe(driveFileId);

    const remoteItem = mockGoogle.state.drives['sub-alice'].get(driveFileId)!;
    remoteItem.content = Buffer.from('export const v = "from-other-device";', 'utf8');
    remoteItem.modifiedTime = new Date(Date.now() + 60_000).toISOString();

    const uConflict = await syncSingleFileUpload('sub-alice', 'alice@example.com', 'proj-1', 'Project One', {
      path: 'lib/Main.tsx',
      content: 'export const v = "local-edit";',
      updatedAt: Date.now(),
    });
    expect(uConflict.outcome).toBe('conflict');
    expect(uConflict.conflict?.remoteContent).toContain('from-other-device');
    expect(uConflict.conflict?.localContent).toContain('local-edit');

    const uResolved = await syncSingleFileUpload(
      'sub-alice',
      'alice@example.com',
      'proj-1',
      'Project One',
      { path: 'lib/Main.tsx', content: 'export const v = "resolved";', updatedAt: Date.now() },
      { forceOverwrite: true }
    );
    expect(uResolved.outcome).toBe('synced');
    expect(remoteItem.content.toString('utf8')).toContain('resolved');

    await syncDeleteRemote('sub-alice', 'proj-1', 'lib/Main.tsx', false);
    expect(remoteItem.trashed).toBe(true);
    expect(await idbGetSyncMeta('sub-alice', 'proj-1', 'lib/Main.tsx')).toBeUndefined();

    const projB: ProjectRecord = {
      id: 'proj-2',
      name: 'Project Two',
      description: 'Migrated',
      language: 'python',
      folders: ['src'],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      storageBackend: 'idb',
      openTabs: ['src/main.py'],
      activeTab: 'src/main.py',
    };
    const filesB: ProjectFile[] = [
      { path: 'src/main.py', content: 'print("hello from migrated project")', updatedAt: Date.now() },
      { path: 'README.md', content: '# Project Two', updatedAt: Date.now() },
    ];
    const mig = await migrateProjectsToDrive('sub-alice', 'alice@example.com', [{ project: projB, files: filesB }]);
    expect(mig.uploadedFiles).toBe(2);
    expect(mig.errors).toEqual([]);

    const bk = await backupProjectZipToDrive('sub-alice', 'alice@example.com', projB, filesB);
    expect(bk.name).toMatch(/Project-Two-.*\.zip$/);
    expect(mockGoogle.state.drives['sub-alice'].get(bk.fileId)?.parents).toEqual([r1.backupsId]);

    await idbClearAll();
    const cloudList = await discoverCloudProjects('sub-alice', 'alice@example.com');
    expect(cloudList.map((c) => c.name).sort()).toEqual(['Project One', 'Project Two']);
    const projTwoSummary = cloudList.find((c) => c.name === 'Project Two')!;
    const pulled = await pullProjectFromDrive('sub-alice', 'alice@example.com', projTwoSummary);
    expect(pulled.files.map((f) => f.path).sort()).toEqual(['README.md', 'src/main.py']);
    expect(pulled.files.find((f) => f.path === 'src/main.py')?.content).toBe('print("hello from migrated project")');
    expect((await idbGetDriveProject('sub-alice', pulled.record.id))?.driveFolderId).toBe(projTwoSummary.driveFolderId);

    const largeContent = 'X'.repeat(4.3 * 1024 * 1024);
    mockGoogle.state.lastUploadModes = [];
    const uBig = await syncSingleFileUpload('sub-alice', 'alice@example.com', 'proj-2', 'Project Two', {
      path: 'assets/large.bin.txt',
      content: largeContent,
      updatedAt: Date.now(),
    });
    expect(uBig.outcome).toBe('synced');
    expect(mockGoogle.state.lastUploadModes).toContain('resumable');
    expect(mockGoogle.state.drives['sub-alice'].get(uBig.meta!.driveFileId!)?.content.length).toBe(largeContent.length);

    await doOAuthLogin('sub-bob');
    const sessMulti = await fetchAuthSession();
    expect(sessMulti.accounts.length).toBe(2);
    expect(sessMulti.activeAccount?.email).toBe('bob@example.com');

    await expect(ensureRootStructure('sub-alice', 'alice@example.com')).rejects.toMatchObject({ status: 409 });

    const bobProjects = await discoverCloudProjects('sub-bob', 'bob@example.com');
    expect(bobProjects).toEqual([]);

    const switched = await switchGoogleAccount('sub-alice');
    expect(switched.activeAccount.email).toBe('alice@example.com');
  });

  it('runs scenarios 12, 13, 17, 18, 2: offline queue, coalesce/reconnect, expired token auto-refresh, revoked grant, logout', async () => {
    const onLineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await enqueueSyncOp({
      accountSub: 'sub-alice',
      projectId: 'proj-off',
      projectName: 'Offline Proj',
      op: 'upload-file',
      path: 'src/index.js',
      content: 'const a = 1;',
    });
    await enqueueSyncOp({
      accountSub: 'sub-alice',
      projectId: 'proj-off',
      projectName: 'Offline Proj',
      op: 'upload-file',
      path: 'src/index.js',
      content: 'const a = 2;',
    });
    expect((await idbListSyncQueue('sub-alice')).length).toBe(1);
    const offRes = await processSyncQueue('sub-alice', 'alice@example.com');
    expect(offRes.skippedOffline).toBe(true);

    onLineSpy.mockReturnValue(true);

    for (const tok of mockGoogle.state.tokens.values()) {
      if (tok.sub === 'sub-alice') tok.expired = true;
    }

    const onlineRes = await processSyncQueue('sub-alice', 'alice@example.com', {}, { ignoreBackoff: true });
    expect(onlineRes.synced).toBe(1);
    expect(onlineRes.failed).toBe(0);
    expect((await idbListSyncQueue('sub-alice')).length).toBe(0);
    const syncedMeta = await idbGetSyncMeta('sub-alice', 'proj-off', 'src/index.js');
    expect(mockGoogle.state.drives['sub-alice'].get(syncedMeta!.driveFileId!)?.content.toString('utf8')).toBe('const a = 2;');

    for (const tok of mockGoogle.state.tokens.values()) {
      if (tok.sub === 'sub-alice') tok.revoked = true;
    }
    for (const rt of mockGoogle.state.refreshTokens.values()) {
      if (rt.sub === 'sub-alice') rt.revoked = true;
    }
    await idbPutSyncQueueItem({
      id: 'sq-revoked',
      accountSub: 'sub-alice',
      projectId: 'proj-off',
      projectName: 'Offline Proj',
      op: 'upload-file',
      path: 'src/index.js',
      content: 'const a = 3;',
      createdAt: Date.now(),
      nextAttemptAt: Date.now(),
      retryCount: 0,
      status: 'pending',
    });
    let authErrCaught = false;
    await processSyncQueue(
      'sub-alice',
      'alice@example.com',
      { onAuthError: () => { authErrCaught = true; } },
      { ignoreBackoff: true }
    );
    expect(authErrCaught).toBe(true);
    expect((await idbListSyncQueue('sub-alice')).some((q) => q.id === 'sq-revoked')).toBe(true);

    const lo = await logoutGoogleAccount({ all: true, revoke: true });
    expect(lo.authenticated).toBe(false);
    expect(mockGoogle.state.revokedTokens.length).toBeGreaterThan(0);
  });
});
