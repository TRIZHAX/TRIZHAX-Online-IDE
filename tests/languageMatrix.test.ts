import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { detectLanguageId, detectMonacoLanguage } from '../src/utils/detectLanguage';
import { LANGUAGES } from '../src/constants/languages';
import { formatCode } from '../src/services/formatterService';
import { lintFile } from '../src/services/linterService';
import { buildPreviewBundle } from '../src/runtimes/webPreviewRuntime';
import { transpileIfNeeded } from '../src/runtimes/jsWorkerRuntime';
import { renderSafeMarkdown } from '../src/runtimes/markdownRuntime';
import { ProjectFile } from '../src/types/ide';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(__dirname, '..');

const basicLangs = new Set(
  fs
    .readdirSync(path.join(ROOT, 'node_modules/monaco-editor/esm/vs/basic-languages'))
    .filter((d) => fs.statSync(path.join(ROOT, 'node_modules/monaco-editor/esm/vs/basic-languages', d)).isDirectory())
);
const richLangs = new Set(
  fs
    .readdirSync(path.join(ROOT, 'node_modules/monaco-editor/esm/vs/language'))
    .filter((d) => fs.statSync(path.join(ROOT, 'node_modules/monaco-editor/esm/vs/language', d)).isDirectory())
);
const monacoGrammars = new Set([...basicLangs, ...richLangs, 'c', 'plaintext']);

interface LangEntry {
  name: string;
  ext: string;
  expectedMonaco: string;
  categories: string[];
}

const FULL_LANGUAGE_MATRIX: LangEntry[] = [
  { name: 'Python', ext: 'main.py', expectedMonaco: 'python', categories: ['General', 'Shell', 'Game', 'AI/DS'] },
  { name: 'JavaScript', ext: 'main.js', expectedMonaco: 'javascript', categories: ['General', 'Web', 'Mobile', 'Shell', 'Game'] },
  { name: 'TypeScript', ext: 'main.ts', expectedMonaco: 'typescript', categories: ['General', 'Web', 'Mobile', 'Game'] },
  { name: 'Java', ext: 'Main.java', expectedMonaco: 'java', categories: ['General', 'Mobile'] },
  { name: 'C', ext: 'main.c', expectedMonaco: 'c', categories: ['General', 'Game', 'Hardware'] },
  { name: 'C++', ext: 'main.cpp', expectedMonaco: 'cpp', categories: ['General', 'Mobile', 'Game', 'Hardware'] },
  { name: 'C#', ext: 'Program.cs', expectedMonaco: 'csharp', categories: ['General', 'Mobile', 'Game'] },
  { name: 'PHP', ext: 'index.php', expectedMonaco: 'php', categories: ['General', 'Web'] },
  { name: 'Go', ext: 'main.go', expectedMonaco: 'go', categories: ['General'] },
  { name: 'Rust', ext: 'main.rs', expectedMonaco: 'rust', categories: ['General', 'Game', 'Hardware'] },
  { name: 'Ruby', ext: 'main.rb', expectedMonaco: 'ruby', categories: ['General', 'Shell'] },
  { name: 'Swift', ext: 'main.swift', expectedMonaco: 'swift', categories: ['General', 'Mobile'] },
  { name: 'Kotlin', ext: 'Main.kt', expectedMonaco: 'kotlin', categories: ['General', 'Mobile'] },
  { name: 'Dart', ext: 'main.dart', expectedMonaco: 'dart', categories: ['General', 'Mobile'] },
  { name: 'R', ext: 'script.r', expectedMonaco: 'r', categories: ['General', 'AI/DS'] },
  { name: 'MATLAB', ext: 'script.mat', expectedMonaco: 'plaintext', categories: ['General', 'AI/DS'] },
  { name: 'Perl', ext: 'script.pl', expectedMonaco: 'perl', categories: ['General', 'Shell'] },
  { name: 'Scala', ext: 'Main.scala', expectedMonaco: 'scala', categories: ['General', 'AI/DS'] },
  { name: 'Lua', ext: 'main.lua', expectedMonaco: 'lua', categories: ['General', 'Mobile', 'Shell', 'Game'] },
  { name: 'Objective-C', ext: 'main.m', expectedMonaco: 'objective-c', categories: ['General', 'Mobile'] },
  { name: 'Visual Basic', ext: 'Program.vb', expectedMonaco: 'vb', categories: ['General'] },
  { name: 'Julia', ext: 'main.jl', expectedMonaco: 'julia', categories: ['General', 'AI/DS'] },
  { name: 'Elixir', ext: 'main.ex', expectedMonaco: 'elixir', categories: ['General', 'Functional'] },
  { name: 'Erlang', ext: 'main.erl', expectedMonaco: 'plaintext', categories: ['General', 'Functional'] },
  { name: 'Haskell', ext: 'Main.hs', expectedMonaco: 'plaintext', categories: ['General', 'Functional'] },
  { name: 'Clojure', ext: 'core.clj', expectedMonaco: 'clojure', categories: ['General', 'Functional'] },
  { name: 'F#', ext: 'Program.fs', expectedMonaco: 'fsharp', categories: ['General', 'Functional'] },
  { name: 'OCaml', ext: 'main.ml', expectedMonaco: 'plaintext', categories: ['General', 'Functional'] },
  { name: 'Groovy', ext: 'main.groovy', expectedMonaco: 'plaintext', categories: ['General'] },
  { name: 'Fortran', ext: 'main.f90', expectedMonaco: 'plaintext', categories: ['General'] },
  { name: 'COBOL', ext: 'main.cob', expectedMonaco: 'plaintext', categories: ['General'] },
  { name: 'Assembly', ext: 'main.asm', expectedMonaco: 'mips', categories: ['General', 'Hardware'] },
  { name: 'Delphi', ext: 'main.dpr', expectedMonaco: 'pascal', categories: ['General'] },
  { name: 'Pascal', ext: 'main.pas', expectedMonaco: 'pascal', categories: ['General'] },
  { name: 'Prolog', ext: 'main.pro', expectedMonaco: 'plaintext', categories: ['General', 'AI/DS'] },
  { name: 'Ada', ext: 'main.adb', expectedMonaco: 'plaintext', categories: ['General'] },
  { name: 'Nim', ext: 'main.nim', expectedMonaco: 'plaintext', categories: ['General'] },
  { name: 'Crystal', ext: 'main.cr', expectedMonaco: 'plaintext', categories: ['General'] },
  { name: 'Zig', ext: 'main.zig', expectedMonaco: 'plaintext', categories: ['General'] },
  { name: 'V', ext: 'main.v', expectedMonaco: 'plaintext', categories: ['General'] },
  { name: 'HTML', ext: 'index.html', expectedMonaco: 'html', categories: ['Web', 'Markup'] },
  { name: 'CSS', ext: 'styles.css', expectedMonaco: 'css', categories: ['Web', 'Markup'] },
  { name: 'WebAssembly', ext: 'mod.wat', expectedMonaco: 'plaintext', categories: ['Web'] },
  { name: 'XML', ext: 'data.xml', expectedMonaco: 'xml', categories: ['Web', 'Markup'] },
  { name: 'JSON', ext: 'data.json', expectedMonaco: 'json', categories: ['Web', 'Markup'] },
  { name: 'GraphQL', ext: 'schema.graphql', expectedMonaco: 'graphql', categories: ['Web', 'Database'] },
  { name: 'SQL', ext: 'query.sql', expectedMonaco: 'sql', categories: ['Web', 'Database', 'AI/DS'] },
  { name: 'PL/SQL', ext: 'proc.sql', expectedMonaco: 'sql', categories: ['Database'] },
  { name: 'T-SQL', ext: 'proc.sql', expectedMonaco: 'sql', categories: ['Database'] },
  { name: 'PL/pgSQL', ext: 'func.pgsql', expectedMonaco: 'pgsql', categories: ['Database'] },
  { name: 'SQLite SQL', ext: 'db.sql', expectedMonaco: 'sql', categories: ['Database'] },
  { name: 'Cypher', ext: 'graph.cypher', expectedMonaco: 'cypher', categories: ['Database'] },
  { name: 'SPARQL', ext: 'query.sparql', expectedMonaco: 'sparql', categories: ['Database'] },
  { name: 'XQuery', ext: 'query.xq', expectedMonaco: 'plaintext', categories: ['Database'] },
  { name: 'Datalog', ext: 'rules.dl', expectedMonaco: 'plaintext', categories: ['Database'] },
  { name: 'Bash', ext: 'run.sh', expectedMonaco: 'shell', categories: ['Shell'] },
  { name: 'PowerShell', ext: 'run.ps1', expectedMonaco: 'powershell', categories: ['Shell'] },
  { name: 'Zsh', ext: 'run.zsh', expectedMonaco: 'shell', categories: ['Shell'] },
  { name: 'Fish', ext: 'run.fish', expectedMonaco: 'shell', categories: ['Shell'] },
  { name: 'Batch', ext: 'run.bat', expectedMonaco: 'bat', categories: ['Shell'] },
  { name: 'AWK', ext: 'script.awk', expectedMonaco: 'plaintext', categories: ['Shell'] },
  { name: 'Sed', ext: 'script.sed', expectedMonaco: 'plaintext', categories: ['Shell'] },
  { name: 'GDScript', ext: 'player.gd', expectedMonaco: 'plaintext', categories: ['Game'] },
  { name: 'GML', ext: 'step.gml', expectedMonaco: 'plaintext', categories: ['Game'] },
  { name: 'Mojo', ext: 'main.mojo', expectedMonaco: 'plaintext', categories: ['AI/DS'] },
  { name: 'Wolfram Language', ext: 'main.wl', expectedMonaco: 'plaintext', categories: ['AI/DS'] },
  { name: 'Lisp', ext: 'main.lisp', expectedMonaco: 'plaintext', categories: ['AI/DS', 'Functional'] },
  { name: 'Verilog', ext: 'top.verilog', expectedMonaco: 'systemverilog', categories: ['Hardware'] },
  { name: 'SystemVerilog', ext: 'top.sv', expectedMonaco: 'systemverilog', categories: ['Hardware'] },
  { name: 'VHDL', ext: 'top.vhd', expectedMonaco: 'plaintext', categories: ['Hardware'] },
  { name: 'Embedded C', ext: 'fw.c', expectedMonaco: 'c', categories: ['Hardware'] },
  { name: 'Arduino', ext: 'sketch.ino', expectedMonaco: 'cpp', categories: ['Hardware'] },
  { name: 'MicroPython', ext: 'boot.py', expectedMonaco: 'python', categories: ['Hardware'] },
  { name: 'SCSS', ext: 'app.scss', expectedMonaco: 'scss', categories: ['Markup'] },
  { name: 'Sass', ext: 'app.sass', expectedMonaco: 'scss', categories: ['Markup'] },
  { name: 'Less', ext: 'app.less', expectedMonaco: 'less', categories: ['Markup'] },
  { name: 'Markdown', ext: 'README.md', expectedMonaco: 'markdown', categories: ['Markup'] },
  { name: 'YAML', ext: 'config.yaml', expectedMonaco: 'yaml', categories: ['Markup'] },
  { name: 'TOML', ext: 'pyproject.toml', expectedMonaco: 'ini', categories: ['Markup'] },
  { name: 'INI', ext: 'app.ini', expectedMonaco: 'ini', categories: ['Markup'] },
  { name: 'SVG', ext: 'icon.svg', expectedMonaco: 'xml', categories: ['Markup'] },
  { name: 'Scheme', ext: 'main.scm', expectedMonaco: 'scheme', categories: ['Functional'] },
  { name: 'Elm', ext: 'Main.elm', expectedMonaco: 'plaintext', categories: ['Functional'] },
  { name: 'PureScript', ext: 'Main.purs', expectedMonaco: 'plaintext', categories: ['Functional'] },
  { name: 'Racket', ext: 'main.rkt', expectedMonaco: 'plaintext', categories: ['Functional'] },
  { name: 'ReasonML', ext: 'main.re', expectedMonaco: 'plaintext', categories: ['Functional'] },
];

describe('Language Matrix Detection & Monaco Grammar Coverage (86 unique / 126 entries)', () => {
  it('has 86 unique languages covering all 126 category entries', () => {
    const names = new Set(FULL_LANGUAGE_MATRIX.map((l) => l.name));
    expect(names.size).toBe(86);
    const totalEntries = FULL_LANGUAGE_MATRIX.reduce((sum, l) => sum + l.categories.length, 0);
    expect(totalEntries).toBeGreaterThanOrEqual(126);
  });

  it('maps every language extension to a verified installed Monaco grammar', () => {
    for (const entry of FULL_LANGUAGE_MATRIX) {
      const detected = detectMonacoLanguage(entry.ext);
      expect(detected, `${entry.name} (${entry.ext})`).toBe(entry.expectedMonaco);
      expect(monacoGrammars.has(detected), `Monaco missing grammar "${detected}" for ${entry.name}`).toBe(true);
    }
  });

  it('verifies all IDE dropdown LANGUAGES map to valid Monaco grammars and runtime tiers', () => {
    expect(LANGUAGES.length).toBe(21);
    for (const lang of LANGUAGES) {
      expect(monacoGrammars.has(lang.monacoLanguage), `Dropdown ${lang.id} -> ${lang.monacoLanguage}`).toBe(true);
      expect(['browser', 'wasm', 'cloud']).toContain(lang.tier);
      const firstExt = lang.extensions[0];
      expect(detectLanguageId(`sample${firstExt}`)).toBeTruthy();
    }
  });
});

describe('Real Code Execution Verification (Browser / WASM Runtimes)', () => {
  it('executes full JavaScript test program (vars, math, func, loop, cond, error handling)', () => {
    const out: string[] = [];
    const code = `
      const lang = "JavaScript";
      const x = 14, y = 6;
      function factorial(n) {
        let res = 1;
        for (let i = 2; i <= n; i++) res *= i;
        return res;
      }
      console.log("ID:" + lang);
      console.log("SUM:" + (x + y));
      console.log("COND:" + (x > y ? "ok" : "fail"));
      console.log("FACT5:" + factorial(5));
      try { JSON.parse("{invalid}"); } catch (e) { console.log("ERR:" + e.name); }
    `;
    vm.runInNewContext(code, { console: { log: (m: unknown) => out.push(String(m)) } }, { timeout: 2000 });
    expect(out).toEqual(['ID:JavaScript', 'SUM:20', 'COND:ok', 'FACT5:120', 'ERR:SyntaxError']);
  });

  it('transpiles and executes full TypeScript test program via Sucrase', () => {
    const tsCode = `
      interface Report { lang: string; total: number; parity: string; }
      function compute(vals: number[]): Report {
        let total: number = 0;
        for (const v of vals) total += v;
        return { lang: "TypeScript", total, parity: total % 2 === 0 ? "even" : "odd" };
      }
      const r: Report = compute([3, 7, 10, 4]);
      console.log(r.lang + "|" + r.total + "|" + r.parity);
      try { throw new RangeError("oor"); } catch (err: unknown) { console.log("ERR:" + (err as Error).name); }
    `;
    const js = transpileIfNeeded('src/test.ts', tsCode);
    const out: string[] = [];
    vm.runInNewContext(js, { console: { log: (m: unknown) => out.push(String(m)) } }, { timeout: 2000 });
    expect(out).toEqual(['TypeScript|24|even', 'ERR:RangeError']);
  });

  it('executes real SQLite SQL queries via sql.js WASM (CREATE, INSERT, math, CASE, error)', async () => {
    const initSqlJs = require(path.join(ROOT, 'node_modules/sql.js'));
    const SQL = await initSqlJs({
      locateFile: () => path.join(ROOT, 'node_modules/sql.js/dist/sql-wasm.wasm'),
    });
    const db = new SQL.Database();
    try {
      const res = db.exec(`
        CREATE TABLE scores (id INTEGER PRIMARY KEY, name TEXT, score INTEGER);
        INSERT INTO scores (name, score) VALUES ('A', 90), ('B', 75), ('C', 95);
        SELECT 'SQLite SQL' AS lang, COUNT(*) AS n, SUM(score) AS total,
               CASE WHEN AVG(score) >= 85 THEN 'pass' ELSE 'fail' END AS status
        FROM scores;
      `);
      expect(res[0].columns).toEqual(['lang', 'n', 'total', 'status']);
      expect(res[0].values).toEqual([['SQLite SQL', 3, 260, 'pass']]);
      expect(() => db.exec('SELECT * FROM missing_tbl;')).toThrow(/no such table/);
    } finally {
      db.close();
    }
  });

  it('formats HTML, CSS, SCSS, Less, JS, TS, JSON, Markdown, and Python cleanly', async () => {
    expect((await formatCode('a.html', '<div><p>hi</p></div>')).engine).toBe('Prettier');
    expect((await formatCode('a.css', 'body{color:red}')).engine).toBe('Prettier');
    expect((await formatCode('a.scss', '$c:red;body{color:$c}')).engine).toBe('Prettier');
    expect((await formatCode('a.less', '@c:red;body{color:@c}')).engine).toBe('Prettier');
    expect((await formatCode('a.ts', 'const x:number=1')).engine).toBe('Prettier');
    expect((await formatCode('a.md', '#   Title\n\npara')).engine).toBe('Prettier');
    expect((await formatCode('a.json', '{"k":1}')).engine).toBe('JSON Formatter');
    expect((await formatCode('a.py', '\tprint(1)   \n\n\n\nprint(2)')).formatted).toBe('    print(1)\n\nprint(2)\n');
  });

  it('lints JSON, JS/TS, Python, HTML, and CSS accurately', () => {
    expect(lintFile({ path: 'bad.json', content: '{bad}', updatedAt: 1 }).length).toBe(1);
    expect(lintFile({ path: 'a.js', content: 'var x = 1; if (x == 1) debugger;', updatedAt: 1 }).length).toBe(3);
    expect(lintFile({ path: 'a.html', content: '<img src="x.png">', updatedAt: 1 })[0]?.message).toContain('alt');
    expect(lintFile({ path: 'a.css', content: 'body { color: cyan;', updatedAt: 1 })[0]?.severity).toBe('error');
    expect(lintFile({ path: 'a.py', content: 'def f():\n\tpass', updatedAt: 1 })[0]?.severity).toBe('warning');
  });

  it('bundles HTML/CSS/SVG/TS/React and sanitizes Markdown', () => {
    const htmlFiles: ProjectFile[] = [
      {
        path: 'index.html',
        content: '<!doctype html><html><head><link rel="stylesheet" href="./s.css"></head><body><img src="./i.svg" alt="x"><script src="./a.ts"></script></body></html>',
        updatedAt: 1,
      },
      { path: 's.css', content: 'body{background:#000}', updatedAt: 1 },
      { path: 'i.svg', content: '<svg xmlns="http://www.w3.org/2000/svg"></svg>', updatedAt: 1 },
      { path: 'a.ts', content: 'const msg: string = "ts-in-html"; console.log(msg);', updatedAt: 1 },
    ];
    const b = buildPreviewBundle(htmlFiles, 'index.html');
    expect(b.mode).toBe('html');
    expect(b.html).toContain('background:#000');
    expect(b.html).toContain('data:image/svg+xml');
    expect(b.html).toContain('ts-in-html');
    expect(b.html).not.toContain(': string');

    const md = renderSafeMarkdown('# Doc\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n<img src=x onerror=alert(1)>');
    expect(md).toContain('<table>');
    expect(md).not.toContain('onerror');
  });
});
