import type http from 'node:http';

export interface AuthServerOverrides {
  port?: number;
  appOrigin?: string;
  clientId?: string;
  clientSecret?: string;
  redirectUri?: string;
  encryptionKeyRaw?: string;
  sessionSecret?: string;
  cookieSecure?: boolean | string;
  storePath?: string;
  authEndpoint?: string;
  tokenEndpoint?: string;
  revokeEndpoint?: string;
  userinfoEndpoint?: string;
  driveApiBase?: string;
  driveUploadBase?: string;
  rateLimitMax?: number;
}

export interface VaultStore {
  load: () => Promise<void>;
  getSession: (sessionId: string | null) => { activeSub?: string; accounts?: Record<string, unknown> } | null;
  setSession: (sessionId: string, sessionObj: unknown) => Promise<void>;
  deleteSession: (sessionId: string) => Promise<void>;
}

export function parseEncryptionKey(raw: string): Buffer | null;
export function encryptJson(obj: unknown, keyBuf: Buffer): string;
export function decryptJson(payloadStr: string, keyBuf: Buffer): unknown;
export function createAuthServer(overrides?: AuthServerOverrides): {
  server: http.Server;
  vault: VaultStore;
  cfg: Record<string, unknown>;
  configured: boolean;
  missingVars: string[];
};
