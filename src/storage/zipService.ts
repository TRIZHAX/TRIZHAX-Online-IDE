import JSZip from 'jszip';
import { ProjectFile } from '../types/ide';
import { collectParentFolders, isUnsafePath, normalizePath } from '../utils/pathUtils';
import { guessMimeType, isBinaryFileName } from '../utils/detectLanguage';

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function uint8ArrayToDataUrl(bytes: Uint8Array, mimeType: string): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

export async function buildProjectZipBlob(
  files: ProjectFile[],
  folders: string[] = []
): Promise<Blob> {
  const zip = new JSZip();

  for (const folder of folders) {
    const clean = normalizePath(folder);
    if (clean && !isUnsafePath(clean)) {
      zip.folder(clean);
    }
  }

  for (const file of files) {
    const clean = normalizePath(file.path);
    if (!clean || isUnsafePath(clean)) continue;
    if (file.isBinary && file.content.startsWith('data:')) {
      zip.file(clean, dataUrlToUint8Array(file.content), { binary: true });
    } else {
      zip.file(clean, file.content);
    }
  }

  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

export async function downloadProjectAsZip(
  projectName: string,
  files: ProjectFile[],
  folders: string[] = []
): Promise<void> {
  const blob = await buildProjectZipBlob(files, folders);
  const safeName = projectName.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-|-$/g, '') || 'trizhax-project';
  triggerBlobDownload(blob, `${safeName}.zip`);
}

export function downloadSingleFile(file: ProjectFile): void {
  const name = normalizePath(file.path).split('/').pop() || 'file.txt';
  if (file.isBinary && file.content.startsWith('data:')) {
    const bytes = dataUrlToUint8Array(file.content);
    const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const blob = new Blob([ab], { type: file.mimeType || guessMimeType(file.path) });
    triggerBlobDownload(blob, name);
  } else {
    const blob = new Blob([file.content], { type: file.mimeType || 'text/plain;charset=utf-8' });
    triggerBlobDownload(blob, name);
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importProjectFromZip(
  input: File | Blob | ArrayBuffer
): Promise<{ files: ProjectFile[]; folders: string[]; skippedCount: number }> {
  const zip = await JSZip.loadAsync(input);
  const rawPaths: { raw: string; normalized: string; entry: JSZip.JSZipObject }[] = [];
  let skippedCount = 0;

  zip.forEach((rawPath, entry) => {
    const origName = (entry as JSZip.JSZipObject & { unsafeOriginalName?: string }).unsafeOriginalName || rawPath;
    if (
      isUnsafePath(origName) ||
      isUnsafePath(rawPath) ||
      rawPath.startsWith('__MACOSX/') ||
      rawPath.includes('/.DS_Store')
    ) {
      skippedCount += 1;
      return;
    }
    const norm = normalizePath(rawPath);
    if (!norm) return;
    rawPaths.push({ raw: rawPath, normalized: norm, entry });
  });

  const topSegments = new Set(rawPaths.map((p) => p.normalized.split('/')[0]));
  const hasSingleRootFolder =
    topSegments.size === 1 &&
    rawPaths.every((p) => p.normalized.includes('/') || p.entry.dir);
  const rootPrefix = hasSingleRootFolder ? `${Array.from(topSegments)[0]}/` : '';

  const folderSet = new Set<string>();
  const files: ProjectFile[] = [];
  const now = Date.now();

  for (const item of rawPaths) {
    let relPath = item.normalized;
    if (rootPrefix && relPath.startsWith(rootPrefix)) {
      relPath = relPath.slice(rootPrefix.length);
    } else if (rootPrefix && relPath === rootPrefix.slice(0, -1)) {
      continue;
    }
    relPath = normalizePath(relPath);
    if (!relPath) continue;

    if (item.entry.dir) {
      folderSet.add(relPath);
      continue;
    }

    for (const parent of collectParentFolders(relPath)) {
      folderSet.add(parent);
    }

    const binary = isBinaryFileName(relPath);
    if (binary) {
      const bytes = await item.entry.async('uint8array');
      const mimeType = guessMimeType(relPath);
      files.push({
        path: relPath,
        content: uint8ArrayToDataUrl(bytes, mimeType),
        isBinary: true,
        mimeType,
        updatedAt: now,
      });
    } else {
      const content = await item.entry.async('string');
      files.push({
        path: relPath,
        content,
        isBinary: false,
        mimeType: guessMimeType(relPath),
        updatedAt: now,
      });
    }
  }

  return { files, folders: Array.from(folderSet).sort(), skippedCount };
}
