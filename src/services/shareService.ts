import { LanguageId, ProjectFile } from '../types/ide';

interface SharedPayload {
  v: 1;
  name: string;
  language: LanguageId;
  activeTab: string | null;
  files: { path: string; content: string }[];
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function createShareUrl(
  name: string,
  language: LanguageId,
  activeTab: string | null,
  files: ProjectFile[]
): Promise<{ url: string; sizeBytes: number; tooLarge: boolean }> {
  const payload: SharedPayload = {
    v: 1,
    name,
    language,
    activeTab,
    files: files.filter((f) => !f.isBinary).map((f) => ({ path: f.path, content: f.content })),
  };
  const rawBytes = new TextEncoder().encode(JSON.stringify(payload));
  let encodedBytes = rawBytes;
  let prefix = 'txraw=';

  if (typeof CompressionStream !== 'undefined') {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    await writer.write(rawBytes);
    await writer.close();
    const compressed = await new Response(cs.readable).arrayBuffer();
    encodedBytes = new Uint8Array(compressed);
    prefix = 'txz=';
  }

  const hash = `#${prefix}${bytesToBase64Url(encodedBytes)}`;
  const url = `${window.location.origin}${window.location.pathname}${hash}`;
  return {
    url,
    sizeBytes: url.length,
    tooLarge: url.length > 32000,
  };
}

export async function parseShareUrlHash(hash: string): Promise<SharedPayload | null> {
  if (!hash || (!hash.startsWith('#txz=') && !hash.startsWith('#txraw='))) return null;
  try {
    const isCompressed = hash.startsWith('#txz=');
    const dataStr = hash.slice(isCompressed ? 5 : 7);
    const bytes = base64UrlToBytes(dataStr);
    let text: string;

    if (isCompressed && typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      await writer.write(new Uint8Array(buf));
      await writer.close();
      text = await new Response(ds.readable).text();
    } else {
      text = new TextDecoder().decode(bytes);
    }

    const parsed = JSON.parse(text) as SharedPayload;
    if (parsed.v !== 1 || !Array.isArray(parsed.files)) return null;
    return parsed;
  } catch {
    return null;
  }
}
