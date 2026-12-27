import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import {
  collectParentFolders,
  dirname,
  extname,
  isUnsafePath,
  normalizePath,
  resolveRelativeImport,
} from '../src/utils/pathUtils';
import { buildProjectZipBlob, importProjectFromZip } from '../src/storage/zipService';
import { ProjectFile } from '../src/types/ide';

describe('pathUtils', () => {
  it('normalizes slashes and relative segments safely', () => {
    expect(normalizePath('src\\app//index.ts')).toBe('src/app/index.ts');
    expect(normalizePath('./src/../README.md')).toBe('README.md');
    expect(normalizePath('../../../etc/passwd')).toBe('etc/passwd');
  });

  it('detects unsafe traversal and drive paths', () => {
    expect(isUnsafePath('../secret.txt')).toBe(true);
    expect(isUnsafePath('a/../../b')).toBe(true);
    expect(isUnsafePath('C:\\Windows\\System32')).toBe(true);
    expect(isUnsafePath('src/foo\0.js')).toBe(true);
    expect(isUnsafePath('src/components/App.tsx')).toBe(false);
  });

  it('computes dirname, extname, parents, and relative imports', () => {
    expect(dirname('src/components/Button.tsx')).toBe('src/components');
    expect(extname('src/app.PY')).toBe('.py');
    expect(collectParentFolders('a/b/c/file.js')).toEqual(['a', 'a/b', 'a/b/c']);
    expect(resolveRelativeImport('src/pages/home.tsx', '../utils/math')).toBe('src/utils/math');
  });
});

describe('zipService', () => {
  it('exports directory structure and imports back accurately', async () => {
    const files: ProjectFile[] = [
      { path: 'index.html', content: '<h1>Hi</h1>', updatedAt: Date.now() },
      { path: 'src/main.py', content: 'print("ok")', updatedAt: Date.now() },
      { path: 'data/query.sql', content: 'SELECT 1;', updatedAt: Date.now() },
    ];
    const blob = await buildProjectZipBlob(files, ['src', 'data', 'empty_dir']);
    const buf = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(blob);
    });
    const result = await importProjectFromZip(buf);

    expect(result.files.map((f) => f.path).sort()).toEqual([
      'data/query.sql',
      'index.html',
      'src/main.py',
    ]);
    expect(result.files.find((f) => f.path === 'src/main.py')?.content).toBe('print("ok")');
    expect(result.folders).toContain('empty_dir');
    expect(result.skippedCount).toBe(0);
  });

  it('blocks Zip Slip traversal entries on import', async () => {
    const zip = new JSZip();
    zip.file('project/index.html', '<h1>Safe</h1>');
    zip.file('../../evil.sh', 'echo hacked');
    const buf = await zip.generateAsync({ type: 'arraybuffer' });

    const result = await importProjectFromZip(buf);
    expect(result.files.map((f) => f.path)).toEqual(['index.html']);
    expect(result.skippedCount).toBe(1);
  });
});
