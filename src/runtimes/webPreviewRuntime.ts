import { transform } from 'sucrase';
import { ProjectFile } from '../types/ide';
import { extname, normalizePath, resolveRelativeImport } from '../utils/pathUtils';

export interface PreviewBundleResult {
  html: string;
  token: string;
  mode: 'html' | 'react';
  errors: string[];
}

function escapeScriptClose(code: string): string {
  return code.replace(/<\/script/gi, '<\\/script');
}

function createConsoleBridgeScript(token: string): string {
  return `<script>
(function(){
  const TOKEN = ${JSON.stringify(token)};
  function safeStr(v) {
    if (v === undefined) return 'undefined';
    if (v === null) return 'null';
    if (typeof v === 'string') return v;
    if (v instanceof Error) return v.stack || (v.name + ': ' + v.message);
    try { return typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v); } catch { return String(v); }
  }
  function send(level, args) {
    try {
      parent.postMessage({ __trizhaxPreview: true, token: TOKEN, level: level, args: Array.from(args).map(safeStr) }, '*');
    } catch {}
  }
  ['log','info','warn','error','clear'].forEach(function(lvl) {
    var orig = console[lvl];
    console[lvl] = function() {
      send(lvl, arguments);
      if (orig) try { orig.apply(console, arguments); } catch {}
    };
  });
  window.addEventListener('error', function(ev) {
    send('error', [ev.message + (ev.lineno ? ' (line ' + ev.lineno + ')' : '')]);
  });
  window.addEventListener('unhandledrejection', function(ev) {
    send('error', ['Unhandled Promise Rejection: ' + safeStr(ev.reason)]);
  });
})();
</script>`;
}

function resolveVirtualFile(
  fileMap: Map<string, ProjectFile>,
  fromPath: string,
  specifier: string
): ProjectFile | null {
  const base = resolveRelativeImport(fromPath, specifier);
  const candidates = [
    base,
    `${base}.tsx`,
    `${base}.ts`,
    `${base}.jsx`,
    `${base}.js`,
    `${base}.mjs`,
    `${base}.css`,
    `${base}.json`,
    `${base}/index.tsx`,
    `${base}/index.ts`,
    `${base}/index.jsx`,
    `${base}/index.js`,
  ];
  for (const c of candidates) {
    const f = fileMap.get(normalizePath(c));
    if (f) return f;
  }
  return null;
}

export function buildPreviewBundle(
  files: ProjectFile[],
  preferredEntry?: string | null
): PreviewBundleResult {
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const errors: string[] = [];
  const fileMap = new Map<string, ProjectFile>();
  for (const f of files) {
    fileMap.set(normalizePath(f.path), f);
  }

  const reactEntry = [
    preferredEntry,
    'src/main.tsx',
    'src/main.jsx',
    'src/index.tsx',
    'src/index.jsx',
    'src/App.tsx',
    'src/App.jsx',
  ].find((p) => {
    if (!p) return false;
    const norm = normalizePath(p);
    const f = fileMap.get(norm);
    return !!f && (norm.endsWith('.tsx') || norm.endsWith('.jsx'));
  });

  const htmlFile =
    (preferredEntry && preferredEntry.endsWith('.html') && fileMap.get(normalizePath(preferredEntry))) ||
    fileMap.get('index.html') ||
    fileMap.get('src/index.html') ||
    fileMap.get('public/index.html') ||
    files.find((f) => f.path.endsWith('.html'));

  const explicitHtmlEntry = Boolean(
    preferredEntry &&
      (preferredEntry.endsWith('.html') || preferredEntry.endsWith('.htm')) &&
      fileMap.get(normalizePath(preferredEntry))
  );

  const hasReactModules =
    !explicitHtmlEntry &&
    (!!reactEntry || files.some((f) => f.path.endsWith('.tsx') || f.path.endsWith('.jsx')));

  const bridge = createConsoleBridgeScript(token);

  if (hasReactModules) {
    const entryPath = normalizePath(reactEntry || 'src/App.tsx');
    const jsModules: Record<string, string> = {};
    const cssChunks: string[] = [];
    const visited = new Set<string>();

    function collect(filePath: string): void {
      const norm = normalizePath(filePath);
      if (visited.has(norm)) return;
      visited.add(norm);
      const file = fileMap.get(norm);
      if (!file) return;

      const ext = extname(norm);
      if (ext === '.css') {
        cssChunks.push(`/* ${norm} */\n${file.content}`);
        return;
      }
      if (ext === '.json') {
        jsModules[norm] = `export default ${file.content};`;
        return;
      }
      if (!['.js', '.mjs', '.jsx', '.ts', '.tsx'].includes(ext)) return;

      let code = file.content;
      try {
        code = transform(code, {
          transforms:
            ext === '.ts' || ext === '.tsx'
              ? ['typescript', 'jsx']
              : ext === '.jsx'
              ? ['jsx']
              : [],
          jsxRuntime: 'classic',
          filePath: norm,
        }).code;
      } catch (err) {
        errors.push(`Transpile error in ${norm}: ${(err as Error).message}`);
        code = `throw new Error(${JSON.stringify((err as Error).message)});`;
      }

      code = code.replace(
        /^\s*import\s+(?:['"])(\.{1,2}\/[^'"]+\.css)['"];?\s*$/gm,
        (_, spec: string) => {
          const cssFile = resolveVirtualFile(fileMap, norm, spec);
          if (cssFile) collect(cssFile.path);
          return `/* inlined css: ${spec} */`;
        }
      );

      const relImports = Array.from(
        code.matchAll(/(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?['"](\.{1,2}\/[^'"]+)['"]/g)
      );
      for (const match of relImports) {
        const resolved = resolveVirtualFile(fileMap, norm, match[1]);
        if (resolved) collect(resolved.path);
      }

      jsModules[norm] = code;
    }

    collect(entryPath);
    for (const f of files) {
      if (f.path.endsWith('.css') && !visited.has(normalizePath(f.path))) {
        cssChunks.push(`/* ${f.path} */\n${f.content}`);
      }
    }

    const cjsModules: Record<string, string> = {};
    for (const [modPath, modCode] of Object.entries(jsModules)) {
      const ext = extname(modPath);
      try {
        if (ext === '.json') {
          cjsModules[modPath] = `module.exports = ${modCode.replace(/^export default\s*/, '').replace(/;\s*$/, '')};`;
        } else {
          const rawFile = fileMap.get(modPath);
          const transformed = transform(rawFile?.content || modCode, {
            transforms:
              ext === '.ts' || ext === '.tsx'
                ? ['typescript', 'jsx', 'imports']
                : ext === '.jsx'
                ? ['jsx', 'imports']
                : ['imports'],
            jsxRuntime: 'classic',
            filePath: modPath,
          }).code;
          cjsModules[modPath] = transformed;
        }
      } catch (err) {
        errors.push(`Module error in ${modPath}: ${(err as Error).message}`);
        cjsModules[modPath] = `throw new Error(${JSON.stringify((err as Error).message)});`;
      }
    }

    const runnerScript = `
<script type="module">
  import React from 'https://esm.sh/react@19.1.0';
  import * as ReactDOMClient from 'https://esm.sh/react-dom@19.1.0/client';

  const MODULES = ${escapeScriptClose(JSON.stringify(cjsModules))};
  const CACHE = Object.create(null);

  function resolveKey(from, spec) {
    if (spec === 'react') return '__react__';
    if (spec === 'react-dom/client' || spec === 'react-dom') return '__react_dom_client__';
    if (!spec.startsWith('.')) return null;
    const baseParts = from.includes('/') ? from.slice(0, from.lastIndexOf('/')).split('/') : [];
    for (const part of spec.split('/')) {
      if (!part || part === '.') continue;
      if (part === '..') baseParts.pop();
      else baseParts.push(part);
    }
    const base = baseParts.join('/');
    const tries = [base, base + '.tsx', base + '.ts', base + '.jsx', base + '.js', base + '/index.tsx', base + '/index.ts', base + '/index.jsx', base + '/index.js'];
    for (const t of tries) {
      if (Object.prototype.hasOwnProperty.call(MODULES, t)) return t;
    }
    return null;
  }

  function req(from, spec) {
    if (spec.endsWith('.css')) return {};
    const key = resolveKey(from, spec);
    if (key === '__react__') return { ...React, default: React, __esModule: true };
    if (key === '__react_dom_client__') return { ...ReactDOMClient, default: ReactDOMClient, __esModule: true };
    if (!key) throw new Error('Cannot resolve module "' + spec + '" from "' + from + '". (External bare npm imports other than react/react-dom require bundling or CDN URL.)');
    if (CACHE[key]) return CACHE[key].exports;
    const mod = { exports: {} };
    CACHE[key] = mod;
    const fn = new Function('require', 'module', 'exports', 'React', MODULES[key]);
    fn((s) => req(key, s), mod, mod.exports, React);
    return mod.exports;
  }

  try {
    const entry = ${JSON.stringify(entryPath)};
    const mod = req('', './' + entry);
    const rootEl = document.getElementById('root') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'root' }));
    const entryLower = entry.toLowerCase();
    const isBootstrap = entryLower.endsWith('/main.tsx') || entryLower.endsWith('/main.jsx') || entryLower.endsWith('/index.tsx') || entryLower.endsWith('/index.jsx') || entryLower === 'main.tsx' || entryLower === 'main.jsx' || entryLower === 'index.tsx' || entryLower === 'index.jsx';
    if (!isBootstrap && (typeof mod.default === 'function' || typeof mod.App === 'function')) {
      const Comp = mod.default || mod.App;
      ReactDOMClient.createRoot(rootEl).render(React.createElement(Comp));
    }
  } catch (err) {
    console.error(err);
    const rootEl = document.getElementById('root') || document.body;
    rootEl.innerHTML = '<pre style="padding:16px;color:#fda4af;background:#1f0a14;border:1px solid #f43f5e66;border-radius:10px;font-family:monospace;white-space:pre-wrap;">' + String(err.stack || err) + '</pre>';
  }
</script>`;

    const doc = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>TRIZHAX React Preview</title>
    ${bridge}
    <style>${cssChunks.join('\n\n')}</style>
  </head>
  <body>
    <div id="root"><div style="font-family:system-ui;color:#94a3b8;padding:24px;text-align:center;">Loading React runtime…</div></div>
    ${runnerScript}
  </body>
</html>`;

    return { html: doc, token, mode: 'react', errors };
  }

  let html = htmlFile?.content || '';
  if (!html) {
    const cssFiles = files.filter((f) => f.path.endsWith('.css')).map((f) => f.content).join('\n');
    const jsFiles = files
      .filter((f) => f.path.endsWith('.js') || f.path.endsWith('.mjs'))
      .map((f) => f.content)
      .join('\n');
    html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>TRIZHAX Preview</title>
  <style>${cssFiles}</style>
</head>
<body>
  <div id="app"></div>
  <script>${escapeScriptClose(jsFiles)}</script>
</body>
</html>`;
  } else {
    const baseHtmlPath = normalizePath(htmlFile!.path);

    html = html.replace(
      /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*\/?>/gi,
      (full, href: string) => {
        if (/^https?:\/\//i.test(href) || href.startsWith('data:')) return full;
        const resolved = resolveVirtualFile(fileMap, baseHtmlPath, href);
        if (!resolved) return full;
        return `<style data-source="${resolved.path}">\n${resolved.content}\n</style>`;
      }
    );

    html = html.replace(
      /<script\b([^>]*)src=["']([^"']+)["']([^>]*)>\s*<\/script>/gi,
      (full, before: string, src: string, after: string) => {
        if (/^https?:\/\//i.test(src) || src.startsWith('data:')) return full;
        const resolved = resolveVirtualFile(fileMap, baseHtmlPath, src);
        if (!resolved) return full;
        let code = resolved.content;
        const ext = extname(resolved.path);
        if (ext === '.ts' || ext === '.mts') {
          try {
            code = transform(code, { transforms: ['typescript'], filePath: resolved.path }).code;
          } catch (err) {
            errors.push(`TS error in ${resolved.path}: ${(err as Error).message}`);
          }
        }
        return `<script ${before} ${after} data-source="${resolved.path}">\n${escapeScriptClose(code)}\n</script>`;
      }
    );

    html = html.replace(/<img\b([^>]*)src=["']([^"']+)["']([^>]*)>/gi, (full, pre: string, src: string, post: string) => {
      if (/^https?:\/\//i.test(src) || src.startsWith('data:')) return full;
      const resolved = resolveVirtualFile(fileMap, baseHtmlPath, src);
      if (!resolved) return full;
      if (resolved.content.startsWith('data:')) {
        return `<img ${pre} src="${resolved.content}" ${post}>`;
      }
      if (resolved.path.endsWith('.svg')) {
        return `<img ${pre} src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(resolved.content)}" ${post}>`;
      }
      return full;
    });
  }

  if (/<head[^>]*>/i.test(html)) {
    html = html.replace(/<head[^>]*>/i, (m) => `${m}\n${bridge}`);
  } else {
    html = `${bridge}\n${html}`;
  }

  return { html, token, mode: 'html', errors };
}
