
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';

const PORT = Number(process.env.PORT || 8787);
const SANDBOX_IMAGE = process.env.SANDBOX_IMAGE || 'trizhax-sandbox:latest';
const MAX_MEMORY_MB = Number(process.env.MAX_MEMORY_MB || 512);
const MAX_CPUS = String(process.env.MAX_CPUS || '1.0');
const MAX_TIMEOUT_SEC = Number(process.env.MAX_TIMEOUT_SEC || 60);
const RUNNER_TOKEN = process.env.RUNNER_TOKEN || '';
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX || 20);
const RATE_LIMIT_WINDOW_MS = 60_000;

const SUPPORTED_LANGUAGES = ['python', 'nodejs', 'javascript', 'c', 'cpp', 'java', 'php', 'ruby', 'go', 'bash'];
const activeSessions = new Map();
const rateBuckets = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const list = (rateBuckets.get(ip) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (list.length >= RATE_LIMIT_MAX) return false;
  list.push(now);
  rateBuckets.set(ip, list);
  return true;
}

function isSafeRelPath(rel) {
  if (!rel || typeof rel !== 'string' || rel.includes('\0')) return false;
  const slash = rel.replace(/\\/g, '/').trim();
  if (!slash || /^[a-zA-Z]:/.test(slash) || slash.startsWith('/')) return false;
  const norm = path.posix.normalize(slash);
  if (!norm || norm === '.' || norm.startsWith('/') || norm.startsWith('..') || norm.includes('/../')) {
    return false;
  }
  return true;
}

function allocateNoVncPort() {
  const used = new Set(Array.from(activeSessions.values(), (s) => s.novncPort).filter(Boolean));
  for (let i = 0; i < 50; i += 1) {
    const candidate = 20000 + crypto.randomInt(10000);
    if (!used.has(candidate)) return candidate;
  }
  throw new Error('No free noVNC port available.');
}

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
}

function sendJson(res, status, data) {
  setCors(res);
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

function stopContainer(containerName) {
  return new Promise((resolve) => {
    execFile('docker', ['rm', '-f', containerName], () => resolve());
  });
}

async function cleanupSession(sessionId) {
  const session = activeSessions.get(sessionId);
  if (!session) return;
  clearTimeout(session.timer);
  activeSessions.delete(sessionId);
  await stopContainer(session.containerName);
  await fs.rm(session.workDir, { recursive: true, force: true }).catch(() => {});
}

async function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  const declared = Number(req.headers['content-length'] || 0);
  if (declared > maxBytes) {
    req.resume();
    const err = new Error('Payload too large (2MB max).');
    err.statusCode = 413;
    throw err;
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      req.resume();
      const err = new Error('Payload too large (2MB max).');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

const server = http.createServer(async (req, res) => {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://localhost:${PORT}`);

  if (url.pathname === '/health' && req.method === 'GET') {
    sendJson(res, 200, {
      ok: true,
      languages: SUPPORTED_LANGUAGES,
      desktopGui: true,
      maxMemoryMb: MAX_MEMORY_MB,
      maxTimeoutSec: MAX_TIMEOUT_SEC,
      activeSessions: activeSessions.size,
    });
    return;
  }

  if (RUNNER_TOKEN) {
    const auth = req.headers.authorization || '';
    if (auth !== `Bearer ${RUNNER_TOKEN}`) {
      sendJson(res, 401, { error: 'Unauthorized runner token.' });
      return;
    }
  }

  if (url.pathname.startsWith('/api/sessions/') && req.method === 'DELETE') {
    const sessionId = decodeURIComponent(url.pathname.slice('/api/sessions/'.length));
    await cleanupSession(sessionId);
    sendJson(res, 200, { ok: true });
    return;
  }

  if (url.pathname === '/api/run' && req.method === 'POST') {
    const ip = req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(ip)) {
      sendJson(res, 429, { error: 'Rate limit exceeded. Try again in a minute.' });
      return;
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, err.statusCode || 400, { error: err.message });
      return;
    }

    const { language, entryFile, desktopGui = false, files = [] } = body || {};
    if (!SUPPORTED_LANGUAGES.includes(language)) {
      sendJson(res, 400, {
        error: `Language "${language}" is not installed in the default sandbox image. Extend cloud-runner/Dockerfile to add its toolchain.`,
      });
      return;
    }
    if (!isSafeRelPath(entryFile)) {
      sendJson(res, 400, { error: 'Invalid entryFile path.' });
      return;
    }

    const sessionId = crypto.randomBytes(10).toString('hex');
    const containerName = `trizhax-exec-${sessionId}`;
    const workDir = await fs.mkdtemp(path.join(os.tmpdir(), `trizhax-${sessionId}-`));

    try {
      for (const f of files) {
        if (!f || !isSafeRelPath(f.path)) continue;
        const abs = path.resolve(workDir, f.path);
        const relCheck = path.relative(workDir, abs);
        if (!relCheck || relCheck.startsWith('..') || path.isAbsolute(relCheck)) continue;
        await fs.mkdir(path.dirname(abs), { recursive: true });
        await fs.writeFile(abs, String(f.content ?? ''), 'utf8');
      }

      const dockerArgs = [
        'run',
        '--name',
        containerName,
        '--rm',
        '--memory',
        `${MAX_MEMORY_MB}m`,
        '--memory-swap',
        `${MAX_MEMORY_MB}m`,
        '--cpus',
        MAX_CPUS,
        '--pids-limit',
        '128',
        '--cap-drop=ALL',
        '--security-opt=no-new-privileges',
        '--read-only',
        '--tmpfs',
        '/tmp:rw,noexec,nosuid,size=128m',
        '--tmpfs',
        '/tmp/runtime:rw,exec,nosuid,size=64m',
        '-v',
        `${workDir}:/workspace:ro`,
        '-e',
        `TX_LANGUAGE=${language}`,
        '-e',
        `TX_ENTRY=${entryFile}`,
      ];

      if (desktopGui) {
        const novncPort = allocateNoVncPort();
        dockerArgs.push(
          '-e',
          'TX_MODE=gui',
          '-e',
          'TX_NOVNC_PORT=6080',
          '-p',
          `127.0.0.1:${novncPort}:6080`,
          SANDBOX_IMAGE
        );

        const proc = spawn('docker', dockerArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
        const timer = setTimeout(() => cleanupSession(sessionId), Math.max(MAX_TIMEOUT_SEC, 180) * 1000);
        activeSessions.set(sessionId, { containerName, workDir, timer, proc, novncPort });

        let stderrBuf = '';
        proc.stderr.on('data', (d) => (stderrBuf += d.toString()));
        proc.on('exit', () => cleanupSession(sessionId));

        await new Promise((r) => setTimeout(r, 1400));
        sendJson(res, 200, {
          sessionId,
          status: 'running',
          noVncUrl: `http://127.0.0.1:${novncPort}/vnc.html?autoconnect=1&resize=scale`,
          stdout: `Started isolated X11 + noVNC session (${sessionId}) for ${entryFile}.\n`,
          stderr: stderrBuf,
          exitCode: 0,
        });
        return;
      }

      dockerArgs.push('--network=none', '-e', 'TX_MODE=cli', SANDBOX_IMAGE);

      const proc = spawn('docker', dockerArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
      let stdout = '';
      let stderr = '';
      const maxOut = 256 * 1024;
      let timedOut = false;

      const timer = setTimeout(() => {
        timedOut = true;
        cleanupSession(sessionId);
      }, MAX_TIMEOUT_SEC * 1000);

      activeSessions.set(sessionId, { containerName, workDir, timer, proc });

      proc.stdout.on('data', (d) => {
        if (stdout.length < maxOut) stdout += d.toString();
      });
      proc.stderr.on('data', (d) => {
        if (stderr.length < maxOut) stderr += d.toString();
      });

      const exitCode = await new Promise((resolve) => {
        proc.on('close', (code) => resolve(code ?? 1));
        proc.on('error', (err) => {
          stderr += `\nDocker error: ${err.message}`;
          resolve(1);
        });
      });

      await cleanupSession(sessionId);
      sendJson(res, 200, {
        sessionId,
        status: 'stopped',
        stdout,
        stderr: timedOut ? `${stderr}\nExecution timed out after ${MAX_TIMEOUT_SEC}s.` : stderr,
        exitCode: timedOut ? 124 : exitCode,
      });
    } catch (err) {
      await cleanupSession(sessionId);
      sendJson(res, 500, { error: err.message });
    }
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[TRIZHAX cloud-runner] Listening on http://0.0.0.0:${PORT} (image: ${SANDBOX_IMAGE})`);
});
