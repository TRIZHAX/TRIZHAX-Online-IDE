import { describe, expect, it } from 'vitest';
import {
  commitStaged,
  computeGitStatus,
  computeLineDiff,
  createBranch,
  createInitialGitRepo,
  stageFile,
  switchBranch,
} from '../src/services/gitService';
import { validateExtensionManifest } from '../src/extensions/extensionApi';
import { expandEmmet } from '../src/services/emmetService';
import { lintFile } from '../src/services/linterService';
import { formatCode } from '../src/services/formatterService';
import { ProjectFile } from '../src/types/ide';

describe('Local Git VCS', () => {
  it('tracks modified/untracked files, commits, branches, and diffs', () => {
    const initialFiles: ProjectFile[] = [
      { path: 'index.html', content: '<h1>v1</h1>', updatedAt: 1 },
    ];
    let repo = createInitialGitRepo('p1', initialFiles);
    expect(computeGitStatus(repo, initialFiles)).toEqual([]);

    const edited: ProjectFile[] = [
      { path: 'index.html', content: '<h1>v2</h1>', updatedAt: 2 },
      { path: 'src/app.js', content: 'console.log(1);', updatedAt: 2 },
    ];
    const st = computeGitStatus(repo, edited);
    expect(st.map((s) => `${s.path}:${s.status}`)).toEqual([
      'index.html:modified',
      'src/app.js:untracked',
    ]);

    repo = stageFile(repo, 'index.html');
    repo = commitStaged(repo, edited, 'Update heading');
    expect(repo.commits.length).toBe(2);

    const diff = computeLineDiff('<h1>v1</h1>', '<h1>v2</h1>');
    expect(diff.some((d) => d.type === 'del' && d.text.includes('v1'))).toBe(true);
    expect(diff.some((d) => d.type === 'add' && d.text.includes('v2'))).toBe(true);

    repo = createBranch(repo, 'feature/ui');
    expect(repo.branch).toBe('feature/ui');
    const switched = switchBranch(repo, 'main');
    expect(switched.repo.branch).toBe('main');
    expect(switched.restoredSnapshot?.['index.html']).toBe('<h1>v2</h1>');
  });
});

describe('Extension API v1.0', () => {
  it('validates good manifests and rejects invalid ones', () => {
    const good = validateExtensionManifest({
      id: 'acme.helper',
      name: 'Acme Helper',
      version: '1.0.0',
      category: 'Snippets',
      contributes: {
        snippets: [{ label: 'hi', insertText: 'hi()', documentation: 'test', languages: ['javascript'] }],
      },
    });
    expect(good.valid).toBe(true);
    expect(good.manifest?.apiVersion).toBe('1.0');

    const bad = validateExtensionManifest({ id: 'x', name: '' });
    expect(bad.valid).toBe(false);
  });
});

describe('Emmet, Linter & Formatter', () => {
  it('expands HTML and JSX Emmet abbreviations', () => {
    expect(expandEmmet('div.card>h2{Title}+p{Body}')).toContain('<div class="card">');
    expect(expandEmmet('div.card>h2{Title}', true)).toContain('className="card"');
    expect(expandEmmet('ul>li*3')).toContain('<li></li>');
    expect(expandEmmet('!')).toContain('<!doctype html>');
  });

  it('produces real diagnostics for JSON, JS, and Python', () => {
    expect(lintFile({ path: 'bad.json', content: '{nope}', updatedAt: 1 })[0]?.severity).toBe('error');
    expect(lintFile({ path: 'a.js', content: 'eval("1")', updatedAt: 1 }).some((d) => d.message.includes('eval'))).toBe(true);
    expect(lintFile({ path: 'b.py', content: 'print((1 + 2)', updatedAt: 1 }).some((d) => d.message.includes('parentheses'))).toBe(true);
    expect(lintFile({ path: 'gui.py', content: 'root.configure(bg="#0b1020")\nprint("ok #123")', updatedAt: 1 })).toEqual([]);
  });

  it('formats JS and JSON with Prettier / JSON formatter', async () => {
    const js = await formatCode('test.js', 'const   x=1;function  f( a,b ){return a+b}');
    expect(js.formatted).toContain('const x = 1;');
    expect(js.engine).toBe('Prettier');

    const json = await formatCode('data.json', '{"a":1,"b":[2,3]}', 2);
    expect(json.formatted).toContain('\n  "a": 1');
  });
});
