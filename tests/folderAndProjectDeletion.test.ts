import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  isProtectedSystemPath,
  validateWorkspacePath,
} from '../src/utils/pathUtils';
import {
  driveProjectKey,
  idbDeleteSyncQueueForPath,
  idbGetDriveProject,
  idbGetGitRepo,
  idbListSyncMetaForProject,
  idbListSyncQueue,
  idbPutSyncQueueItem,
  idbSaveDriveProject,
  idbSaveGitRepo,
  idbSaveSyncMeta,
  syncMetaKey,
} from '../src/storage/idb';
import {
  deleteProject,
  getLastActiveProjectId,
  listProjects,
  loadProjectFiles,
  saveProjectAndFiles,
  setLastActiveProjectId,
} from '../src/storage/storageManager';
import { opfsDeleteProject } from '../src/storage/opfs';
import { executeShellCommand, executeShellScript, ShellContext } from '../src/runtimes/bashRuntime';
import { ProjectFile, ProjectRecord } from '../src/types/ide';

const originalStorageDescriptor = Object.getOwnPropertyDescriptor(globalThis.navigator, 'storage');

function setMockStorage(mock: unknown) {
  Object.defineProperty(globalThis.navigator, 'storage', {
    value: mock,
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  if (originalStorageDescriptor) {
    Object.defineProperty(globalThis.navigator, 'storage', originalStorageDescriptor);
  } else {
    Reflect.deleteProperty(globalThis.navigator, 'storage');
  }
  vi.restoreAllMocks();
});

describe('Workspace path validation and protection', () => {
  it('accepts valid file and folder paths including spaces', () => {
    expect(validateWorkspacePath('WorkspaceFolder')).toEqual({ valid: true, path: 'WorkspaceFolder' });
    expect(validateWorkspacePath('WorkspaceFolder/Testing Project/main.py')).toEqual({
      valid: true,
      path: 'WorkspaceFolder/Testing Project/main.py',
    });
    expect(validateWorkspacePath('src\\components\\App.tsx')).toEqual({
      valid: true,
      path: 'src/components/App.tsx',
    });
  });

  it('rejects empty, traversal, drive-letter, invalid character, and protected paths', () => {
    expect(validateWorkspacePath('').valid).toBe(false);
    expect(validateWorkspacePath('   ').valid).toBe(false);
    expect(validateWorkspacePath('.').valid).toBe(false);
    expect(validateWorkspacePath('..').valid).toBe(false);
    expect(validateWorkspacePath('../secret.txt').valid).toBe(false);
    expect(validateWorkspacePath('a/../b').valid).toBe(false);
    expect(validateWorkspacePath('C:\\Windows\\System32').valid).toBe(false);
    expect(validateWorkspacePath('foo\0bar').valid).toBe(false);
    expect(validateWorkspacePath('bad*name?.js').valid).toBe(false);
    expect(validateWorkspacePath('.git').valid).toBe(false);
    expect(validateWorkspacePath('.git/config').valid).toBe(false);
    expect(validateWorkspacePath('.trizhax/meta').valid).toBe(false);
    expect(validateWorkspacePath('.system').valid).toBe(false);
    expect(isProtectedSystemPath('.git/HEAD')).toBe(true);
    expect(isProtectedSystemPath('src/index.ts')).toBe(false);
  });
});

describe('Project and folder deletion persistence & cleanup', () => {
  it('removes project files, git, driveProjects, syncMeta, syncQueue, and last active key', async () => {
    const accountSub = 'acct-del-test';
    const delProj: ProjectRecord = {
      id: 'proj-del-1',
      name: 'Testing Project',
      description: 'To delete',
      language: 'javascript',
      folders: ['WorkspaceFolder', 'WorkspaceFolder/Testing Project'],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      storageBackend: 'idb',
      openTabs: ['WorkspaceFolder/Testing Project/index.js'],
      activeTab: 'WorkspaceFolder/Testing Project/index.js',
    };
    const keepProj: ProjectRecord = {
      id: 'proj-keep-1',
      name: 'Keep Me',
      description: 'Should remain intact',
      language: 'html',
      folders: ['src'],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      storageBackend: 'idb',
      openTabs: ['src/index.html'],
      activeTab: 'src/index.html',
    };

    await saveProjectAndFiles(delProj, [
      { path: 'WorkspaceFolder/Testing Project/index.js', content: 'console.log(1)', updatedAt: Date.now() },
      { path: 'WorkspaceFolder/Testing Project/data.json', content: '{}', updatedAt: Date.now() },
    ]);
    await saveProjectAndFiles(keepProj, [
      { path: 'src/index.html', content: '<h1>Keep</h1>', updatedAt: Date.now() },
    ]);
    await idbSaveGitRepo({
      projectId: delProj.id,
      branch: 'main',
      branches: { main: null },
      stagedPaths: [],
      commits: [],
    });
    await idbSaveDriveProject({
      key: driveProjectKey(accountSub, delProj.id),
      accountSub,
      projectId: delProj.id,
      driveFolderId: 'df-del',
      folderName: delProj.name,
      subFolderIds: {},
      lastSyncedAt: Date.now(),
      status: 'synced',
    });
    await idbSaveSyncMeta({
      key: syncMetaKey(accountSub, delProj.id, 'WorkspaceFolder/Testing Project/index.js'),
      accountSub,
      projectId: delProj.id,
      path: 'WorkspaceFolder/Testing Project/index.js',
      kind: 'file',
      driveFileId: 'file-1',
      contentHash: 'abc',
      localUpdatedAt: Date.now(),
      remoteModifiedTime: new Date().toISOString(),
      lastSyncedAt: Date.now(),
      status: 'synced',
      retryCount: 0,
    });
    await idbPutSyncQueueItem({
      id: 'sq-create-del',
      accountSub,
      projectId: delProj.id,
      projectName: delProj.name,
      op: 'create-project',
      path: delProj.name,
      createdAt: Date.now(),
      nextAttemptAt: Date.now(),
      retryCount: 0,
      status: 'pending',
    });
    await idbPutSyncQueueItem({
      id: 'sq-file-del',
      accountSub,
      projectId: delProj.id,
      projectName: delProj.name,
      op: 'upload-file',
      path: 'WorkspaceFolder/Testing Project/index.js',
      content: 'x',
      createdAt: Date.now(),
      nextAttemptAt: Date.now(),
      retryCount: 0,
      status: 'pending',
    });
    await idbPutSyncQueueItem({
      id: 'sq-keep',
      accountSub,
      projectId: keepProj.id,
      projectName: keepProj.name,
      op: 'upload-file',
      path: 'src/index.html',
      content: 'y',
      createdAt: Date.now(),
      nextAttemptAt: Date.now(),
      retryCount: 0,
      status: 'pending',
    });

    await idbDeleteSyncQueueForPath(delProj.id, 'WorkspaceFolder/Testing Project', true);
    const queueAfterPathDelete = await idbListSyncQueue(accountSub);
    expect(queueAfterPathDelete.map((q) => q.id)).toEqual(['sq-create-del', 'sq-keep']);

    setLastActiveProjectId(delProj.id);
    await deleteProject(delProj.id);

    expect(getLastActiveProjectId()).toBeNull();
    expect((await listProjects()).some((p) => p.id === delProj.id)).toBe(false);
    expect((await loadProjectFiles(delProj))).toEqual([]);
    expect(await idbGetGitRepo(delProj.id)).toBeUndefined();
    expect(await idbGetDriveProject(accountSub, delProj.id)).toBeUndefined();
    expect(await idbListSyncMetaForProject(accountSub, delProj.id)).toEqual([]);
    expect((await idbListSyncQueue(accountSub)).map((q) => q.id)).toEqual(['sq-keep']);
    expect((await loadProjectFiles(keepProj)).length).toBe(1);

    await deleteProject(keepProj.id);
  });

  it('does not resurrect stale IndexedDB files when OPFS folder exists and is legitimately empty', async () => {
    const emptyProj: ProjectRecord = {
      id: 'proj-empty-opfs',
      name: 'Empty After Delete',
      description: 'OPFS empty regression test',
      language: 'html',
      folders: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      storageBackend: 'opfs',
      openTabs: [],
      activeTab: null,
    };
    await saveProjectAndFiles(emptyProj, [
      { path: 'stale.js', content: 'should not resurrect', updatedAt: Date.now() },
    ]);

    const emptyDirHandle = {
      kind: 'directory',
      entries: async function* () {},
    };
    const rootDirHandle = {
      getDirectoryHandle: async () => emptyDirHandle,
      removeEntry: async () => {},
    };
    const opfsRoot = {
      getDirectoryHandle: async () => rootDirHandle,
    };
    setMockStorage({ getDirectory: async () => opfsRoot });

    const loaded = await loadProjectFiles(emptyProj);
    expect(loaded).toEqual([]);

    await deleteProject(emptyProj.id);
  });

  it('ignores NotFoundError in OPFS delete but propagates real permission errors', async () => {
    const notFoundErr = Object.assign(new Error('missing'), { name: 'NotFoundError' });
    setMockStorage({
      getDirectory: async () => ({
        getDirectoryHandle: async () => ({
          removeEntry: async () => {
            throw notFoundErr;
          },
        }),
      }),
    });
    await expect(opfsDeleteProject('missing-id')).resolves.toBeUndefined();

    const permErr = Object.assign(new Error('permission denied'), { name: 'NotAllowedError' });
    setMockStorage({
      getDirectory: async () => ({
        getDirectoryHandle: async () => ({
          removeEntry: async () => {
            throw permErr;
          },
        }),
      }),
    });
    await expect(opfsDeleteProject('locked-id')).rejects.toThrow('permission denied');
    await expect(deleteProject('locked-id')).rejects.toThrow('permission denied');
  });

  it('persists folder creation, nested project deletion, empty parent removal, and folder rename', async () => {
    const proj: ProjectRecord = {
      id: 'proj-nested-flow',
      name: 'Nested Flow',
      description: '10-step scenario check',
      language: 'javascript',
      folders: ['Outer', 'Outer/Testing Project', 'Docs'],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      storageBackend: 'idb',
      openTabs: ['Outer/Testing Project/app.js'],
      activeTab: 'Outer/Testing Project/app.js',
    };
    const initialFiles: ProjectFile[] = [
      { path: 'Outer/Testing Project/app.js', content: 'console.log("hi")', updatedAt: Date.now() },
      { path: 'Outer/Testing Project/sub/nested.txt', content: 'deep', updatedAt: Date.now() },
      { path: 'Docs/guide.md', content: '# Guide', updatedAt: Date.now() },
    ];
    await saveProjectAndFiles(proj, initialFiles);

    const afterDeleteSubprojFiles = initialFiles.filter((f) => !f.path.startsWith('Outer/Testing Project/'));
    const afterDeleteSubprojFolders = proj.folders.filter(
      (d) => d !== 'Outer/Testing Project' && !d.startsWith('Outer/Testing Project/')
    );
    await saveProjectAndFiles({ ...proj, folders: afterDeleteSubprojFolders }, afterDeleteSubprojFiles);

    const check1 = (await listProjects()).find((p) => p.id === proj.id)!;
    expect([...check1.folders].sort()).toEqual(['Docs', 'Outer']);
    expect((await loadProjectFiles(check1)).map((f) => f.path)).toEqual(['Docs/guide.md']);

    const afterDeleteOuterFolders = check1.folders.filter((d) => d !== 'Outer');
    const afterRenameFolders = afterDeleteOuterFolders.map((d) => (d === 'Docs' ? 'Documentation' : d));
    const afterRenameFiles = (await loadProjectFiles(check1)).map((f) =>
      f.path.startsWith('Docs/') ? { ...f, path: `Documentation/${f.path.slice(5)}` } : f
    );
    await saveProjectAndFiles({ ...check1, folders: afterRenameFolders }, afterRenameFiles);

    const check2 = (await listProjects()).find((p) => p.id === proj.id)!;
    expect(check2.folders).toEqual(['Documentation']);
    expect((await loadProjectFiles(check2)).map((f) => f.path)).toEqual(['Documentation/guide.md']);

    await deleteProject(proj.id);
  });
});

describe('Virtual terminal rm safety and recursive deletion', () => {
  function makeCtx() {
    const files: ProjectFile[] = [
      { path: 'Outer/Testing Project/app.js', content: '1', updatedAt: Date.now() },
      { path: 'Outer/Testing Project/readme.md', content: '2', updatedAt: Date.now() },
      { path: 'notes.txt', content: '3', updatedAt: Date.now() },
    ];
    const folders = ['Outer', 'Outer/Testing Project', 'EmptyDir'];
    const deleteCalls: { path: string; recursive?: boolean }[] = [];
    const ctx: ShellContext = {
      cwd: '',
      projectName: 'Demo',
      files,
      folders,
      createFile: () => {},
      createFolder: () => {},
      renamePath: () => {},
      runFile: () => {},
      downloadZip: () => {},
      clearTerminal: () => {},
      gitStatusText: () => '',
      deletePath: (p, opts) => {
        deleteCalls.push({ path: p, recursive: opts?.recursive });
        return { ok: true };
      },
    };
    return { ctx, deleteCalls };
  }

  it('rejects missing files, directory without -r, root, traversal, and protected paths', () => {
    const { ctx, deleteCalls } = makeCtx();

    const missing = executeShellCommand('rm ghost.txt', ctx);
    expect(missing.stdout).toEqual([]);
    expect(missing.stderr[0]).toContain('No such file or directory');

    const dirNoFlag = executeShellCommand('rm Outer', ctx);
    expect(dirNoFlag.stdout).toEqual([]);
    expect(dirNoFlag.stderr[0]).toContain('Is a directory');

    const rootDel = executeShellCommand('rm -rf /', ctx);
    expect(rootDel.stdout).toEqual([]);
    expect(rootDel.stderr[0]).toContain('workspace root');

    const escapeDel = executeShellCommand('rm ../../etc/passwd', ctx);
    expect(escapeDel.stdout).toEqual([]);
    expect(escapeDel.stderr[0]).toContain('escapes workspace root');

    const gitDel = executeShellCommand('rm -rf .git', ctx);
    expect(gitDel.stdout).toEqual([]);
    expect(gitDel.stderr[0]).toContain('Protected system path');

    expect(deleteCalls).toEqual([]);
  });

  it('supports rm -r on nested folders and updates script state immediately', () => {
    const { ctx, deleteCalls } = makeCtx();
    const res = executeShellScript('rm -r "Outer/Testing Project"\nls Outer', ctx);
    expect(res.stderr).toEqual([]);
    expect(res.stdout).toContain('removed Outer/Testing Project');
    expect(deleteCalls).toEqual([{ path: 'Outer/Testing Project', recursive: true }]);
  });
});
