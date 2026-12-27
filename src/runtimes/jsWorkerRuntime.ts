import { transform } from 'sucrase';
import { extname } from '../utils/pathUtils';

export interface JsRunCallbacks {
  onStdout: (line: string) => void;
  onStderr: (line: string) => void;
  onSystem: (line: string) => void;
  onExit: (code: number, durationMs: number) => void;
}

export interface RunningProcess {
  stop: () => void;
  evalRepl?: (code: string) => void;
}

export function transpileIfNeeded(filePath: string, code: string): string {
  const ext = extname(filePath);
  if (['.ts', '.mts', '.tsx', '.jsx'].includes(ext)) {
    const transforms: ('typescript' | 'jsx')[] = [];
    if (ext === '.ts' || ext === '.mts' || ext === '.tsx') transforms.push('typescript');
    if (ext === '.tsx' || ext === '.jsx') transforms.push('jsx');
    const out = transform(code, {
      transforms,
      filePath,
      production: false,
    });
    return out.code;
  }
  return code;
}

const WORKER_SCRIPT = `
function formatArg(val, seen) {
  if (val === undefined) return 'undefined';
  if (val === null) return 'null';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean' || typeof val === 'bigint') return String(val);
  if (typeof val === 'symbol') return val.toString();
  if (typeof val === 'function') return '[Function: ' + (val.name || 'anonymous') + ']';
  if (val instanceof Error) return val.stack || (val.name + ': ' + val.message);
  if (typeof val === 'object') {
    if (!seen) seen = new WeakSet();
    if (seen.has(val)) return '[Circular]';
    seen.add(val);
    try {
      if (Array.isArray(val)) {
        return '[' + val.map((item) => formatArg(item, seen)).join(', ') + ']';
      }
      if (val instanceof Map) {
        return 'Map(' + val.size + ') { ' + Array.from(val.entries()).map(([k, v]) => formatArg(k, seen) + ' => ' + formatArg(v, seen)).join(', ') + ' }';
      }
      if (val instanceof Set) {
        return 'Set(' + val.size + ') { ' + Array.from(val.values()).map((v) => formatArg(v, seen)).join(', ') + ' }';
      }
      return JSON.stringify(val, (k, v) => {
        if (typeof v === 'bigint') return v.toString() + 'n';
        if (typeof v === 'function') return '[Function: ' + (v.name || 'anonymous') + ']';
        return v;
      }, 2);
    } catch {
      return Object.prototype.toString.call(val);
    }
  }
  return String(val);
}

const origConsole = {
  log: (...args) => self.postMessage({ type: 'stdout', text: args.map((a) => formatArg(a)).join(' ') }),
  info: (...args) => self.postMessage({ type: 'stdout', text: args.map((a) => formatArg(a)).join(' ') }),
  debug: (...args) => self.postMessage({ type: 'stdout', text: args.map((a) => formatArg(a)).join(' ') }),
  warn: (...args) => self.postMessage({ type: 'stderr', text: '[WARN] ' + args.map((a) => formatArg(a)).join(' ') }),
  error: (...args) => self.postMessage({ type: 'stderr', text: args.map((a) => formatArg(a)).join(' ') }),
  table: (data) => self.postMessage({ type: 'stdout', text: formatArg(data) }),
  clear: () => self.postMessage({ type: 'system', text: '[console cleared]' }),
  assert: (cond, ...args) => {
    if (!cond) self.postMessage({ type: 'stderr', text: 'Assertion failed: ' + args.map((a) => formatArg(a)).join(' ') });
  },
};

// Replace console safely inside worker
Object.defineProperty(self, 'console', { value: origConsole, writable: false });

// Disable dangerous network/storage globals in untrusted script worker where possible
try { self.indexedDB = undefined; } catch {}

self.addEventListener('message', async (ev) => {
  const msg = ev.data;
  if (!msg) return;
  if (msg.type === 'run') {
    const start = performance.now();
    try {
      const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
      const fn = new AsyncFunction('console', msg.code);
      const result = await fn(origConsole);
      if (result !== undefined) {
        self.postMessage({ type: 'stdout', text: formatArg(result) });
      }
      self.postMessage({ type: 'done', code: 0, durationMs: Math.round(performance.now() - start) });
    } catch (err) {
      const text = err && err.stack ? err.stack : String(err);
      self.postMessage({ type: 'stderr', text });
      self.postMessage({ type: 'done', code: 1, durationMs: Math.round(performance.now() - start) });
    }
  } else if (msg.type === 'eval') {
    try {
      const val = (0, eval)(msg.code);
      self.postMessage({ type: 'stdout', text: '← ' + formatArg(val) });
    } catch (err) {
      self.postMessage({ type: 'stderr', text: String(err) });
    }
  }
});
`;

export function runJsInWorker(
  filePath: string,
  sourceCode: string,
  callbacks: JsRunCallbacks,
  timeoutMs = 15000
): RunningProcess {
  let compiled: string;
  try {
    compiled = transpileIfNeeded(filePath, sourceCode);
  } catch (err) {
    callbacks.onStderr(`Transpile Error (${filePath}): ${(err as Error).message}`);
    callbacks.onExit(1, 0);
    return { stop: () => {} };
  }

  const blob = new Blob([WORKER_SCRIPT], { type: 'text/javascript' });
  const workerUrl = URL.createObjectURL(blob);
  const worker = new Worker(workerUrl, { name: 'trizhax-js-runner' });
  let finished = false;
  const startedAt = performance.now();

  const cleanup = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    worker.terminate();
    URL.revokeObjectURL(workerUrl);
  };

  const timer = setTimeout(() => {
    if (finished) return;
    callbacks.onStderr(`Execution timed out after ${(timeoutMs / 1000).toFixed(1)}s (terminated for safety).`);
    const elapsed = Math.round(performance.now() - startedAt);
    cleanup();
    callbacks.onExit(124, elapsed);
  }, timeoutMs);

  worker.addEventListener('message', (ev) => {
    const data = ev.data as { type: string; text?: string; code?: number; durationMs?: number };
    if (data.type === 'stdout' && data.text !== undefined) {
      callbacks.onStdout(data.text);
    } else if (data.type === 'stderr' && data.text !== undefined) {
      callbacks.onStderr(data.text);
    } else if (data.type === 'system' && data.text !== undefined) {
      callbacks.onSystem(data.text);
    } else if (data.type === 'done') {
      const code = data.code ?? 0;
      const durationMs = data.durationMs ?? Math.round(performance.now() - startedAt);
      cleanup();
      callbacks.onExit(code, durationMs);
    }
  });

  worker.addEventListener('error', (err) => {
    callbacks.onStderr(err.message || 'Worker runtime error.');
    const elapsed = Math.round(performance.now() - startedAt);
    cleanup();
    callbacks.onExit(1, elapsed);
  });

  worker.postMessage({ type: 'run', code: compiled });

  return {
    stop: () => {
      if (finished) return;
      callbacks.onSystem('Process terminated by user.');
      const elapsed = Math.round(performance.now() - startedAt);
      cleanup();
      callbacks.onExit(130, elapsed);
    },
    evalRepl: (expr: string) => {
      if (!finished) worker.postMessage({ type: 'eval', code: expr });
    },
  };
}

export function evalDebugExpression(
  expr: string,
  callbacks: { onResult: (text: string) => void; onError: (text: string) => void }
): void {
  const blob = new Blob([WORKER_SCRIPT], { type: 'text/javascript' });
  const workerUrl = URL.createObjectURL(blob);
  const worker = new Worker(workerUrl);
  const timer = setTimeout(() => {
    worker.terminate();
    URL.revokeObjectURL(workerUrl);
    callbacks.onError('Expression timed out (3s limit).');
  }, 3000);

  worker.addEventListener('message', (ev) => {
    const data = ev.data as { type: string; text?: string };
    clearTimeout(timer);
    if (data.type === 'stdout') callbacks.onResult(data.text || '');
    else if (data.type === 'stderr') callbacks.onError(data.text || '');
    worker.terminate();
    URL.revokeObjectURL(workerUrl);
  });

  worker.postMessage({ type: 'eval', code: expr });
}
