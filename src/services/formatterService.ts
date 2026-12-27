import { extname } from '../utils/pathUtils';

export async function formatCode(
  filePath: string,
  code: string,
  tabSize = 2
): Promise<{ formatted: string; engine: string }> {
  const ext = extname(filePath);

  if (ext === '.json') {
    const parsed = JSON.parse(code);
    return { formatted: `${JSON.stringify(parsed, null, tabSize)}\n`, engine: 'JSON Formatter' };
  }

  if (ext === '.py' || ext === '.pyw') {
    const cleaned =
      code
        .split('\n')
        .map((line) => line.replace(/\t/g, '    ').replace(/[ \t]+$/, ''))
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trimEnd() + '\n';
    return { formatted: cleaned, engine: 'Python Whitespace Formatter' };
  }

  const prettier = await import('prettier/standalone');

  if (['.js', '.mjs', '.cjs', '.jsx', '.ts', '.mts', '.tsx'].includes(ext)) {
    const [babelPlugin, estreePlugin, tsPlugin] = await Promise.all([
      import('prettier/plugins/babel'),
      import('prettier/plugins/estree'),
      import('prettier/plugins/typescript'),
    ]);
    const isTs = ['.ts', '.mts', '.tsx'].includes(ext);
    const formatted = await prettier.format(code, {
      parser: isTs ? 'typescript' : 'babel',
      plugins: [babelPlugin.default, estreePlugin.default, tsPlugin.default],
      tabWidth: tabSize,
      semi: true,
      singleQuote: true,
      printWidth: 100,
    });
    return { formatted, engine: 'Prettier' };
  }

  if (ext === '.html' || ext === '.htm') {
    const htmlPlugin = await import('prettier/plugins/html');
    const formatted = await prettier.format(code, {
      parser: 'html',
      plugins: [htmlPlugin.default],
      tabWidth: tabSize,
      printWidth: 100,
    });
    return { formatted, engine: 'Prettier' };
  }

  if (ext === '.css' || ext === '.scss' || ext === '.less') {
    const cssPlugin = await import('prettier/plugins/postcss');
    const parser = ext === '.scss' ? 'scss' : ext === '.less' ? 'less' : 'css';
    const formatted = await prettier.format(code, {
      parser,
      plugins: [cssPlugin.default],
      tabWidth: tabSize,
    });
    return { formatted, engine: 'Prettier' };
  }

  if (ext === '.md' || ext === '.markdown') {
    const mdPlugin = await import('prettier/plugins/markdown');
    const formatted = await prettier.format(code, {
      parser: 'markdown',
      plugins: [mdPlugin.default],
      tabWidth: tabSize,
    });
    return { formatted, engine: 'Prettier' };
  }

  const normalized =
    code
      .split('\n')
      .map((line) => line.replace(/[ \t]+$/, ''))
      .join('\n')
      .trimEnd() + '\n';
  return { formatted: normalized, engine: 'Basic Whitespace Cleanup' };
}
