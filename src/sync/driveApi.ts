import {
  AuthConfigStatus,
  AuthSessionState,
  DriveFileEntry,
  DriveQuotaInfo,
  GoogleAccount,
} from '../types/sync';

export class DriveApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'DriveApiError';
    this.status = status;
    this.code = code;
  }
}

async function apiJson<T>(url: string, init: RequestInit = {}, accountSub?: string): Promise<T> {
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string> | undefined),
  };
  if (init.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (accountSub) {
    headers['X-Trizhax-Account'] = accountSub;
  }
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; code?: string };
  if (!res.ok) {
    throw new DriveApiError(
      data?.error || `Request failed (${res.status})`,
      res.status,
      data?.code
    );
  }
  return data;
}

export async function fetchAuthConfig(): Promise<AuthConfigStatus> {
  try {
    const res = await fetch('/api/auth/config', { credentials: 'include' });
    if (!res.ok) {
      return {
        reachable: false,
        configured: false,
        missingVars: [],
        error:
          res.status >= 500
            ? 'Auth server is not running or unreachable through the proxy. Start it with "npm run auth-server".'
            : `Auth server returned HTTP ${res.status}`,
      };
    }
    const data = (await res.json()) as {
      configured: boolean;
      missingVars: string[];
      scope?: string;
      redirectUri?: string;
      appOrigin?: string;
    };
    return { reachable: true, ...data };
  } catch {
    return {
      reachable: false,
      configured: false,
      missingVars: ['AUTH_SERVER_NOT_RUNNING'],
      error: 'Auth server is not running. Start it with "npm run auth-server" (see docs/GOOGLE_DRIVE_SETUP.md).',
    };
  }
}

export async function fetchAuthSession(): Promise<AuthSessionState> {
  try {
    const data = await apiJson<{
      configured: boolean;
      authenticated: boolean;
      activeAccount: GoogleAccount | null;
      accounts: GoogleAccount[];
    }>('/api/auth/session');
    return {
      loaded: true,
      backendReachable: true,
      configured: data.configured,
      authenticated: data.authenticated,
      activeAccount: data.activeAccount,
      accounts: data.accounts || [],
    };
  } catch {
    return {
      loaded: true,
      backendReachable: false,
      configured: false,
      authenticated: false,
      activeAccount: null,
      accounts: [],
    };
  }
}

export function startGoogleOAuthRedirect(prompt = 'select_account consent'): void {
  window.location.assign(`/api/auth/google/start?prompt=${encodeURIComponent(prompt)}`);
}

export async function switchGoogleAccount(sub: string): Promise<{
  activeAccount: GoogleAccount;
  accounts: GoogleAccount[];
}> {
  return apiJson('/api/auth/switch', {
    method: 'POST',
    body: JSON.stringify({ sub }),
  });
}

export async function logoutGoogleAccount(opts: { sub?: string; revoke?: boolean; all?: boolean } = {}): Promise<{
  authenticated: boolean;
  activeAccount?: GoogleAccount | null;
  accounts: GoogleAccount[];
}> {
  return apiJson('/api/auth/logout', {
    method: 'POST',
    body: JSON.stringify(opts),
  });
}

export async function fetchDriveQuota(accountSub: string): Promise<DriveQuotaInfo> {
  const data = await apiJson<{
    storageQuota?: {
      limit?: string;
      usage?: string;
      usageInDrive?: string;
      usageInDriveTrash?: string;
    };
  }>('/api/drive/about', {}, accountSub);
  const sq = data.storageQuota || {};
  return {
    limitBytes: Number(sq.limit || 0),
    usageBytes: Number(sq.usage || 0),
    usageInDriveBytes: Number(sq.usageInDrive || 0),
    usageInDriveTrashBytes: Number(sq.usageInDriveTrash || 0),
  };
}

export async function ensureDriveFolder(
  accountSub: string,
  params: {
    name: string;
    parentId?: string;
    appPropertyKey?: string;
    appPropertyValue?: string;
  }
): Promise<{ folder: DriveFileEntry; created: boolean }> {
  return apiJson(
    '/api/drive/folders/ensure',
    { method: 'POST', body: JSON.stringify(params) },
    accountSub
  );
}

export async function listDriveFiles(
  accountSub: string,
  folderId: string
): Promise<DriveFileEntry[]> {
  const collected: DriveFileEntry[] = [];
  let pageToken: string | undefined;
  do {
    const qs = new URLSearchParams({ folderId });
    if (pageToken) qs.set('pageToken', pageToken);
    const data = await apiJson<{ files?: DriveFileEntry[]; nextPageToken?: string }>(
      `/api/drive/files?${qs.toString()}`,
      {},
      accountSub
    );
    if (Array.isArray(data.files)) collected.push(...data.files);
    pageToken = data.nextPageToken;
  } while (pageToken);
  return collected;
}

export async function getDriveFileMeta(
  accountSub: string,
  fileId: string
): Promise<DriveFileEntry> {
  return apiJson(`/api/drive/files/${encodeURIComponent(fileId)}/meta`, {}, accountSub);
}

export async function downloadDriveFile(
  accountSub: string,
  fileId: string,
  binary = false
): Promise<{ content: string; isBase64: boolean; mimeType?: string; size: number }> {
  return apiJson(
    `/api/drive/files/${encodeURIComponent(fileId)}/download${binary ? '?binary=1' : ''}`,
    {},
    accountSub
  );
}

export async function uploadDriveFile(
  accountSub: string,
  params: {
    fileId?: string | null;
    parentId?: string;
    name: string;
    content: string;
    mimeType: string;
    isBase64?: boolean;
    appProperties?: Record<string, string>;
  }
): Promise<{ file: DriveFileEntry; uploadMode: 'multipart' | 'resumable'; bytesUploaded: number }> {
  return apiJson(
    '/api/drive/files/upload',
    { method: 'POST', body: JSON.stringify(params) },
    accountSub
  );
}

export async function patchDriveFile(
  accountSub: string,
  fileId: string,
  params: {
    name?: string;
    addParentId?: string;
    removeParentId?: string;
    appProperties?: Record<string, string>;
  }
): Promise<DriveFileEntry> {
  return apiJson(
    `/api/drive/files/${encodeURIComponent(fileId)}`,
    { method: 'PATCH', body: JSON.stringify(params) },
    accountSub
  );
}

export async function trashDriveFile(accountSub: string, fileId: string): Promise<void> {
  await apiJson(
    `/api/drive/files/${encodeURIComponent(fileId)}`,
    { method: 'DELETE' },
    accountSub
  );
}
