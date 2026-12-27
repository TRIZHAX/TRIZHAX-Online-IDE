import { ProblemDiagnostic, ProjectFile } from '../types/ide';
import { extname } from '../utils/pathUtils';

function stripPythonComment(line: string): string {
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote) {
      if (ch === '\\') {
        i += 1;
      } else if (ch === quote) {
        quote = null;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '#') {
      return line.slice(0, i);
    }
  }
  return line;
}

function stripPythonStrings(line: string): string {
  let out = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else {
      out += ch;
    }
  }
  return out;
}

export function lintFile(file: ProjectFile): ProblemDiagnostic[] {
  if (file.isBinary) return [];
  const ext = extname(file.path);
  const lines = file.content.split('\n');
  const diagnostics: ProblemDiagnostic[] = [];

  const push = (
    line: number,
    column: number,
    severity: ProblemDiagnostic['severity'],
    message: string,
    source: string
  ) => {
    diagnostics.push({
      id: `${file.path}:${line}:${column}:${message}`,
      filePath: file.path,
      line,
      column,
      severity,
      message,
      source,
    });
  };

  if (ext === '.json') {
    try {
      JSON.parse(file.content);
    } catch (err) {
      const msg = (err as Error).message;
      push(1, 1, 'error', `Invalid JSON: ${msg}`, 'JSON');
    }
    return diagnostics;
  }

  if (['.js', '.mjs', '.cjs', '.jsx', '.ts', '.mts', '.tsx'].includes(ext)) {
    lines.forEach((line, idx) => {
      const lineNo = idx + 1;
      if (/\beval\s*\(/.test(line)) {
        push(lineNo, line.indexOf('eval') + 1, 'warning', 'Avoid eval() — security and performance risk (no-eval).', 'ESLint');
      }
      if (/\bvar\s+\w+/.test(line) && !line.trim().startsWith('//')) {
        push(lineNo, line.indexOf('var') + 1, 'info', 'Prefer "let" or "const" over "var" (no-var).', 'ESLint');
      }
      if (/debugger\s*;?/.test(line) && !line.trim().startsWith('//')) {
        push(lineNo, line.indexOf('debugger') + 1, 'warning', 'Unexpected "debugger" statement (no-debugger).', 'ESLint');
      }
      if (/[^=!]==[^=]/.test(line) && !line.trim().startsWith('//')) {
        push(lineNo, Math.max(1, line.indexOf('==') + 1), 'info', 'Expected "===" instead of "==" (eqeqeq).', 'ESLint');
      }
      if (/\bTODO\b|\bFIXME\b/.test(line)) {
        push(lineNo, Math.max(1, line.search(/\b(TODO|FIXME)\b/) + 1), 'info', `Found note: ${line.trim()}`, 'Annotations');
      }
    });
    return diagnostics;
  }

  if (ext === '.py' || ext === '.pyw') {
    let parenDepth = 0;
    let bracketDepth = 0;
    let braceDepth = 0;
    let inTriple: string | null = null;

    lines.forEach((line, idx) => {
      const lineNo = idx + 1;
      if (/^\t+/.test(line)) {
        push(lineNo, 1, 'warning', 'Tab indentation detected — PEP 8 recommends 4 spaces.', 'Python Tools');
      }
      if (inTriple) {
        if (line.includes(inTriple)) inTriple = null;
        return;
      }
      if (/("""|''')/.test(line)) {
        const match = line.match(/("""|''')/)!;
        const delim = match[1];
        const count = line.split(delim).length - 1;
        if (count % 2 === 1) {
          inTriple = delim;
          return;
        }
      }
      const stripped = stripPythonComment(line);
      if (/^\s*except\s*:/.test(stripped)) {
        push(lineNo, 1, 'warning', 'Bare "except:" catches SystemExit and KeyboardInterrupt.', 'Python Tools');
      }
      const noStr = stripPythonStrings(stripped);
      for (const ch of noStr) {
        if (ch === '(') parenDepth += 1;
        else if (ch === ')') parenDepth -= 1;
        else if (ch === '[') bracketDepth += 1;
        else if (ch === ']') bracketDepth -= 1;
        else if (ch === '{') braceDepth += 1;
        else if (ch === '}') braceDepth -= 1;
      }
    });

    if (parenDepth !== 0) {
      push(lines.length, 1, 'error', 'Unbalanced parentheses "(" / ")".', 'Python Tools');
    }
    if (bracketDepth !== 0) {
      push(lines.length, 1, 'error', 'Unbalanced brackets "[" / "]".', 'Python Tools');
    }
    if (braceDepth !== 0) {
      push(lines.length, 1, 'error', 'Unbalanced braces "{" / "}".', 'Python Tools');
    }
    return diagnostics;
  }

  if (ext === '.html' || ext === '.htm') {
    lines.forEach((line, idx) => {
      const lineNo = idx + 1;
      if (/<img\b(?![^>]*\balt=)/i.test(line)) {
        push(lineNo, line.toLowerCase().indexOf('<img') + 1, 'warning', '<img> element is missing an "alt" attribute.', 'HTML A11y');
      }
    });
    return diagnostics;
  }

  if (ext === '.css') {
    const open = (file.content.match(/\{/g) || []).length;
    const close = (file.content.match(/\}/g) || []).length;
    if (open !== close) {
      push(lines.length, 1, 'error', `Unbalanced CSS braces: ${open} "{" vs ${close} "}".`, 'CSS');
    }
  }

  return diagnostics;
}

export function lintProject(files: ProjectFile[]): ProblemDiagnostic[] {
  const all: ProblemDiagnostic[] = [];
  for (const f of files) {
    all.push(...lintFile(f));
  }
  return all;
}
