import { ProjectFile } from '../types/ide';
import { normalizePath } from '../utils/pathUtils';
import { guessMimeType } from '../utils/detectLanguage';

const ROOT_DIR = 'trizhax-projects';

export function isOpfsSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.storage !== 'undefined' &&
    typeof navigator.storage.getDirectory === 'function'
  );
}

async function getProjectsRoot(): Promise<FileSystemDirectoryHandle> {
  const opfsRoot = await navigator.storage.getDirectory();
  return opfsRoot.getDirectoryHandle(ROOT_DIR, { create: true });
}

async function getDirHandleForPath(
  base: FileSystemDirectoryHandle,
  segments: string[],
  create: boolean
): Promise<FileSystemDirectoryHandle> {
  let current = base;
  for (const seg of segments) {
    if (!seg) continue;
    current = await current.getDirectoryHandle(seg, { create });
  }
  return current;
}

function isNotFoundError(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { name?: string }).name === 'NotFoundError');
}

export async function opfsSaveFiles(projectId: string, files: ProjectFile[]): Promise<void> {
  const root = await getProjectsRoot();
  try {
    await root.removeEntry(projectId, { recursive: true });
  } catch (err) {
    if (!isNotFoundError(err)) throw err;
  }
  const projectDir = await root.getDirectoryHandle(projectId, { create: true });

  for (const file of files) {
    const norm = normalizePath(file.path);
    if (!norm) continue;
    const parts = norm.split('/');
    const fileName = parts.pop()!;
    const dir = await getDirHandleForPath(projectDir, parts, true);
    const handle = await dir.getFileHandle(fileName, { create: true });
    const writable = await handle.createWritable();
    await writable.write(file.content);
    await writable.close();
  }
}

export async function opfsLoadFiles(projectId: string): Promise<ProjectFile[] | null> {
  try {
    const root = await getProjectsRoot();
    const projectDir = await root.getDirectoryHandle(projectId, { create: false });
    const collected: ProjectFile[] = [];

    async function walk(dir: FileSystemDirectoryHandle, prefix: string): Promise<void> {
      const iterable = dir as FileSystemDirectoryHandle & {
        entries: () => AsyncIterable<[string, FileSystemHandle]>;
      };
      for await (const [name, entry] of iterable.entries()) {
        const fullPath = prefix ? `${prefix}/${name}` : name;
        if (entry.kind === 'directory') {
          await walk(entry as FileSystemDirectoryHandle, fullPath);
        } else {
          const fileHandle = entry as FileSystemFileHandle;
          const fileObj = await fileHandle.getFile();
          const content = await fileObj.text();
          collected.push({
            path: fullPath,
            content,
            mimeType: fileObj.type || guessMimeType(fullPath),
            isBinary: fullPath.endsWith('.png') || fullPath.endsWith('.jpg') || content.startsWith('data:'),
            updatedAt: fileObj.lastModified || Date.now(),
          });
        }
      }
    }

    await walk(projectDir, '');
    return collected;
  } catch {
    return null;
  }
}

export async function opfsDeleteProject(projectId: string): Promise<void> {
  try {
    const root = await getProjectsRoot();
    await root.removeEntry(projectId, { recursive: true });
  } catch (err) {
    if (!isNotFoundError(err)) throw err;
  }
}

export async function opfsCountProjects(): Promise<number> {
  if (!isOpfsSupported()) return 0;
  try {
    const root = await getProjectsRoot();
    let count = 0;
    const iterable = root as FileSystemDirectoryHandle & {
      entries: () => AsyncIterable<[string, FileSystemHandle]>;
    };
    for await (const [, entry] of iterable.entries()) {
      if (entry.kind === 'directory') count += 1;
    }
    return count;
  } catch {
    return 0;
  }
}

export async function opfsClearAll(): Promise<void> {
  if (!isOpfsSupported()) return;
  try {
    const opfsRoot = await navigator.storage.getDirectory();
    await opfsRoot.removeEntry(ROOT_DIR, { recursive: true });
  } catch (err) {
    if (!isNotFoundError(err)) throw err;
  }
}
