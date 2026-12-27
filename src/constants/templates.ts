import { LanguageId } from '../types/ide';

export interface ProjectTemplate {
  id: string;
  name: string;
  description: string;
  language: LanguageId;
  badge: string;
  tier: 'browser' | 'wasm' | 'cloud';
  openTabs: string[];
  activeTab: string;
  folders?: string[];
  files: Record<string, string>;
}

export const DEFAULT_TEMPLATE_ID = 'trizhax-starter';

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'trizhax-starter',
    name: 'MyProject (Web + Python)',
    description: 'Interactive futuristic web preview (instant offline) plus a real Pyodide Python script & Tkinter Cloud GUI starter.',
    language: 'html',
    badge: 'Featured',
    tier: 'browser',
    folders: ['src', 'data'],
    openTabs: ['src/app.js', 'index.html', 'src/main.py', 'README.md'],
    activeTab: 'index.html',
    files: {
      'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>TRIZHAX App</title>
    <link rel="stylesheet" href="./src/styles.css" />
  </head>
  <body>
    <main class="shell">
      <div class="badge">⚡ No Sign-In · Live Sandbox</div>
      <div class="logo-ring">
        <span class="glyph">&lt;/&gt;</span>
      </div>
      <h1>Hello from <span class="accent">TRIZHAX IDE!</span></h1>
      <p class="subtitle">
        Edit HTML, CSS, JS, React, SQL, or Python and see real execution instantly.
      </p>

      <div class="metrics">
        <div class="card">
          <span class="label">Clicks</span>
          <strong id="counter">0</strong>
        </div>
        <div class="card">
          <span class="label">Theme Accent</span>
          <strong id="hueLabel">Cyan</strong>
        </div>
        <div class="card">
          <span class="label">Runtime</span>
          <strong>Sandboxed</strong>
        </div>
      </div>

      <div class="actions">
        <button id="incBtn" class="btn primary">Boost Energy (+1)</button>
        <button id="colorBtn" class="btn ghost">Cycle Neon Accent</button>
      </div>

      <p class="hint" id="statusText">Console logs stream straight to Terminal &amp; Preview bar.</p>
    </main>

    <script src="./src/app.js"></script>
  </body>
</html>
`,
      'src/styles.css': `:root {
  --accent: #00e5ff;
  --accent-2: #8b5cf6;
  --bg: #070c1a;
  --panel: rgba(15, 23, 42, 0.78);
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 20px;
  font-family: "Inter", system-ui, -apple-system, sans-serif;
  color: #e6eefc;
  background:
    radial-gradient(circle at 18% 20%, rgba(0, 229, 255, 0.18), transparent 45%),
    radial-gradient(circle at 82% 78%, rgba(139, 92, 246, 0.22), transparent 48%),
    var(--bg);
}

.shell {
  width: min(560px, 100%);
  padding: 32px 26px;
  border-radius: 22px;
  background: var(--panel);
  border: 1px solid color-mix(in srgb, var(--accent) 32%, transparent);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.5), 0 0 36px color-mix(in srgb, var(--accent) 18%, transparent);
  text-align: center;
  backdrop-filter: blur(12px);
}

.badge {
  display: inline-block;
  margin-bottom: 18px;
  padding: 6px 14px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.03em;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
}

.logo-ring {
  width: 78px;
  height: 78px;
  margin: 0 auto 18px;
  border-radius: 22px;
  display: grid;
  place-items: center;
  background: linear-gradient(135deg, rgba(0, 229, 255, 0.16), rgba(139, 92, 246, 0.26));
  border: 2px solid var(--accent);
  box-shadow: 0 0 28px color-mix(in srgb, var(--accent) 35%, transparent);
}

.glyph {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 26px;
  font-weight: 800;
  color: var(--accent);
}

h1 {
  font-size: clamp(24px, 5vw, 34px);
  line-height: 1.2;
  margin-bottom: 10px;
}

.accent {
  background: linear-gradient(90deg, var(--accent), var(--accent-2));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.subtitle {
  color: #9bb0d4;
  font-size: 14px;
  line-height: 1.55;
  margin-bottom: 22px;
}

.metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 22px;
}

.card {
  padding: 12px 8px;
  border-radius: 14px;
  background: rgba(9, 14, 28, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.16);
  min-width: 0;
  overflow: hidden;
}

.label {
  display: block;
  font-size: 10px;
  color: #7e92b8;
  margin-bottom: 4px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.card strong {
  display: block;
  font-size: clamp(12px, 2.8vw, 16px);
  color: #f8fafc;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 340px) {
  .metrics {
    grid-template-columns: 1fr;
  }
}

.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-bottom: 18px;
}

.btn {
  border: none;
  cursor: pointer;
  padding: 11px 18px;
  border-radius: 12px;
  font-weight: 600;
  font-size: 13px;
  transition: transform 120ms ease, box-shadow 120ms ease, filter 120ms ease;
}

.btn:active {
  transform: scale(0.97);
}

.primary {
  background: linear-gradient(135deg, #22c55e, #06b6d4);
  color: #041016;
  box-shadow: 0 8px 20px rgba(34, 197, 94, 0.25);
}

.ghost {
  background: rgba(139, 92, 246, 0.18);
  color: #e9d5ff;
  border: 1px solid rgba(168, 85, 247, 0.45);
}

.btn:hover {
  filter: brightness(1.08);
  transform: translateY(-1px);
}

.hint {
  font-size: 12px;
  color: #748ab2;
}
`,
      'src/app.js': `const accents = [
  { name: 'Cyan', color: '#00e5ff', secondary: '#8b5cf6' },
  { name: 'Emerald', color: '#00ffcc', secondary: '#3b82f6' },
  { name: 'Violet', color: '#c084fc', secondary: '#06b6d4' },
  { name: 'Amber', color: '#fbbf24', secondary: '#f43f5e' },
];

let count = 0;
let accentIndex = 0;

const counterEl = document.getElementById('counter');
const hueLabelEl = document.getElementById('hueLabel');
const statusEl = document.getElementById('statusText');
const incBtn = document.getElementById('incBtn');
const colorBtn = document.getElementById('colorBtn');

console.log('TRIZHAX Live Preview initialized inside opaque-origin sandbox.');

incBtn?.addEventListener('click', () => {
  count += 1;
  if (counterEl) counterEl.textContent = String(count);
  if (statusEl) statusEl.textContent = \`Energy boosted to \${count}!\`;
  console.log(\`[Click] Counter updated -> \${count}\`);
});

colorBtn?.addEventListener('click', () => {
  accentIndex = (accentIndex + 1) % accents.length;
  const theme = accents[accentIndex];
  document.documentElement.style.setProperty('--accent', theme.color);
  document.documentElement.style.setProperty('--accent-2', theme.secondary);
  if (hueLabelEl) hueLabelEl.textContent = theme.name;
  console.log(\`[Theme] Switched neon accent to \${theme.name} (\${theme.color})\`);
});
`,
      'src/main.py': `import datetime
import math
import platform

def create_hello():
    now = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print("=" * 42)
    print("  Hello from TRIZHAX IDE (Real Python!)")
    print("=" * 42)
    print(f"Runtime : Python {platform.python_version()} via Pyodide WASM")
    print(f"Time    : {now}")
    print(f"sqrt(2) : {math.sqrt(2):.8f}")
    print("Squares :", [n * n for n in range(1, 9)])

if __name__ == "__main__":
    create_hello()
`,
      'src/gui_tkinter.py': `import tkinter as tk

# NOTE: Desktop GUI frameworks (Tkinter / PyQt / Swing / Qt) require
# an isolated Linux X11 + noVNC session provided by cloud-runner/.
def create_app():
    root = tk.Tk()
    root.title("TRIZHAX Desktop App")
    root.geometry("420x260")
    root.configure(bg="#0b1020")

    label = tk.Label(
        root,
        text="Hello from TRIZHAX!",
        font=("Arial", 18, "bold"),
        fg="#00ffcc",
        bg="#0b1020",
    )
    label.pack(pady=40)

    btn = tk.Button(
        root,
        text="Click Me",
        bg="#22c55e",
        fg="#041016",
        font=("Arial", 12, "bold"),
        command=lambda: label.config(text="Running via X11 + noVNC!"),
    )
    btn.pack(pady=10)
    root.mainloop()

if __name__ == "__main__":
    create_app()
`,
      'data/demo.sql': `-- Runs in real in-browser SQLite (sql.js WASM)!
CREATE TABLE projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  language TEXT NOT NULL,
  stars INTEGER DEFAULT 0
);

INSERT INTO projects (name, language, stars) VALUES
  ('TRIZHAX Web Starter', 'HTML/CSS/JS', 128),
  ('Pyodide Data Lab', 'Python', 256),
  ('Neon Task Board', 'React TSX', 194),
  ('Desktop GUI Demo', 'Tkinter (Cloud)', 89);

SELECT id, name, language, stars
FROM projects
ORDER BY stars DESC;
`,
      'requirements.txt': `# Python packages usable with Pyodide micropip or Cloud Linux Runner
# Example:
# numpy
# matplotlib
`,
      'README.md': `# TRIZHAX IDE — Starter Project

Welcome! You are running **TRIZHAX IDE** with **zero sign-in required**.

## What works right out of the box
- **HTML / CSS / JS / React / TypeScript**: Instant sandboxed Live Preview & Web Worker execution.
- **Python**: Real **Pyodide WebAssembly** execution inside a dedicated Worker (switch language to **Python** or open \`src/main.py\` and click **Run**).
- **SQL (SQLite)**: Real **sql.js WASM** query execution (open \`data/demo.sql\` and click **Run**).
- **Bash / Shell**: Built-in workspace virtual shell in the **Terminal** tab (\`ls\`, \`cat\`, \`mkdir\`, \`touch\`, \`grep\`, \`git\`, \`python3\`, \`node\`, \`help\`).
- **Auto-Save**: Changes automatically persist to **OPFS / IndexedDB**.
- **ZIP Export / Import**: Download your entire directory structure anytime.

## Desktop GUI (Tkinter / PyQt / Swing / Qt)
Open \`src/gui_tkinter.py\` to see how desktop GUI apps auto-detect X11/noVNC and connect to the isolated Linux container in \`cloud-runner/\`.
`,
    },
  },
  {
    id: 'react-tsx',
    name: 'React + TypeScript App',
    description: 'Modern React 19 component starter transpiled live in-browser with Sucrase + ESM.',
    language: 'react',
    badge: 'Browser Live',
    tier: 'browser',
    folders: ['src'],
    openTabs: ['src/App.tsx', 'src/styles.css'],
    activeTab: 'src/App.tsx',
    files: {
      'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>TRIZHAX React TSX</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="./src/main.tsx"></script>
  </body>
</html>
`,
      'src/main.tsx': `import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<App />);
}
`,
      'src/App.tsx': `import React, { useState } from 'react';

interface Task {
  id: number;
  title: string;
  done: boolean;
}

export default function App() {
  const [tasks, setTasks] = useState<Task[]>([
    { id: 1, title: 'Code in Monaco Editor', done: true },
    { id: 2, title: 'Preview React TSX live', done: true },
    { id: 3, title: 'Export project as ZIP', done: false },
  ]);
  const [text, setText] = useState('');

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setTasks((prev) => [...prev, { id: Date.now(), title: text.trim(), done: false }]);
    setText('');
  };

  const toggle = (id: number) =>
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));

  return (
    <div className="app">
      <header>
        <h1>TRIZHAX <span>React TSX</span></h1>
        <p>{tasks.filter((t) => t.done).length} / {tasks.length} complete</p>
      </header>
      <form onSubmit={addTask}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add a task..."
        />
        <button type="submit">Add</button>
      </form>
      <ul>
        {tasks.map((task) => (
          <li key={task.id} className={task.done ? 'done' : ''} onClick={() => toggle(task.id)}>
            <span>{task.done ? '✓' : '○'}</span> {task.title}
          </li>
        ))}
      </ul>
    </div>
  );
}
`,
      'src/styles.css': `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at top, #172554, #070a12 70%);
  font-family: system-ui, -apple-system, sans-serif;
  color: #e6eefc;
  padding: 16px;
}
.app {
  width: min(440px, 95vw);
  padding: 24px;
  border-radius: 18px;
  background: rgba(15, 23, 42, 0.85);
  border: 1px solid rgba(56, 189, 248, 0.25);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
}
header h1 { margin: 0 0 4px; font-size: 24px; }
header h1 span { color: #00e5ff; }
header p { margin: 0 0 18px; color: #94a3b8; font-size: 13px; }
form { display: flex; gap: 8px; margin-bottom: 16px; }
input {
  flex: 1;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid rgba(96, 165, 250, 0.3);
  background: #0b1120;
  color: #f8fafc;
}
button {
  padding: 10px 16px;
  border: none;
  border-radius: 10px;
  background: linear-gradient(135deg, #06b6d4, #8b5cf6);
  color: #fff;
  font-weight: 600;
  cursor: pointer;
}
ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
li {
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(30, 41, 59, 0.55);
  border: 1px solid rgba(148, 163, 184, 0.14);
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 10px;
}
li.done { opacity: 0.65; text-decoration: line-through; }
li span { color: #00ffcc; font-weight: bold; }
`,
    },
  },
  {
    id: 'typescript-cli',
    name: 'TypeScript Algorithms',
    description: 'Type-safe TypeScript project executing in an isolated Web Worker.',
    language: 'typescript',
    badge: 'Browser Live',
    tier: 'browser',
    folders: ['src'],
    openTabs: ['src/main.ts'],
    activeTab: 'src/main.ts',
    files: {
      'src/main.ts': `interface Metric {
  label: string;
  value: number;
}

function fibonacci(n: number): number[] {
  const seq: number[] = [0, 1];
  for (let i = 2; i < n; i++) {
    seq.push(seq[i - 1] + seq[i - 2]);
  }
  return seq.slice(0, n);
}

const terms = fibonacci(12);
const stats: Metric[] = [
  { label: 'Count', value: terms.length },
  { label: 'Max', value: Math.max(...terms) },
  { label: 'Sum', value: terms.reduce((a, b) => a + b, 0) },
];

console.log('TRIZHAX TypeScript Worker Execution');
console.log('Fibonacci(12):', terms.join(', '));
for (const m of stats) {
  console.log(\`- \${m.label}: \${m.value}\`);
}
`,
    },
  },
  {
    id: 'python-wasm',
    name: 'Python (Pyodide WASM)',
    description: 'Real CPython WebAssembly running locally in the browser with stdlib & micropip support.',
    language: 'python',
    badge: 'WASM Local',
    tier: 'wasm',
    folders: ['src'],
    openTabs: ['src/main.py', 'README.md'],
    activeTab: 'src/main.py',
    files: {
      'src/main.py': `import statistics
import json
import sys

scores = [88, 92, 95, 79, 100, 86, 94]

report = {
    "python": sys.version.split()[0],
    "count": len(scores),
    "mean": round(statistics.mean(scores), 2),
    "median": statistics.median(scores),
    "stdev": round(statistics.pstdev(scores), 2),
}

print("TRIZHAX Python WASM Report")
print(json.dumps(report, indent=2))
print("\\nASCII Sparkline:")
bars = "▁▂▃▄▅▆▇█"
lo, hi = min(scores), max(scores)
print("".join(bars[int((s - lo) / (hi - lo) * (len(bars) - 1))] for s in scores))
`,
      'README.md': `# Python (Pyodide WASM)

Click **Run** to execute \`src/main.py\` with real **Pyodide WebAssembly** inside a Web Worker.
Once downloaded, Pyodide is cached via the Service Worker Cache API so it runs offline.
`,
    },
  },
  {
    id: 'python-desktop-gui',
    name: 'Python Desktop GUI (Tkinter)',
    description: 'Starter Tkinter GUI app targeting the isolated Cloud Linux + noVNC desktop runner.',
    language: 'python',
    badge: 'Cloud GUI',
    tier: 'cloud',
    folders: ['src'],
    openTabs: ['src/main.py', 'requirements.txt'],
    activeTab: 'src/main.py',
    files: {
      'src/main.py': `import tkinter as tk

def create_hello():
    root = tk.Tk()
    root.title("TRIZHAX App")
    root.geometry("420x300")
    root.configure(bg="#090d16")

    label = tk.Label(
        root,
        text="Hello from TRIZHAX!",
        font=("Arial", 16, "bold"),
        fg="#00ffcc",
        bg="#090d16",
    )
    label.pack(pady=48)

    count = {"value": 0}
    def on_click():
        count["value"] += 1
        label.config(text=f"Clicked {count['value']} times!")

    tk.Button(
        root,
        text="Boost Counter",
        command=on_click,
        bg="#2f7cf6",
        fg="#ffffff",
        padx=18,
        pady=8,
        relief="flat",
    ).pack()

    root.mainloop()

if __name__ == "__main__":
    create_hello()
`,
      'requirements.txt': `# Tkinter ships with Python in the cloud-runner container.\n`,
    },
  },
  {
    id: 'sqlite-lab',
    name: 'SQLite Database Lab',
    description: 'Run real SQL queries in-browser using sql.js SQLite WebAssembly with interactive tables.',
    language: 'sql',
    badge: 'WASM Local',
    tier: 'wasm',
    folders: ['data'],
    openTabs: ['data/query.sql'],
    activeTab: 'data/query.sql',
    files: {
      'data/query.sql': `CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  handle TEXT NOT NULL,
  role TEXT NOT NULL,
  commits INTEGER NOT NULL
);

INSERT INTO users (handle, role, commits) VALUES
  ('nova', 'Frontend', 42),
  ('cipher', 'Systems', 68),
  ('lyra', 'ML / Python', 51),
  ('axon', 'DevOps', 29);

SELECT handle, role, commits
FROM users
ORDER BY commits DESC;

SELECT role, ROUND(AVG(commits), 1) AS avg_commits
FROM users
GROUP BY role;
`,
    },
  },
  {
    id: 'cpp-cloud',
    name: 'C++ Console & Qt Starter',
    description: 'Starter C++ project ready for the isolated Cloud Linux Runner (GCC/G++/Qt).',
    language: 'cpp',
    badge: 'Cloud Linux',
    tier: 'cloud',
    folders: ['src'],
    openTabs: ['src/main.cpp'],
    activeTab: 'src/main.cpp',
    files: {
      'src/main.cpp': `#include <iostream>
#include <vector>

int main() {
    std::vector<int> nums = {2, 3, 5, 7, 11, 13};
    std::cout << "Hello from TRIZHAX C++!" << std::endl;
    std::cout << "Primes: ";
    for (int n : nums) {
        std::cout << n << " ";
    }
    std::cout << std::endl;
    return 0;
}
`,
    },
  },
  {
    id: 'java-swing',
    name: 'Java & Swing Starter',
    description: 'Java OpenJDK starter compatible with Cloud Linux Runner + noVNC Swing GUI.',
    language: 'java',
    badge: 'Cloud GUI',
    tier: 'cloud',
    folders: ['src'],
    openTabs: ['src/Main.java'],
    activeTab: 'src/Main.java',
    files: {
      'src/Main.java': `import javax.swing.*;

public class Main {
    public static void main(String[] args) {
        System.out.println("Starting TRIZHAX Java Swing window...");
        JFrame frame = new JFrame("TRIZHAX Java Swing");
        frame.setDefaultCloseOperation(JFrame.EXIT_ON_CLOSE);
        frame.setSize(400, 240);
        JLabel label = new JLabel("Hello from TRIZHAX IDE!", SwingConstants.CENTER);
        frame.add(label);
        frame.setVisible(true);
    }
}
`,
    },
  },
  {
    id: 'blank',
    name: 'Blank Project',
    description: 'Start fresh with an empty workspace and create your own files.',
    language: 'javascript',
    badge: 'Minimal',
    tier: 'browser',
    folders: ['src'],
    openTabs: ['src/index.js'],
    activeTab: 'src/index.js',
    files: {
      'src/index.js': `console.log("Hello from a brand new TRIZHAX project!");\n`,
    },
  },
];
