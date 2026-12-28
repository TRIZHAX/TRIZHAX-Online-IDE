import { ProjectFile } from '../types/ide';
import { dirname, isProtectedSystemPath, isUnsafePath, joinPath, normalizePath } from '../utils/pathUtils';

export interface ShellContext {
  cwd: string;
  projectName: string;
  files: ProjectFile[];
  folders: string[];
  createFile: (path: string, content: string) => void;
  deletePath: (path: string, opts?: { recursive?: boolean }) => { ok: boolean; error?: string } | void;
  createFolder: (path: string) => void;
  renamePath: (oldPath: string, newPath: string) => void;
  runFile: (path: string) => void;
  downloadZip: () => void;
  clearTerminal: () => void;
  gitStatusText: () => string;
}

export interface ShellResult {
  stdout: string[];
  stderr: string[];
  nextCwd: string;
  handled: boolean;
}

function splitArgs(input: string): string[] {
  const args: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) quote = null;
      else current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current) {
        args.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current) args.push(current);
  return args;
}

function resolveShellPath(cwd: string, target: string): string | null {
  if (!target || target === '.') return cwd;
  if (target === '/' || target === '~') return '';
  if (target.includes('\0') || /^[a-zA-Z]:/.test(target.replace(/\\/g, '/'))) return null;
  const raw = target.startsWith('/') ? target.slice(1) : cwd ? `${cwd}/${target}` : target;
  if (isUnsafePath(raw)) return null;
  return normalizePath(raw);
}

function parseUnquotedRedirect(input: string): { cmdPart: string; op: '>' | '>>'; targetRaw: string } | null {
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      if (ch === quote && input[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '>') {
      const op: '>' | '>>' = input[i + 1] === '>' ? '>>' : '>';
      const cmdPart = input.slice(0, i).trim();
      const targetRaw = input.slice(i + op.length).trim();
      if (!cmdPart || !targetRaw || /\s/.test(targetRaw)) return null;
      return { cmdPart, op, targetRaw };
    }
  }
  return null;
}

export function executeShellScript(scriptContent: string, ctx: ShellContext): ShellResult {
  let liveFiles = [...ctx.files];
  let liveFolders = [...ctx.folders];
  let curCwd = ctx.cwd;
  const stdout: string[] = [];
  const stderr: string[] = [];

  for (const rawLine of scriptContent.split(/\r?\n/)) {
    const lineCtx: ShellContext = {
      ...ctx,
      cwd: curCwd,
      files: liveFiles,
      folders: liveFolders,
      createFile: (p, c) => {
        const norm = normalizePath(p);
        const exists = liveFiles.some((f) => normalizePath(f.path) === norm);
        liveFiles = exists
          ? liveFiles.map((f) => (normalizePath(f.path) === norm ? { ...f, content: c, updatedAt: Date.now() } : f))
          : [...liveFiles, { path: norm, content: c, updatedAt: Date.now() }];
        ctx.createFile(norm, c);
      },
      createFolder: (d) => {
        const norm = normalizePath(d);
        if (!liveFolders.includes(norm)) liveFolders = [...liveFolders, norm];
        ctx.createFolder(norm);
      },
      deletePath: (p, opts) => {
        const norm = normalizePath(p);
        const res = ctx.deletePath(norm, opts);
        if (res && !res.ok) return res;
        liveFiles = liveFiles.filter((f) => normalizePath(f.path) !== norm && !normalizePath(f.path).startsWith(`${norm}/`));
        liveFolders = liveFolders.filter((d) => normalizePath(d) !== norm && !normalizePath(d).startsWith(`${norm}/`));
        return res;
      },
      renamePath: (a, b) => {
        const from = normalizePath(a);
        const to = normalizePath(b);
        liveFiles = liveFiles.map((f) => (normalizePath(f.path) === from ? { ...f, path: to, updatedAt: Date.now() } : f));
        ctx.renamePath(from, to);
      },
    };
    const r = executeShellCommand(rawLine, lineCtx);
    stdout.push(...r.stdout);
    stderr.push(...r.stderr);
    curCwd = r.nextCwd;
  }

  return { stdout, stderr, nextCwd: curCwd, handled: true };
}

export function executeShellCommand(line: string, ctx: ShellContext): ShellResult {
  const trimmed = line.trim();
  const stdout: string[] = [];
  const stderr: string[] = [];
  let nextCwd = ctx.cwd;

  if (!trimmed || trimmed.startsWith('#')) {
    return { stdout, stderr, nextCwd, handled: true };
  }

  const redirect = !trimmed.startsWith('http') ? parseUnquotedRedirect(trimmed) : null;
  if (redirect) {
    const { cmdPart, op, targetRaw } = redirect;
    const inner = executeShellCommand(cmdPart, ctx);
    const target = resolveShellPath(ctx.cwd, targetRaw);
    if (!target || isProtectedSystemPath(target)) {
      return { stdout: [], stderr: ['Invalid redirect target path.'], nextCwd, handled: true };
    }
    const existing = ctx.files.find((f) => normalizePath(f.path) === target);
    const content = inner.stdout.join('\n') + (inner.stdout.length > 0 ? '\n' : '');
    if (op === '>>' && existing) {
      ctx.createFile(target, existing.content + content);
    } else {
      ctx.createFile(target, content);
    }
    return { stdout: [], stderr: inner.stderr, nextCwd: inner.nextCwd, handled: true };
  }

  const tokens = splitArgs(trimmed);
  const cmd = tokens[0];
  const args = tokens.slice(1);

  switch (cmd) {
    case 'help':
      stdout.push(
        'TRIZHAX Workspace Shell (virtual FS connected to your live project):',
        '  ls [dir]         List files and folders',
        '  tree             Display directory tree',
        '  pwd              Show current directory',
        '  cd <dir>         Change directory',
        '  cat <file>       Print file contents',
        '  head [-n N] <f>  Print first lines of a file',
        '  wc <file>        Count lines, words, bytes',
        '  grep <pat> [f]   Search text across workspace files',
        '  find [term]      Find files by name',
        '  echo <text>      Print text (supports > and >> redirect)',
        '  touch <file>     Create empty file',
        '  mkdir <dir>      Create folder',
        '  rm <path>        Delete file or folder',
        '  mv <src> <dst>   Move / rename file',
        '  cp <src> <dst>   Copy file',
        '  python3 <file>   Run Python file in Pyodide WASM',
        '  node <file>      Run JS/TS file in isolated Worker',
        '  run <file>       Execute file with its mapped runtime',
        '  git status       Show local VCS status',
        '  zip              Download project as ZIP',
        '  whoami / uname / date / clear'
      );
      break;

    case 'clear':
      ctx.clearTerminal();
      break;

    case 'pwd':
      stdout.push(ctx.cwd ? `/${ctx.projectName}/${ctx.cwd}` : `/${ctx.projectName}`);
      break;

    case 'whoami':
      stdout.push('trizhax (anonymous local session)');
      break;

    case 'uname':
      stdout.push('TRIZHAX-BrowserOS WebAssembly x86_64/wasm32');
      break;

    case 'date':
      stdout.push(new Date().toString());
      break;

    case 'echo':
      stdout.push(args.join(' '));
      break;

    case 'cd': {
      const target = resolveShellPath(ctx.cwd, args[0] || '');
      if (target === null) {
        stderr.push(`cd: ${args[0]}: Path escapes workspace root`);
        break;
      }
      if (!target) {
        nextCwd = '';
        break;
      }
      const isDir =
        ctx.folders.some((d) => normalizePath(d) === target) ||
        ctx.files.some((f) => normalizePath(f.path).startsWith(`${target}/`));
      if (isDir) nextCwd = target;
      else stderr.push(`cd: ${args[0]}: No such directory`);
      break;
    }

    case 'ls': {
      const target = resolveShellPath(ctx.cwd, args.find((a) => !a.startsWith('-')) || '');
      if (target === null) {
        stderr.push(`ls: cannot access '${args[0]}': Path escapes workspace root`);
        break;
      }
      const prefix = target ? `${target}/` : '';
      const entries = new Set<string>();

      for (const f of ctx.files) {
        const norm = normalizePath(f.path);
        if (!prefix || norm.startsWith(prefix)) {
          const rest = prefix ? norm.slice(prefix.length) : norm;
          const first = rest.split('/')[0];
          entries.add(rest.includes('/') ? `${first}/` : first);
        }
      }
      for (const d of ctx.folders) {
        const norm = normalizePath(d);
        if (!prefix || norm.startsWith(prefix)) {
          const rest = prefix ? norm.slice(prefix.length) : norm;
          if (rest) entries.add(`${rest.split('/')[0]}/`);
        }
      }
      const targetExistsAsDir =
        !target ||
        ctx.folders.some((d) => normalizePath(d) === target || normalizePath(d).startsWith(prefix)) ||
        ctx.files.some((f) => normalizePath(f.path).startsWith(prefix));
      if (!targetExistsAsDir) {
        stderr.push(`ls: cannot access '${args[0]}': No such file or directory`);
      } else if (entries.size > 0) {
        stdout.push(Array.from(entries).sort().join('  '));
      }
      break;
    }

    case 'tree': {
      stdout.push(`${ctx.projectName}/`);
      const allPaths = [
        ...ctx.folders.map((f) => `${normalizePath(f)}/`),
        ...ctx.files.map((f) => normalizePath(f.path)),
      ].sort();
      for (const p of allPaths) {
        const depth = p.replace(/\/$/, '').split('/').length - 1;
        stdout.push(`${'  '.repeat(depth)}├─ ${p}`);
      }
      break;
    }

    case 'cat': {
      if (!args[0]) {
        stderr.push('cat: missing file operand');
        break;
      }
      const target = resolveShellPath(ctx.cwd, args[0]);
      if (!target) {
        stderr.push(`cat: ${args[0]}: Invalid path`);
        break;
      }
      const file = ctx.files.find((f) => normalizePath(f.path) === target);
      if (!file) stderr.push(`cat: ${args[0]}: No such file`);
      else stdout.push(...file.content.split('\n'));
      break;
    }

    case 'head': {
      const nIdx = args.indexOf('-n');
      const count = nIdx >= 0 ? Number(args[nIdx + 1]) || 10 : 10;
      const targetArg = args.find((a, i) => !a.startsWith('-') && (nIdx < 0 || i !== nIdx + 1));
      if (!targetArg) {
        stderr.push('head: missing file operand');
        break;
      }
      const target = resolveShellPath(ctx.cwd, targetArg);
      if (!target) {
        stderr.push(`head: ${targetArg}: Invalid path`);
        break;
      }
      const file = ctx.files.find((f) => normalizePath(f.path) === target);
      if (!file) stderr.push(`head: ${targetArg}: No such file`);
      else stdout.push(...file.content.split('\n').slice(0, count));
      break;
    }

    case 'wc': {
      if (!args[0]) {
        stderr.push('wc: missing file operand');
        break;
      }
      const target = resolveShellPath(ctx.cwd, args[0]);
      if (!target) {
        stderr.push(`wc: ${args[0]}: Invalid path`);
        break;
      }
      const file = ctx.files.find((f) => normalizePath(f.path) === target);
      if (!file) stderr.push(`wc: ${args[0]}: No such file`);
      else {
        const lines = file.content.split('\n').length;
        const words = file.content.trim() ? file.content.trim().split(/\s+/).length : 0;
        stdout.push(`  ${lines}  ${words}  ${file.content.length} ${file.path}`);
      }
      break;
    }

    case 'grep': {
      if (!args[0]) {
        stderr.push('grep: missing search pattern');
        break;
      }
      const pattern = args[0];
      const fileFilter = args[1] ? resolveShellPath(ctx.cwd, args[1]) : undefined;
      if (args[1] && !fileFilter) {
        stderr.push(`grep: ${args[1]}: Invalid path`);
        break;
      }
      const candidates = fileFilter
        ? ctx.files.filter((f) => normalizePath(f.path) === fileFilter)
        : ctx.files;
      let matches = 0;
      for (const f of candidates) {
        f.content.split('\n').forEach((ln, idx) => {
          if (ln.toLowerCase().includes(pattern.toLowerCase())) {
            stdout.push(`${f.path}:${idx + 1}: ${ln}`);
            matches += 1;
          }
        });
      }
      if (matches === 0) stdout.push('(no matches)');
      break;
    }

    case 'find': {
      const term = (args[0] || '').toLowerCase();
      const hits = ctx.files
        .map((f) => f.path)
        .filter((p) => !term || p.toLowerCase().includes(term))
        .sort();
      stdout.push(...hits);
      break;
    }

    case 'touch': {
      if (!args[0]) {
        stderr.push('touch: missing file operand');
        break;
      }
      const target = resolveShellPath(ctx.cwd, args[0]);
      if (!target || isProtectedSystemPath(target)) {
        stderr.push(`touch: invalid path '${args[0]}'`);
        break;
      }
      if (!ctx.files.some((f) => normalizePath(f.path) === target)) {
        ctx.createFile(target, '');
      }
      stdout.push(`created ${target}`);
      break;
    }

    case 'mkdir': {
      const dirArg = args.find((a) => !a.startsWith('-'));
      if (!dirArg) {
        stderr.push('mkdir: missing directory name');
        break;
      }
      const target = resolveShellPath(ctx.cwd, dirArg);
      if (!target || isProtectedSystemPath(target)) {
        stderr.push(`mkdir: invalid path '${dirArg}'`);
        break;
      }
      ctx.createFolder(target);
      stdout.push(`created directory ${target}/`);
      break;
    }

    case 'rm': {
      let recursive = false;
      let force = false;
      const targetArgs: string[] = [];
      for (const a of args) {
        if (a.startsWith('-') && a.length > 1) {
          if (a.includes('r') || a.includes('R')) recursive = true;
          if (a.includes('f')) force = true;
        } else {
          targetArgs.push(a);
        }
      }
      if (targetArgs.length === 0) {
        stderr.push('rm: missing operand');
        break;
      }
      for (const targetArg of targetArgs) {
        const target = resolveShellPath(ctx.cwd, targetArg);
        if (target === null) {
          stderr.push(`rm: cannot remove '${targetArg}': Path escapes workspace root`);
          continue;
        }
        if (!target) {
          stderr.push(`rm: cannot remove '${targetArg}': Refusing to remove workspace root`);
          continue;
        }
        if (isProtectedSystemPath(target)) {
          stderr.push(`rm: cannot remove '${target}': Protected system path`);
          continue;
        }
        const prefix = `${target}/`;
        const isFile = ctx.files.some((f) => normalizePath(f.path) === target);
        const isFolder =
          ctx.folders.some((d) => normalizePath(d) === target || normalizePath(d).startsWith(prefix)) ||
          ctx.files.some((f) => normalizePath(f.path).startsWith(prefix));
        if (!isFile && !isFolder) {
          if (!force) {
            stderr.push(`rm: cannot remove '${targetArg}': No such file or directory`);
          }
          continue;
        }
        if (isFolder && !recursive) {
          stderr.push(`rm: cannot remove '${targetArg}': Is a directory (use rm -r)`);
          continue;
        }
        const res = ctx.deletePath(target, { recursive });
        if (res && !res.ok) {
          stderr.push(`rm: cannot remove '${targetArg}': ${res.error || 'Operation failed'}`);
        } else {
          stdout.push(`removed ${target}`);
        }
      }
      break;
    }

    case 'mv': {
      if (args.length < 2) {
        stderr.push('mv: usage: mv <source> <dest>');
        break;
      }
      const src = resolveShellPath(ctx.cwd, args[0]);
      const dst = resolveShellPath(ctx.cwd, args[1]);
      if (!src || !dst || isProtectedSystemPath(src) || isProtectedSystemPath(dst)) {
        stderr.push('mv: invalid source or destination path');
        break;
      }
      ctx.renamePath(src, dst);
      stdout.push(`moved ${src} -> ${dst}`);
      break;
    }

    case 'cp': {
      if (args.length < 2) {
        stderr.push('cp: usage: cp <source> <dest>');
        break;
      }
      const src = resolveShellPath(ctx.cwd, args[0]);
      const dst = resolveShellPath(ctx.cwd, args[1]);
      if (!src || !dst || isProtectedSystemPath(dst)) {
        stderr.push('cp: invalid source or destination path');
        break;
      }
      const file = ctx.files.find((f) => normalizePath(f.path) === src);
      if (!file) stderr.push(`cp: ${args[0]}: No such file`);
      else {
        ctx.createFile(dst, file.content);
        stdout.push(`copied ${src} -> ${dst}`);
      }
      break;
    }

    case 'python':
    case 'python3':
    case 'node':
    case 'run': {
      const fileArg = args[0];
      if (!fileArg) {
        stderr.push(`${cmd}: specify a file path, e.g. "${cmd} src/main.py"`);
        break;
      }
      const target = resolveShellPath(ctx.cwd, fileArg);
      if (!target) {
        stderr.push(`${cmd}: invalid path '${fileArg}'`);
        break;
      }
      const exists = ctx.files.find((f) => normalizePath(f.path) === target);
      if (!exists) {
        stderr.push(`${cmd}: can't open file '${target}': No such file`);
        break;
      }
      ctx.runFile(target);
      break;
    }

    case 'git': {
      if (args[0] === 'status' || !args[0]) {
        stdout.push(ctx.gitStatusText());
      } else {
        stdout.push('Use the Git panel on the left sidebar to stage, commit, diff, and manage branches.');
      }
      break;
    }

    case 'zip':
      ctx.downloadZip();
      stdout.push(`Exporting ${ctx.projectName}.zip ...`);
      break;

    case 'env':
      stdout.push(
        `PROJECT=${ctx.projectName}`,
        `PWD=/${ctx.projectName}${ctx.cwd ? `/${ctx.cwd}` : ''}`,
        'RUNTIME=TRIZHAX-Browser-Sandbox',
        'AUTH=none (no sign-in required)'
      );
      break;

    default: {
      if (cmd === 'bash' || cmd === 'sh') {
        const scriptPath = args[0] ? resolveShellPath(ctx.cwd, args[0]) : '';
        if (!scriptPath) {
          stderr.push(`${cmd}: ${args[0] || ''}: Invalid path`);
          break;
        }
        const scriptFile = ctx.files.find((f) => normalizePath(f.path) === scriptPath);
        if (!scriptFile) {
          stderr.push(`${cmd}: ${args[0] || ''}: No such file`);
        } else {
          const sr = executeShellScript(scriptFile.content, { ...ctx, cwd: nextCwd });
          stdout.push(...sr.stdout);
          stderr.push(...sr.stderr);
          nextCwd = sr.nextCwd;
        }
        break;
      }
      stderr.push(`trizhax-sh: command not found: ${cmd}. Type "help" for available commands.`);
      return { stdout, stderr, nextCwd, handled: false };
    }
  }

  void dirname;
  void joinPath;
  return { stdout, stderr, nextCwd, handled: true };
}
