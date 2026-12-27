import { ProjectFile } from '../types/ide';

export interface PythonRunCallbacks {
  onStatus: (message: string, progress?: number) => void;
  onStdout: (text: string) => void;
  onStderr: (text: string) => void;
  onPlotImage?: (dataUrl: string) => void;
  onExit: (code: number, durationMs: number) => void;
}

const PYODIDE_WORKER_SOURCE = `
let pyodide = null;
let loadedIndexUrl = '';

async function ensurePyodide(indexUrl) {
  if (pyodide && loadedIndexUrl === indexUrl) return pyodide;
  self.postMessage({ type: 'status', message: 'Downloading Pyodide WASM runtime...', progress: 20 });
  const moduleUrl = indexUrl.endsWith('/') ? indexUrl + 'pyodide.mjs' : indexUrl + '/pyodide.mjs';
  const mod = await import(moduleUrl);
  self.postMessage({ type: 'status', message: 'Initializing CPython WebAssembly VM...', progress: 60 });
  pyodide = await mod.loadPyodide({
    indexURL: indexUrl.endsWith('/') ? indexUrl : indexUrl + '/',
    stdout: (text) => self.postMessage({ type: 'stdout', text }),
    stderr: (text) => self.postMessage({ type: 'stderr', text }),
  });
  loadedIndexUrl = indexUrl;
  self.postMessage({ type: 'status', message: 'Pyodide ready.', progress: 100 });
  return pyodide;
}

self.addEventListener('message', async (ev) => {
  const msg = ev.data;
  if (!msg) return;

  if (msg.type === 'run') {
    const start = performance.now();
    try {
      const py = await ensurePyodide(msg.indexUrl);
      // Sync workspace files into Pyodide virtual MEMFS
      const rootDir = '/workspace';
      try { py.FS.mkdirTree(rootDir); } catch {}
      for (const f of msg.files) {
        const clean = f.path.replace(/^\\/+/, '');
        const full = rootDir + '/' + clean;
        const idx = full.lastIndexOf('/');
        if (idx > 0) {
          py.FS.mkdirTree(full.slice(0, idx));
        }
        py.FS.writeFile(full, f.content);
      }
      py.FS.chdir(rootDir);

      // Re-route stdout/stderr fresh for each execution
      py.setStdout({ batched: (line) => self.postMessage({ type: 'stdout', text: line }) });
      py.setStderr({ batched: (line) => self.postMessage({ type: 'stderr', text: line }) });

      // Provide a safe non-blocking input() shim notice
      await py.runPythonAsync(\`
import builtins, sys
if '/workspace' not in sys.path:
    sys.path.insert(0, '/workspace')
def _trizhax_input(prompt=""):
    print(prompt, end="")
    raise RuntimeError("Interactive stdin input() is not supported in browser Worker mode yet. Pass sample values or use the Cloud Linux Runner.")
builtins.input = _trizhax_input
\`);

      // If matplotlib is imported, intercept plt.show() to send PNG plots to Live Preview
      const usesMatplotlib = /\\bimport\\s+matplotlib\\b|\\bfrom\\s+matplotlib\\b/.test(msg.code);
      if (usesMatplotlib) {
        self.postMessage({ type: 'status', message: 'Loading matplotlib via Pyodide...', progress: 75 });
        await py.loadPackage('matplotlib');
        await py.runPythonAsync(\`
import os, io, base64
os.environ['MPLBACKEND'] = 'AGG'
import matplotlib.pyplot as plt
def _trizhax_show(*args, **kwargs):
    buf = io.BytesIO()
    plt.savefig(buf, format='png', bbox_inches='tight', facecolor='#0b1020')
    buf.seek(0)
    b64 = base64.b64encode(buf.read()).decode('ascii')
    print('__TRIZHAX_PLOT__:' + b64)
    plt.close('all')
plt.show = _trizhax_show
\`);
      }

      // Check numpy/pandas if directly imported
      const pkgChecks = [
        ['numpy', /\\b(?:import|from)\\s+numpy\\b/],
        ['scipy', /\\b(?:import|from)\\s+scipy\\b/],
        ['pandas', /\\b(?:import|from)\\s+pandas\\b/],
      ];
      for (const [pkg, re] of pkgChecks) {
        if (re.test(msg.code)) {
          self.postMessage({ type: 'status', message: 'Loading ' + pkg + ' package...', progress: 80 });
          await py.loadPackage(pkg);
        }
      }

      self.postMessage({ type: 'status', message: 'Executing Python...', progress: 95 });
      const result = await py.runPythonAsync(msg.code);
      if (result !== undefined && result !== null) {
        const str = String(result);
        if (str) self.postMessage({ type: 'stdout', text: str });
      }
      self.postMessage({ type: 'done', code: 0, durationMs: Math.round(performance.now() - start) });
    } catch (err) {
      self.postMessage({ type: 'stderr', text: err && err.message ? err.message : String(err) });
      self.postMessage({ type: 'done', code: 1, durationMs: Math.round(performance.now() - start) });
    }
  } else if (msg.type === 'eval') {
    try {
      const py = await ensurePyodide(msg.indexUrl);
      const val = await py.runPythonAsync(msg.code);
      self.postMessage({ type: 'stdout', text: '← ' + (val === undefined ? 'None' : String(val)) });
    } catch (err) {
      self.postMessage({ type: 'stderr', text: err && err.message ? err.message : String(err) });
    }
  }
});
`;

class PyodideManager {
  private worker: Worker | null = null;
  private workerUrl: string | null = null;
  private activeTimer: ReturnType<typeof setTimeout> | null = null;
  private activeCallbacks: PythonRunCallbacks | null = null;
  private startedAt = 0;

  private ensureWorker(): Worker {
    if (!this.worker) {
      const blob = new Blob([PYODIDE_WORKER_SOURCE], { type: 'text/javascript' });
      this.workerUrl = URL.createObjectURL(blob);
      this.worker = new Worker(this.workerUrl, { type: 'module', name: 'trizhax-pyodide' });
      this.worker.addEventListener('message', (ev) => this.handleMessage(ev.data));
      this.worker.addEventListener('error', (err) => {
        if (this.activeCallbacks) {
          this.activeCallbacks.onStderr(`Pyodide Worker Error: ${err.message || 'Failed to load runtime.'}`);
          this.finish(1);
        }
        this.terminate();
      });
    }
    return this.worker;
  }

  private handleMessage(data: { type: string; text?: string; message?: string; progress?: number; code?: number; durationMs?: number }): void {
    const cb = this.activeCallbacks;
    if (!cb) return;
    if (data.type === 'status') {
      cb.onStatus(data.message || '', data.progress);
    } else if (data.type === 'stdout') {
      const line = data.text || '';
      if (line.startsWith('__TRIZHAX_PLOT__:')) {
        const b64 = line.slice('__TRIZHAX_PLOT__:'.length);
        cb.onPlotImage?.(`data:image/png;base64,${b64}`);
      } else {
        cb.onStdout(line);
      }
    } else if (data.type === 'stderr') {
      cb.onStderr(data.text || '');
    } else if (data.type === 'done') {
      this.finish(data.code ?? 0, data.durationMs);
    }
  }

  private finish(exitCode: number, durationMs?: number): void {
    if (this.activeTimer) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
    const cb = this.activeCallbacks;
    this.activeCallbacks = null;
    if (cb) {
      cb.onExit(exitCode, durationMs ?? Math.round(performance.now() - this.startedAt));
    }
  }

  run(
    code: string,
    files: ProjectFile[],
    indexUrl: string,
    callbacks: PythonRunCallbacks,
    timeoutMs = 90000
  ): { stop: () => void; evalRepl: (expr: string) => void } {
    this.activeCallbacks = callbacks;
    this.startedAt = performance.now();
    const worker = this.ensureWorker();

    this.activeTimer = setTimeout(() => {
      callbacks.onStderr(`Python execution exceeded ${(timeoutMs / 1000).toFixed(0)}s limit and was terminated.`);
      this.terminate();
      callbacks.onExit(124, Math.round(performance.now() - this.startedAt));
    }, timeoutMs);

    worker.postMessage({
      type: 'run',
      code,
      indexUrl,
      files: files.filter((f) => !f.isBinary).map((f) => ({ path: f.path, content: f.content })),
    });

    return {
      stop: () => {
        if (!this.activeCallbacks) return;
        callbacks.onStderr('Python execution stopped by user.');
        this.terminate();
        callbacks.onExit(130, Math.round(performance.now() - this.startedAt));
      },
      evalRepl: (expr: string) => {
        worker.postMessage({ type: 'eval', code: expr, indexUrl });
      },
    };
  }

  terminate(): void {
    if (this.activeTimer) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    if (this.workerUrl) {
      URL.revokeObjectURL(this.workerUrl);
      this.workerUrl = null;
    }
    this.activeCallbacks = null;
  }
}

export const pyodideManager = new PyodideManager();
