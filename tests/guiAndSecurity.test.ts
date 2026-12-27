import path from 'node:path';
import { spawn } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { detectDesktopGuiFramework } from '../src/utils/detectLanguage';
import { buildPreviewBundle } from '../src/runtimes/webPreviewRuntime';
import { executeShellCommand, executeShellScript } from '../src/runtimes/bashRuntime';
import { ProjectFile } from '../src/types/ide';

const ROOT = path.resolve(__dirname, '..');

describe('GUI Framework Detection Matrix', () => {
  it('detects all desktop/game/electron GUI frameworks accurately', () => {
    expect(detectDesktopGuiFramework('main.py', 'import tkinter as tk')).toBe('Python Tkinter');
    expect(detectDesktopGuiFramework('game.py', 'import pygame\npygame.init()')).toBe('Python Pygame');
    expect(detectDesktopGuiFramework('ui.py', 'from PyQt6.QtWidgets import QApplication')).toBe('Python PyQt / PySide');
    expect(detectDesktopGuiFramework('ui2.py', 'from PySide6.QtWidgets import QLabel')).toBe('Python PyQt / PySide');
    expect(detectDesktopGuiFramework('wxapp.py', 'import wx')).toBe('Python wxPython');
    expect(detectDesktopGuiFramework('Main.java', 'import javax.swing.JFrame;')).toBe('Java Swing / AWT');
    expect(detectDesktopGuiFramework('FxApp.java', 'import javafx.application.Application;')).toBe('JavaFX');
    expect(detectDesktopGuiFramework('Form1.cs', 'using System.Windows.Forms;')).toBe('C# GUI (WinForms / WPF / Avalonia)');
    expect(detectDesktopGuiFramework('App.cs', 'using Avalonia;')).toBe('C# GUI (WinForms / WPF / Avalonia)');
    expect(detectDesktopGuiFramework('qt.cpp', '#include <QMainWindow>')).toBe('C++ Qt');
    expect(detectDesktopGuiFramework('gtk.c', '#include <gtk/gtk.h>')).toBe('C / C++ GTK');
    expect(detectDesktopGuiFramework('sdl.cpp', '#include <SDL2/SDL.h>')).toBe('C / C++ SDL');
    expect(detectDesktopGuiFramework('electron.js', 'const { app } = require("electron");')).toBe('Electron Desktop App');
    expect(detectDesktopGuiFramework('cli.py', 'print("terminal only")')).toBeNull();
  });
});

describe('Preview Bundler Bug Fixes', () => {
  it('respects explicit HTML entry even when a workspace also contains TSX files', () => {
    const files: ProjectFile[] = [
      { path: 'index.html', content: '<!doctype html><html><body><h1>Plain HTML</h1></body></html>', updatedAt: 1 },
      { path: 'scratch/demo.tsx', content: 'export default function Demo() { return <p>TSX</p>; }', updatedAt: 1 },
    ];
    const htmlBundle = buildPreviewBundle(files, 'index.html');
    expect(htmlBundle.mode).toBe('html');
    expect(htmlBundle.html).toContain('Plain HTML');

    const reactBundle = buildPreviewBundle(files, 'scratch/demo.tsx');
    expect(reactBundle.mode).toBe('react');
    expect(reactBundle.html).toContain('TSX');
  });

  it('auto-mounts named React component entries (not just App.*)', () => {
    const files: ProjectFile[] = [
      {
        path: 'src/Counter.tsx',
        content: 'import React from "react"; export default function Counter() { return <span>42</span>; }',
        updatedAt: 1,
      },
    ];
    const b = buildPreviewBundle(files, 'src/Counter.tsx');
    expect(b.mode).toBe('react');
    expect(b.html).toContain('!isBootstrap');
    expect(b.errors).toEqual([]);
  });
});

describe('Virtual Shell Bug Fixes', () => {
  it('ignores > inside quoted strings and tracks live state across multi-line scripts', () => {
    let files: ProjectFile[] = [{ path: 'README.md', content: 'hi', updatedAt: 1 }];
    let folders: string[] = ['src'];
    const ctx = {
      cwd: '',
      projectName: 'Proj',
      files,
      folders,
      createFile: (p: string, c: string) => {
        files = [...files.filter((f) => f.path !== p), { path: p, content: c, updatedAt: Date.now() }];
      },
      deletePath: (p: string) => {
        files = files.filter((f) => f.path !== p);
      },
      createFolder: (d: string) => {
        folders = [...new Set([...folders, d])];
      },
      renamePath: () => {},
      runFile: () => {},
      downloadZip: () => {},
      clearTerminal: () => {},
      gitStatusText: () => 'clean',
    };

    const quoted = executeShellCommand('echo "a>b"', ctx);
    expect(quoted.stdout).toEqual(['a>b']);
    expect(files.some((f) => f.path.includes('b'))).toBe(false);

    const scriptRes = executeShellScript(
      [
        'mkdir sub',
        'cd sub',
        'echo generated > note.txt',
        'cat note.txt',
        'pwd',
      ].join('\n'),
      ctx
    );
    expect(scriptRes.stderr).toEqual([]);
    expect(scriptRes.stdout).toContain('created directory sub/');
    expect(scriptRes.stdout).toContain('generated');
    expect(scriptRes.stdout).toContain('/Proj/sub');
    expect(scriptRes.nextCwd).toBe('sub');
    expect(files.some((f) => f.path === 'sub/note.txt')).toBe(true);
  });
});

describe('Cloud Runner API Security & Validation', () => {
  it('enforces auth, language allowlist, hardened path traversal checks, payload cap, and rate limiting', async () => {
    const port = 18799;
    const token = 'qa-token';
    const child = spawn(process.execPath, [path.join(ROOT, 'cloud-runner/server.mjs')], {
      env: {
        ...process.env,
        PORT: String(port),
        RUNNER_TOKEN: token,
        RATE_LIMIT_MAX: '7',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('runner boot timeout')), 5000);
      child.stdout.on('data', (d) => {
        if (d.toString().includes('Listening')) {
          clearTimeout(t);
          resolve();
        }
      });
      child.on('error', reject);
    });

    const base = `http://127.0.0.1:${port}`;
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

    try {
      const h = await fetch(`${base}/health`);
      expect(h.status).toBe(200);
      const hj = (await h.json()) as { ok: boolean; desktopGui: boolean; languages: string[] };
      expect(hj.ok).toBe(true);
      expect(hj.desktopGui).toBe(true);
      expect(hj.languages).toContain('python');

      expect((await fetch(`${base}/api/run`, { method: 'POST', body: '{}' })).status).toBe(401);
      expect(
        (await fetch(`${base}/api/run`, { method: 'POST', headers, body: JSON.stringify({ language: 'rust', entryFile: 'main.rs' }) })).status
      ).toBe(400);
      expect(
        (await fetch(`${base}/api/run`, { method: 'POST', headers, body: JSON.stringify({ language: 'python', entryFile: '../evil.py' }) })).status
      ).toBe(400);
      expect(
        (await fetch(`${base}/api/run`, { method: 'POST', headers, body: JSON.stringify({ language: 'python', entryFile: '/etc/passwd' }) })).status
      ).toBe(400);
      expect(
        (await fetch(`${base}/api/run`, { method: 'POST', headers, body: JSON.stringify({ language: 'python', entryFile: 'C:\\Windows\\evil.py' }) })).status
      ).toBe(400);
      expect(
        (await fetch(`${base}/api/run`, { method: 'POST', headers, body: JSON.stringify({ language: 'python', entryFile: '.' }) })).status
      ).toBe(400);
      expect(
        (await fetch(`${base}/api/run`, { method: 'POST', headers, body: JSON.stringify({ language: 'python', entryFile: 'a/..' }) })).status
      ).toBe(400);
      expect(
        (
          await fetch(`${base}/api/run`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ language: 'python', entryFile: 'main.py', files: [{ path: 'big.txt', content: 'x'.repeat(2.2 * 1024 * 1024) }] }),
          })
        ).status
      ).toBe(413);
      expect(
        (await fetch(`${base}/api/run`, { method: 'POST', headers, body: JSON.stringify({ language: 'rust', entryFile: 'main.rs' }) })).status
      ).toBe(429);
      expect((await fetch(`${base}/missing`, { headers })).status).toBe(404);
    } finally {
      child.kill('SIGTERM');
      await new Promise((r) => setTimeout(r, 150));
    }
  }, 15000);
});
