import { describe, expect, it } from 'vitest';
import { buildPreviewBundle } from '../src/runtimes/webPreviewRuntime';
import { transpileIfNeeded } from '../src/runtimes/jsWorkerRuntime';
import { executeShellCommand } from '../src/runtimes/bashRuntime';
import { renderSafeMarkdown } from '../src/runtimes/markdownRuntime';
import { detectDesktopGuiFramework } from '../src/utils/detectLanguage';
import { ProjectFile } from '../src/types/ide';

describe('Web Preview Bundler & Security', () => {
  it('inlines relative CSS and JS and adds nonce-authenticated console bridge', () => {
    const files: ProjectFile[] = [
      {
        path: 'index.html',
        content: '<!doctype html><html><head><link rel="stylesheet" href="./styles.css"></head><body><h1>TRIZHAX</h1><script src="./app.js"></script></body></html>',
        updatedAt: 1,
      },
      { path: 'styles.css', content: 'h1 { color: cyan; }', updatedAt: 1 },
      { path: 'app.js', content: 'console.log("booted");', updatedAt: 1 },
    ];
    const bundle = buildPreviewBundle(files, 'index.html');
    expect(bundle.mode).toBe('html');
    expect(bundle.html).toContain('h1 { color: cyan; }');
    expect(bundle.html).toContain('console.log("booted");');
    expect(bundle.html).toContain(bundle.token);
    expect(bundle.errors).toEqual([]);
  });

  it('transpiles React TSX projects cleanly into module registry', () => {
    const files: ProjectFile[] = [
      {
        path: 'src/App.tsx',
        content: 'import React from "react"; export default function App(): React.ReactElement { return <div>Hello TSX</div>; }',
        updatedAt: 1,
      },
    ];
    const bundle = buildPreviewBundle(files, 'src/App.tsx');
    expect(bundle.mode).toBe('react');
    expect(bundle.html).toContain('Hello TSX');
    expect(bundle.errors).toEqual([]);
  });
});

describe('TypeScript Worker Transpiler', () => {
  it('strips TypeScript types via Sucrase', () => {
    const out = transpileIfNeeded('src/math.ts', 'const add = (a: number, b: number): number => a + b; console.log(add(2, 3));');
    expect(out).not.toContain(': number');
    expect(out).toContain('console.log(add(2, 3))');
  });
});

describe('Desktop GUI Auto-Detection', () => {
  it('detects Tkinter, PyQt, Java Swing, and C++ Qt accurately', () => {
    expect(detectDesktopGuiFramework('main.py', 'import tkinter as tk')).toBe('Python Tkinter');
    expect(detectDesktopGuiFramework('app.py', 'from PyQt6.QtWidgets import QApplication')).toBe('Python PyQt / PySide');
    expect(detectDesktopGuiFramework('Main.java', 'import javax.swing.*;')).toBe('Java Swing / AWT');
    expect(detectDesktopGuiFramework('main.cpp', '#include <QApplication>')).toBe('C++ Qt');
    expect(detectDesktopGuiFramework('cli.py', 'print("hi")')).toBeNull();
  });
});

describe('Markdown Sanitizer', () => {
  it('renders GFM and strips XSS scripts', () => {
    const html = renderSafeMarkdown('# Hello\n\n<script>alert(1)</script>\n\n**bold**');
    expect(html).toContain('<h1>Hello</h1>');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).not.toContain('<script');
  });
});

describe('Virtual Workspace Shell', () => {
  it('supports ls, cat, grep, echo redirect, and mkdir against live files', () => {
    const created: Record<string, string> = {};
    const folders: string[] = [];
    const files: ProjectFile[] = [
      { path: 'README.md', content: 'Hello TRIZHAX IDE', updatedAt: 1 },
      { path: 'src/main.py', content: 'print("hello")', updatedAt: 1 },
    ];
    const ctx = {
      cwd: '',
      projectName: 'MyProject',
      files,
      folders: ['src'],
      createFile: (p: string, c: string) => {
        created[p] = c;
      },
      deletePath: () => {},
      createFolder: (d: string) => folders.push(d),
      renamePath: () => {},
      runFile: () => {},
      downloadZip: () => {},
      clearTerminal: () => {},
      gitStatusText: () => 'clean',
    };

    expect(executeShellCommand('ls', ctx).stdout.join(' ')).toContain('README.md');
    expect(executeShellCommand('cat src/main.py', ctx).stdout).toEqual(['print("hello")']);
    expect(executeShellCommand('grep TRIZHAX', ctx).stdout[0]).toContain('README.md:1');
    executeShellCommand('echo test123 > note.txt', ctx);
    expect(created['note.txt']).toBe('test123\n');
    executeShellCommand('mkdir assets', ctx);
    expect(folders).toContain('assets');
  });
});
