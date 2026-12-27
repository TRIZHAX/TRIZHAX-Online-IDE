
export function normalizePath(input: string): string {
  const replaced = input.replace(/\\/g, '/').trim();
  const rawParts = replaced.split('/');
  const resolved: string[] = [];

  for (const part of rawParts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      resolved.pop();
      continue;
    }
    resolved.push(part);
  }

  return resolved.join('/');
}

export function isUnsafePath(input: string): boolean {
  if (!input || input.includes('\0')) return true;
  const replaced = input.replace(/\\/g, '/');
  if (/^[a-zA-Z]:/.test(replaced)) return true;
  const parts = replaced.split('/');
  let depth = 0;
  for (const part of parts) {
    if (part === '..') {
      depth -= 1;
      if (depth < 0) return true;
    } else if (part && part !== '.') {
      depth += 1;
    }
  }
  return false;
}

export function joinPath(...segments: string[]): string {
  return normalizePath(segments.filter(Boolean).join('/'));
}

export function dirname(filePath: string): string {
  const norm = normalizePath(filePath);
  const idx = norm.lastIndexOf('/');
  return idx === -1 ? '' : norm.slice(0, idx);
}

export function basename(filePath: string): string {
  const norm = normalizePath(filePath);
  const idx = norm.lastIndexOf('/');
  return idx === -1 ? norm : norm.slice(idx + 1);
}

export function extname(filePath: string): string {
  const base = basename(filePath);
  const idx = base.lastIndexOf('.');
  if (idx <= 0) return '';
  return base.slice(idx).toLowerCase();
}

export function collectParentFolders(filePath: string): string[] {
  const norm = normalizePath(filePath);
  const parts = norm.split('/');
  const parents: string[] = [];
  for (let i = 1; i < parts.length; i += 1) {
    parents.push(parts.slice(0, i).join('/'));
  }
  return parents;
}

export function resolveRelativeImport(fromFile: string, specifier: string): string {
  if (specifier.startsWith('/')) {
    return normalizePath(specifier);
  }
  const baseDir = dirname(fromFile);
  return normalizePath(baseDir ? `${baseDir}/${specifier}` : specifier);
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[<>:"|?*\x00-\x1f]/g, '_').replace(/^\/+|\/+$/g, '').trim();
}
