import React, { useMemo, useState } from 'react';
import { GitBranch, GitCommit as GitCommitIcon, Plus, Minus, Check, RotateCcw } from 'lucide-react';
import { GitFileStatus, GitRepoState, ProjectFile } from '../../types/ide';
import { computeGitStatus, computeLineDiff } from '../../services/gitService';

interface GitPanelProps {
  repo: GitRepoState | null;
  files: ProjectFile[];
  onStageFile: (path: string) => void;
  onUnstageFile: (path: string) => void;
  onStageAll: () => void;
  onUnstageAll: () => void;
  onCommit: (message: string) => void;
  onCreateBranch: (name: string) => void;
  onSwitchBranch: (name: string) => void;
  onDiscardFile: (status: GitFileStatus) => void;
}

export function GitPanel({
  repo,
  files,
  onStageFile,
  onUnstageFile,
  onStageAll,
  onUnstageAll,
  onCommit,
  onCreateBranch,
  onSwitchBranch,
  onDiscardFile,
}: GitPanelProps): React.ReactElement {
  const [message, setMessage] = useState('');
  const [newBranch, setNewBranch] = useState('');
  const [showBranchInput, setShowBranchInput] = useState(false);
  const [diffFile, setDiffFile] = useState<GitFileStatus | null>(null);

  const statuses = useMemo(() => (repo ? computeGitStatus(repo, files) : []), [repo, files]);
  const staged = statuses.filter((s) => s.staged);
  const unstaged = statuses.filter((s) => !s.staged);

  if (!repo) {
    return <div className="p-4 text-xs text-slate-400">Initializing local Git repository…</div>;
  }

  const badgeClass = (st: GitFileStatus['status']) => {
    if (st === 'modified') return 'text-amber-300';
    if (st === 'added' || st === 'untracked') return 'text-emerald-300';
    return 'text-rose-400';
  };

  const badgeChar = (st: GitFileStatus['status']) => {
    if (st === 'modified') return 'M';
    if (st === 'added') return 'A';
    if (st === 'untracked') return 'U';
    return 'D';
  };

  const diffLines = diffFile ? computeLineDiff(diffFile.oldContent || '', diffFile.newContent || '') : [];

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="px-3 py-2.5 border-b flex items-center justify-between shrink-0" style={{ borderColor: 'var(--tx-border)' }}>
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">Source Control</div>
          <div className="text-[10px] text-slate-500">Local Git VCS (IndexedDB)</div>
        </div>
        <button
          type="button"
          onClick={() => setShowBranchInput((v) => !v)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] text-cyan-300 hover:bg-white/5 cursor-pointer"
          style={{ borderColor: 'var(--tx-border)' }}
        >
          <GitBranch className="w-3 h-3" />
          {repo.branch}
        </button>
      </div>

      {showBranchInput && (
        <div className="p-2.5 border-b space-y-2 shrink-0 bg-black/25" style={{ borderColor: 'var(--tx-border)' }}>
          <div className="flex flex-wrap gap-1">
            {Object.keys(repo.branches).map((br) => (
              <button
                key={br}
                type="button"
                onClick={() => onSwitchBranch(br)}
                className={`px-2 py-0.5 rounded text-[10px] border cursor-pointer ${
                  br === repo.branch
                    ? 'bg-cyan-500/25 border-cyan-400/50 text-cyan-200'
                    : 'border-slate-700 text-slate-300 hover:bg-white/5'
                }`}
              >
                {br}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newBranch.trim()) {
                onCreateBranch(newBranch.trim());
                setNewBranch('');
              }
            }}
            className="flex gap-1"
          >
            <input
              value={newBranch}
              onChange={(e) => setNewBranch(e.target.value)}
              placeholder="New branch name..."
              className="flex-1 px-2 py-1 rounded bg-black/40 border border-slate-700 text-xs text-slate-100 outline-none"
            />
            <button
              type="submit"
              className="px-2 py-1 rounded bg-purple-600 hover:bg-purple-500 text-xs font-medium text-white cursor-pointer"
            >
              Create
            </button>
          </form>
        </div>
      )}

      <div className="p-2.5 border-b space-y-2 shrink-0" style={{ borderColor: 'var(--tx-border)' }}>
        <textarea
          rows={2}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Commit message..."
          className="w-full px-2.5 py-1.5 rounded-lg bg-black/35 border border-slate-700/70 text-xs text-slate-100 placeholder-slate-500 outline-none resize-none"
        />
        <button
          type="button"
          disabled={!message.trim() || statuses.length === 0}
          onClick={() => {
            onCommit(message.trim());
            setMessage('');
            setDiffFile(null);
          }}
          className="w-full py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-40 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          Commit {staged.length > 0 ? `(${staged.length} staged)` : statuses.length > 0 ? `All (${statuses.length})` : ''}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-3 min-h-0">
        {diffFile && (
          <div className="rounded-lg border overflow-hidden" style={{ borderColor: 'var(--tx-border-strong)' }}>
            <div className="px-2 py-1 bg-slate-900/90 flex items-center justify-between text-[11px]">
              <span className="truncate font-mono text-cyan-300">Diff: {diffFile.path}</span>
              <button type="button" onClick={() => setDiffFile(null)} className="text-slate-400 hover:text-white cursor-pointer">
                Close
              </button>
            </div>
            <div className="max-h-40 overflow-y-auto font-mono text-[10px] leading-relaxed bg-black/50 p-1">
              {diffLines.map((ln, idx) => (
                <div
                  key={idx}
                  className={
                    ln.type === 'add'
                      ? 'bg-emerald-500/15 text-emerald-300 px-1'
                      : ln.type === 'del'
                      ? 'bg-rose-500/15 text-rose-300 px-1'
                      : 'text-slate-400 px-1'
                  }
                >
                  {ln.type === 'add' ? '+' : ln.type === 'del' ? '-' : ' '} {ln.text}
                </div>
              ))}
            </div>
          </div>
        )}

        {staged.length > 0 && (
          <div>
            <div className="flex items-center justify-between px-1 mb-1">
              <span className="text-[10px] font-bold uppercase text-slate-400">Staged ({staged.length})</span>
              <button type="button" onClick={onUnstageAll} className="text-[10px] text-cyan-400 hover:underline cursor-pointer">
                Unstage all
              </button>
            </div>
            {staged.map((st) => (
              <div key={`st-${st.path}`} className="flex items-center justify-between gap-1 px-1.5 py-1 rounded hover:bg-white/5 text-xs">
                <button type="button" onClick={() => setDiffFile(st)} className="truncate flex-1 text-left text-slate-200 cursor-pointer">
                  {st.path}
                </button>
                <span className={`font-mono font-bold text-[10px] ${badgeClass(st.status)}`}>{badgeChar(st.status)}</span>
                <button type="button" onClick={() => onUnstageFile(st.path)} className="p-0.5 text-slate-400 hover:text-white cursor-pointer" title="Unstage">
                  <Minus className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div>
          <div className="flex items-center justify-between px-1 mb-1">
            <span className="text-[10px] font-bold uppercase text-slate-400">Changes ({unstaged.length})</span>
            {unstaged.length > 0 && (
              <button type="button" onClick={onStageAll} className="text-[10px] text-cyan-400 hover:underline cursor-pointer">
                Stage all
              </button>
            )}
          </div>
          {unstaged.length === 0 ? (
            <div className="px-2 py-2 text-[11px] text-slate-500">Working tree clean.</div>
          ) : (
            unstaged.map((st) => (
              <div key={`un-${st.path}`} className="flex items-center justify-between gap-1 px-1.5 py-1 rounded hover:bg-white/5 text-xs">
                <button type="button" onClick={() => setDiffFile(st)} className="truncate flex-1 text-left text-slate-200 cursor-pointer">
                  {st.path}
                </button>
                <span className={`font-mono font-bold text-[10px] ${badgeClass(st.status)}`}>{badgeChar(st.status)}</span>
                <button type="button" onClick={() => onDiscardFile(st)} className="p-0.5 text-slate-400 hover:text-rose-400 cursor-pointer" title="Revert change">
                  <RotateCcw className="w-3 h-3" />
                </button>
                <button type="button" onClick={() => onStageFile(st.path)} className="p-0.5 text-slate-400 hover:text-emerald-300 cursor-pointer" title="Stage">
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="pt-2 border-t" style={{ borderColor: 'var(--tx-border)' }}>
          <div className="text-[10px] font-bold uppercase text-slate-400 px-1 mb-1.5">
            History ({repo.commits.length})
          </div>
          <div className="space-y-1.5">
            {repo.commits.slice(0, 15).map((c) => (
              <div key={c.id} className="px-2 py-1.5 rounded-lg bg-black/25 border border-slate-800 text-[11px]">
                <div className="flex items-center gap-1.5 text-slate-100 font-medium">
                  <GitCommitIcon className="w-3 h-3 text-cyan-400 shrink-0" />
                  <span className="truncate">{c.message}</span>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500 mt-0.5">
                  <span className="font-mono text-purple-300">{c.id} · {c.branch}</span>
                  <span>{new Date(c.timestamp).toLocaleTimeString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
