import { GitCommit, GitFileStatus, GitRepoState, ProjectFile } from '../types/ide';
import { idbGetGitRepo, idbSaveGitRepo } from '../storage/idb';

function shortHash(): string {
  const bytes = new Uint8Array(4);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 4; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function createInitialGitRepo(projectId: string, files: ProjectFile[]): GitRepoState {
  const snapshot: Record<string, string> = {};
  for (const f of files) {
    snapshot[f.path] = f.content;
  }
  const initialId = shortHash();
  const initialCommit: GitCommit = {
    id: initialId,
    message: 'Initial project snapshot',
    author: 'Local Workspace',
    branch: 'main',
    timestamp: Date.now(),
    parentId: null,
    snapshot,
  };
  return {
    projectId,
    branch: 'main',
    branches: { main: initialId },
    stagedPaths: [],
    commits: [initialCommit],
  };
}

export async function loadOrInitGitRepo(
  projectId: string,
  files: ProjectFile[]
): Promise<GitRepoState> {
  const existing = await idbGetGitRepo(projectId);
  if (existing) return existing;
  const fresh = createInitialGitRepo(projectId, files);
  await idbSaveGitRepo(fresh);
  return fresh;
}

export async function saveGitRepo(repo: GitRepoState): Promise<void> {
  await idbSaveGitRepo(repo);
}

export function getHeadCommit(repo: GitRepoState): GitCommit | null {
  const headId = repo.branches[repo.branch];
  if (!headId) return null;
  return repo.commits.find((c) => c.id === headId) || null;
}

export function computeGitStatus(repo: GitRepoState, files: ProjectFile[]): GitFileStatus[] {
  const head = getHeadCommit(repo);
  const headSnap = head?.snapshot || {};
  const currentMap = new Map(files.map((f) => [f.path, f.content]));
  const stagedSet = new Set(repo.stagedPaths);
  const statuses: GitFileStatus[] = [];

  for (const [path, content] of currentMap.entries()) {
    if (!(path in headSnap)) {
      statuses.push({
        path,
        status: head ? 'untracked' : 'added',
        staged: stagedSet.has(path),
        newContent: content,
      });
    } else if (headSnap[path] !== content) {
      statuses.push({
        path,
        status: 'modified',
        staged: stagedSet.has(path),
        oldContent: headSnap[path],
        newContent: content,
      });
    }
  }

  for (const [path, oldContent] of Object.entries(headSnap)) {
    if (!currentMap.has(path)) {
      statuses.push({
        path,
        status: 'deleted',
        staged: stagedSet.has(path),
        oldContent,
      });
    }
  }

  return statuses.sort((a, b) => a.path.localeCompare(b.path));
}

export function stageFile(repo: GitRepoState, path: string): GitRepoState {
  if (repo.stagedPaths.includes(path)) return repo;
  return { ...repo, stagedPaths: [...repo.stagedPaths, path] };
}

export function unstageFile(repo: GitRepoState, path: string): GitRepoState {
  return { ...repo, stagedPaths: repo.stagedPaths.filter((p) => p !== path) };
}

export function stageAllChanges(repo: GitRepoState, files: ProjectFile[]): GitRepoState {
  const statuses = computeGitStatus(repo, files);
  return { ...repo, stagedPaths: statuses.map((s) => s.path) };
}

export function unstageAll(repo: GitRepoState): GitRepoState {
  return { ...repo, stagedPaths: [] };
}

export function commitStaged(
  repo: GitRepoState,
  files: ProjectFile[],
  message: string
): GitRepoState {
  const trimmed = message.trim();
  if (!trimmed) throw new Error('Commit message cannot be empty.');
  const head = getHeadCommit(repo);
  const nextSnap: Record<string, string> = head ? { ...head.snapshot } : {};
  const fileMap = new Map(files.map((f) => [f.path, f.content]));

  const targets = repo.stagedPaths.length > 0 ? repo.stagedPaths : computeGitStatus(repo, files).map((s) => s.path);
  if (targets.length === 0) throw new Error('No changes to commit.');

  for (const p of targets) {
    if (fileMap.has(p)) nextSnap[p] = fileMap.get(p)!;
    else delete nextSnap[p];
  }

  const commitId = shortHash();
  const commit: GitCommit = {
    id: commitId,
    message: trimmed,
    author: 'Local Developer',
    branch: repo.branch,
    timestamp: Date.now(),
    parentId: head?.id ?? null,
    snapshot: nextSnap,
  };

  return {
    ...repo,
    branches: { ...repo.branches, [repo.branch]: commitId },
    stagedPaths: [],
    commits: [commit, ...repo.commits],
  };
}

export function createBranch(repo: GitRepoState, branchName: string): GitRepoState {
  const clean = branchName.trim().replace(/\s+/g, '-');
  if (!clean) throw new Error('Branch name cannot be empty.');
  if (clean in repo.branches) throw new Error(`Branch "${clean}" already exists.`);
  const headId = repo.branches[repo.branch] ?? null;
  return {
    ...repo,
    branch: clean,
    branches: { ...repo.branches, [clean]: headId },
    stagedPaths: [],
  };
}

export function switchBranch(
  repo: GitRepoState,
  branchName: string
): { repo: GitRepoState; restoredSnapshot: Record<string, string> | null } {
  if (!(branchName in repo.branches)) {
    throw new Error(`Branch "${branchName}" does not exist.`);
  }
  const headId = repo.branches[branchName];
  const commit = repo.commits.find((c) => c.id === headId);
  return {
    repo: { ...repo, branch: branchName, stagedPaths: [] },
    restoredSnapshot: commit ? { ...commit.snapshot } : null,
  };
}

export function computeLineDiff(oldText: string, newText: string): { type: 'ctx' | 'add' | 'del'; text: string }[] {
  const a = oldText.split('\n');
  const b = newText.split('\n');
  const out: { type: 'ctx' | 'add' | 'del'; text: string }[] = [];
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i += 1) {
    const lineA = a[i];
    const lineB = b[i];
    if (lineA === lineB) {
      if (lineA !== undefined) out.push({ type: 'ctx', text: lineA });
    } else {
      if (lineA !== undefined) out.push({ type: 'del', text: lineA });
      if (lineB !== undefined) out.push({ type: 'add', text: lineB });
    }
  }
  return out.slice(0, 400);
}
