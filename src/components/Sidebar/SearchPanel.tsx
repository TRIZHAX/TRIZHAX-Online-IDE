import React, { useMemo, useState } from 'react';
import { Search, Replace, CaseSensitive, Regex } from 'lucide-react';
import { IconThemeId, ProjectFile } from '../../types/ide';
import { FileIcon } from '../../utils/fileIcons';

interface SearchPanelProps {
  files: ProjectFile[];
  iconTheme: IconThemeId;
  onJumpToFile: (path: string, line: number) => void;
  onReplaceAllInFiles: (
    matcher: (text: string) => string,
    summary: string
  ) => void;
}

interface FileMatch {
  path: string;
  hits: { line: number; text: string }[];
}

export function SearchPanel({
  files,
  iconTheme,
  onJumpToFile,
  onReplaceAllInFiles,
}: SearchPanelProps): React.ReactElement {
  const [query, setQuery] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [regexError, setRegexError] = useState<string | null>(null);

  const results = useMemo<{ matches: FileMatch[]; totalHits: number }>(() => {
    setRegexError(null);
    if (!query) return { matches: [], totalHits: 0 };

    let regex: RegExp;
    try {
      const pattern = useRegex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      regex = new RegExp(pattern, caseSensitive ? 'g' : 'gi');
    } catch (err) {
      setRegexError((err as Error).message);
      return { matches: [], totalHits: 0 };
    }

    const matches: FileMatch[] = [];
    let totalHits = 0;

    for (const file of files) {
      if (file.isBinary) continue;
      const lines = file.content.split('\n');
      const hits: { line: number; text: string }[] = [];
      lines.forEach((lineText, idx) => {
        regex.lastIndex = 0;
        if (regex.test(lineText)) {
          hits.push({ line: idx + 1, text: lineText.trim().slice(0, 120) });
          totalHits += 1;
        }
      });
      if (hits.length > 0) matches.push({ path: file.path, hits });
    }

    return { matches, totalHits };
  }, [caseSensitive, files, query, useRegex]);

  const handleReplaceAll = () => {
    if (!query || regexError) return;
    const pattern = useRegex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(pattern, caseSensitive ? 'g' : 'gi');
    onReplaceAllInFiles(
      (text) => text.replace(regex, replaceText),
      `Replaced "${query}" with "${replaceText}"`
    );
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="px-3 py-2.5 border-b shrink-0" style={{ borderColor: 'var(--tx-border)' }}>
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
          Search & Replace
        </span>
      </div>

      <div className="p-2.5 space-y-2 border-b shrink-0" style={{ borderColor: 'var(--tx-border)' }}>
        <div className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-black/35 border border-slate-700/70">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search across all files..."
            className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-500 outline-none"
          />
          <button
            type="button"
            onClick={() => setCaseSensitive((v) => !v)}
            className={`p-1 rounded cursor-pointer ${caseSensitive ? 'bg-cyan-500/25 text-cyan-300' : 'text-slate-400 hover:text-white'}`}
            title="Match case"
          >
            <CaseSensitive className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setUseRegex((v) => !v)}
            className={`p-1 rounded cursor-pointer ${useRegex ? 'bg-purple-500/25 text-purple-300' : 'text-slate-400 hover:text-white'}`}
            title="Use regular expression"
          >
            <Regex className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-black/35 border border-slate-700/70">
          <Replace className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            placeholder="Replace with..."
            className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-500 outline-none"
          />
          <button
            type="button"
            disabled={!query || !!regexError || results.totalHits === 0}
            onClick={handleReplaceAll}
            className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-[10px] font-semibold text-white shrink-0 cursor-pointer"
          >
            All
          </button>
        </div>

        {regexError && <div className="text-[11px] text-rose-400">{regexError}</div>}
        {query && !regexError && (
          <div className="text-[11px] text-slate-400">
            {results.totalHits} result{results.totalHits === 1 ? '' : 's'} in {results.matches.length} file
            {results.matches.length === 1 ? '' : 's'}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {!query ? (
          <div className="text-xs text-slate-500 text-center py-8">
            Type a search query to scan all project files.
          </div>
        ) : results.matches.length === 0 ? (
          <div className="text-xs text-slate-500 text-center py-8">No matches found.</div>
        ) : (
          results.matches.map((match) => (
            <div key={match.path} className="space-y-0.5">
              <div className="flex items-center gap-1.5 px-1.5 py-1 text-xs font-semibold text-slate-200">
                <FileIcon path={match.path} theme={iconTheme} />
                <span className="truncate">{match.path}</span>
                <span className="ml-auto text-[10px] text-cyan-300 bg-cyan-500/15 px-1.5 rounded-full">
                  {match.hits.length}
                </span>
              </div>
              {match.hits.map((hit, idx) => (
                <button
                  key={`${match.path}:${hit.line}:${idx}`}
                  type="button"
                  onClick={() => onJumpToFile(match.path, hit.line)}
                  className="w-full text-left pl-6 pr-2 py-1 rounded text-[11px] text-slate-300 hover:bg-white/5 flex gap-2 cursor-pointer"
                >
                  <span className="text-cyan-400 font-mono shrink-0">{hit.line}</span>
                  <span className="truncate font-mono">{hit.text}</span>
                </button>
              ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
