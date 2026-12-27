import { CloudHealthInfo, CloudSessionInfo, LanguageId, ProjectFile } from '../types/ide';

export function normalizeRunnerUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

export async function probeCloudRunner(url: string): Promise<CloudHealthInfo> {
  const base = normalizeRunnerUrl(url);
  if (!base) {
    return {
      reachable: false,
      url: '',
      checkedAt: Date.now(),
      error: 'No Cloud Runner URL configured yet. Start cloud-runner/ with Docker Compose or enter your runner endpoint in Settings.',
    };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${base}/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      return {
        reachable: false,
        url: base,
        checkedAt: Date.now(),
        error: `Runner returned HTTP ${res.status}.`,
      };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      languages?: string[];
      desktopGui?: boolean;
      maxMemoryMb?: number;
      maxTimeoutSec?: number;
    };
    return {
      reachable: Boolean(data.ok),
      url: base,
      checkedAt: Date.now(),
      languages: data.languages,
      desktopGui: data.desktopGui,
      maxMemoryMb: data.maxMemoryMb,
      maxTimeoutSec: data.maxTimeoutSec,
    };
  } catch (err) {
    return {
      reachable: false,
      url: base,
      checkedAt: Date.now(),
      error: (err as Error).name === 'AbortError'
        ? 'Connection timed out after 5s.'
        : `Cannot reach runner: ${(err as Error).message}`,
    };
  }
}

export interface CloudRunCallbacks {
  onStdout: (text: string) => void;
  onStderr: (text: string) => void;
  onSession: (session: CloudSessionInfo) => void;
  onExit: (code: number, durationMs: number) => void;
}

export async function executeInCloudRunner(
  runnerUrl: string,
  runnerToken: string,
  language: LanguageId,
  entryFile: string,
  files: ProjectFile[],
  desktopGui: boolean,
  callbacks: CloudRunCallbacks
): Promise<{ stop: () => void }> {
  const base = normalizeRunnerUrl(runnerUrl);
  const start = performance.now();
  const controller = new AbortController();
  let sessionId: string | null = null;

  const stop = () => {
    controller.abort();
    if (sessionId && base) {
      fetch(`${base}/api/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
        headers: runnerToken ? { Authorization: `Bearer ${runnerToken}` } : undefined,
      }).catch(() => {});
    }
  };

  try {
    const res = await fetch(`${base}/api/run`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(runnerToken ? { Authorization: `Bearer ${runnerToken}` } : {}),
      },
      body: JSON.stringify({
        language,
        entryFile,
        desktopGui,
        files: files.filter((f) => !f.isBinary).map((f) => ({ path: f.path, content: f.content })),
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      callbacks.onStderr(`Cloud Runner rejected request (HTTP ${res.status}): ${errText || res.statusText}`);
      callbacks.onExit(1, Math.round(performance.now() - start));
      return { stop };
    }

    const data = (await res.json()) as {
      sessionId: string;
      stdout?: string;
      stderr?: string;
      exitCode?: number;
      noVncUrl?: string;
      wsUrl?: string;
      status?: CloudSessionInfo['status'];
    };

    sessionId = data.sessionId;
    callbacks.onSession({
      sessionId: data.sessionId,
      language,
      noVncUrl: data.noVncUrl,
      wsUrl: data.wsUrl,
      status: data.status || (desktopGui ? 'running' : 'stopped'),
    });

    if (data.stdout) callbacks.onStdout(data.stdout);
    if (data.stderr) callbacks.onStderr(data.stderr);
    callbacks.onExit(data.exitCode ?? 0, Math.round(performance.now() - start));
  } catch (err) {
    if ((err as Error).name !== 'AbortError') {
      callbacks.onStderr(`Cloud Runner error: ${(err as Error).message}`);
    }
    callbacks.onExit(1, Math.round(performance.now() - start));
  }

  return { stop };
}
