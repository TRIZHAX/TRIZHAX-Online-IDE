import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import {
  deleteProject,
  exportWorkspaceBackupJson,
  importWorkspaceBackupJson,
  listProjects,
  loadProjectFiles,
  saveProjectAndFiles,
} from '../src/storage/storageManager';
import {
  installCustomExtensionJson,
  loadExtensionStates,
  toggleExtensionEnabled,
  uninstallExtension,
} from '../src/extensions/extensionManager';
import { buildProjectZipBlob, importProjectFromZip } from '../src/storage/zipService';
import { lintProject } from '../src/services/linterService';
import { ProjectFile, ProjectRecord } from '../src/types/ide';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(__dirname, '..');

describe('Project Persistence & Extension Storage (IndexedDB)', () => {
  it('saves, reloads, exports JSON backup, restores, and deletes projects', async () => {
    const rec: ProjectRecord = {
      id: 'qa-persist-1',
      name: 'QA Test Project',
      description: 'Persistence verification',
      language: 'python',
      folders: ['src', 'data'],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      storageBackend: 'idb',
      openTabs: ['src/main.py'],
      activeTab: 'src/main.py',
    };
    const files: ProjectFile[] = [
      { path: 'src/main.py', content: 'print("persisted!")', updatedAt: Date.now() },
      { path: 'data/input.txt', content: 'hello', updatedAt: Date.now() },
    ];

    const backend = await saveProjectAndFiles(rec, files);
    expect(['opfs', 'idb']).toContain(backend);

    const listed = await listProjects();
    expect(listed.some((p) => p.id === 'qa-persist-1')).toBe(true);

    const loaded = await loadProjectFiles({ ...rec, storageBackend: backend });
    expect(loaded.map((f) => f.path).sort()).toEqual(['data/input.txt', 'src/main.py']);
    expect(loaded.find((f) => f.path === 'src/main.py')?.content).toBe('print("persisted!")');

    const backup = await exportWorkspaceBackupJson();
    await deleteProject('qa-persist-1');
    expect((await listProjects()).some((p) => p.id === 'qa-persist-1')).toBe(false);

    const restoredCount = await importWorkspaceBackupJson(backup);
    expect(restoredCount).toBeGreaterThanOrEqual(1);
    expect((await listProjects()).some((p) => p.id === 'qa-persist-1')).toBe(true);
    await deleteProject('qa-persist-1');
  });

  it('persists extension install, disable/enable, custom JSON install, and uninstall', async () => {
    let states = await loadExtensionStates();
    expect(states.get('trizhax.prettier')?.enabled).toBe(true);

    states = await toggleExtensionEnabled(states, 'trizhax.prettier', false);
    expect(states.get('trizhax.prettier')?.enabled).toBe(false);

    states = await toggleExtensionEnabled(states, 'trizhax.prettier', true);
    expect(states.get('trizhax.prettier')?.enabled).toBe(true);

    const custom = await installCustomExtensionJson(
      states,
      JSON.stringify({
        id: 'qa.custom-ext',
        name: 'QA Custom Ext',
        version: '1.0.0',
        category: 'Snippets',
        apiVersion: '1.0',
        contributes: {
          snippets: [{ label: 'qas', insertText: 'qa()', documentation: 'QA', languages: ['javascript'] }],
        },
      })
    );
    states = custom.states;
    expect(states.get('qa.custom-ext')?.installed).toBe(true);

    states = await uninstallExtension(states, 'qa.custom-ext');
    expect(states.has('qa.custom-ext')).toBe(false);
  });
});

describe('Performance & Concurrency Benchmarks (500-file project + parallel SQLite)', () => {
  it('lints, zips, and re-imports a 500-file project within reasonable time budgets', async () => {
    const bigFiles: ProjectFile[] = Array.from({ length: 500 }, (_, i) => ({
      path: `src/mod_${Math.floor(i / 25)}/file_${i}.${i % 2 === 0 ? 'js' : 'py'}`,
      content:
        i % 2 === 0
          ? `const value_${i} = ${i};\nconsole.log(value_${i});\n`
          : `def fn_${i}(x):\n    return x + ${i}\n`,
      updatedAt: Date.now(),
    }));

    const tLint0 = performance.now();
    const diags = lintProject(bigFiles);
    const lintMs = performance.now() - tLint0;
    expect(diags.length).toBe(0);
    expect(lintMs).toBeLessThan(2000);

    const tZip0 = performance.now();
    const blob = await buildProjectZipBlob(bigFiles, ['src']);
    const zipMs = performance.now() - tZip0;
    const buf = await new Promise<ArrayBuffer>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as ArrayBuffer);
      r.onerror = () => reject(r.error);
      r.readAsArrayBuffer(blob);
    });
    const tUnzip0 = performance.now();
    const imported = await importProjectFromZip(buf);
    const unzipMs = performance.now() - tUnzip0;
    expect(imported.files.length).toBe(500);
    expect(zipMs + unzipMs).toBeLessThan(10000);

    console.log(
      `[PERF_500_FILES] lint=${lintMs.toFixed(1)}ms zip=${zipMs.toFixed(1)}ms unzip=${unzipMs.toFixed(1)}ms zipBytes=${blob.size}`
    );
  });

  it('runs 8 concurrent isolated SQLite WASM executions cleanly', async () => {
    const initSqlJs = require(path.join(ROOT, 'node_modules/sql.js'));
    const SQL = await initSqlJs({
      locateFile: () => path.join(ROOT, 'node_modules/sql.js/dist/sql-wasm.wasm'),
    });
    const t0 = performance.now();
    const results = await Promise.all(
      Array.from({ length: 8 }, async (_, idx) => {
        const db = new SQL.Database();
        try {
          const r = db.exec(`CREATE TABLE t (n INT); INSERT INTO t VALUES (${idx}), (${idx * 10}); SELECT SUM(n) FROM t;`);
          return Number(r[0].values[0][0]);
        } finally {
          db.close();
        }
      })
    );
    const ms = performance.now() - t0;
    expect(results).toEqual([0, 11, 22, 33, 44, 55, 66, 77]);
    console.log(`[PERF_SQLITE_CONCURRENT_8] total=${ms.toFixed(1)}ms`);
  });
});
