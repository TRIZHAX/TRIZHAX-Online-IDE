import { LanguageId } from '../types/ide';
import { extname, basename } from './pathUtils';

const EXT_TO_MONACO: Record<string, string> = {
  '.html': 'html',
  '.htm': 'html',
  '.css': 'css',
  '.scss': 'scss',
  '.sass': 'scss',
  '.less': 'less',
  '.js': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.jsx': 'javascript',
  '.ts': 'typescript',
  '.mts': 'typescript',
  '.tsx': 'typescript',
  '.json': 'json',
  '.md': 'markdown',
  '.markdown': 'markdown',
  '.mdx': 'mdx',
  '.rst': 'restructuredtext',
  '.xml': 'xml',
  '.svg': 'xml',
  '.yaml': 'yaml',
  '.yml': 'yaml',
  '.txt': 'plaintext',
  '.env': 'ini',
  '.toml': 'ini',
  '.ini': 'ini',
  '.dockerfile': 'dockerfile',
  '.graphql': 'graphql',
  '.gql': 'graphql',
  '.proto': 'protobuf',
  '.pug': 'pug',
  '.hbs': 'handlebars',
  '.handlebars': 'handlebars',
  '.liquid': 'liquid',
  '.twig': 'twig',
  '.cshtml': 'razor',
  '.hcl': 'hcl',
  '.tf': 'hcl',
  '.bicep': 'bicep',
  '.wgsl': 'wgsl',
  '.sol': 'solidity',
  '.coffee': 'coffee',
  '.py': 'python',
  '.pyw': 'python',
  '.c': 'c',
  '.h': 'c',
  '.cpp': 'cpp',
  '.cc': 'cpp',
  '.cxx': 'cpp',
  '.hpp': 'cpp',
  '.ino': 'cpp',
  '.java': 'java',
  '.cs': 'csharp',
  '.php': 'php',
  '.go': 'go',
  '.rs': 'rust',
  '.rb': 'ruby',
  '.swift': 'swift',
  '.kt': 'kotlin',
  '.kts': 'kotlin',
  '.dart': 'dart',
  '.r': 'r',
  '.pl': 'perl',
  '.pm': 'perl',
  '.scala': 'scala',
  '.sc': 'scala',
  '.lua': 'lua',
  '.m': 'objective-c',
  '.mm': 'objective-c',
  '.vb': 'vb',
  '.jl': 'julia',
  '.ex': 'elixir',
  '.exs': 'elixir',
  '.clj': 'clojure',
  '.cljs': 'clojure',
  '.edn': 'clojure',
  '.fs': 'fsharp',
  '.fsi': 'fsharp',
  '.fsx': 'fsharp',
  '.pas': 'pascal',
  '.pp': 'pascal',
  '.dpr': 'pascal',
  '.dpk': 'pascal',
  '.scm': 'scheme',
  '.ss': 'scheme',
  '.tcl': 'tcl',
  '.abap': 'abap',
  '.cls': 'apex',
  '.asm': 'mips',
  '.s': 'mips',
  '.qs': 'qsharp',
  '.sql': 'sql',
  '.mysql': 'mysql',
  '.pgsql': 'pgsql',
  '.cypher': 'cypher',
  '.cql': 'cypher',
  '.sparql': 'sparql',
  '.rq': 'sparql',
  '.redis': 'redis',
  '.sh': 'shell',
  '.bash': 'shell',
  '.zsh': 'shell',
  '.fish': 'shell',
  '.ps1': 'powershell',
  '.psm1': 'powershell',
  '.psd1': 'powershell',
  '.bat': 'bat',
  '.cmd': 'bat',
  '.sv': 'systemverilog',
  '.svh': 'systemverilog',
  '.vh': 'systemverilog',
  '.verilog': 'systemverilog',
};

const EXT_TO_LANGUAGE_ID: Record<string, LanguageId> = {
  '.html': 'html',
  '.htm': 'html',
  '.css': 'css',
  '.js': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.jsx': 'react',
  '.tsx': 'react',
  '.ts': 'typescript',
  '.mts': 'typescript',
  '.py': 'python',
  '.pyw': 'python',
  '.sql': 'sql',
  '.sh': 'bash',
  '.bash': 'bash',
  '.md': 'markdown',
  '.json': 'json',
  '.c': 'c',
  '.h': 'c',
  '.cpp': 'cpp',
  '.cc': 'cpp',
  '.hpp': 'cpp',
  '.java': 'java',
  '.cs': 'csharp',
  '.php': 'php',
  '.go': 'go',
  '.rs': 'rust',
  '.rb': 'ruby',
  '.kt': 'kotlin',
  '.dart': 'dart',
};

export function detectMonacoLanguage(filePath: string): string {
  const base = basename(filePath).toLowerCase();
  if (base === 'dockerfile') return 'dockerfile';
  if (base === 'makefile') return 'shell';
  if (base === 'requirements.txt' || base === '.gitignore') return 'plaintext';
  const ext = extname(filePath);
  return EXT_TO_MONACO[ext] || 'plaintext';
}

export function detectLanguageId(filePath: string): LanguageId | null {
  const ext = extname(filePath);
  return EXT_TO_LANGUAGE_ID[ext] || null;
}

export function isBinaryFileName(filePath: string): boolean {
  const ext = extname(filePath);
  return [
    '.png',
    '.jpg',
    '.jpeg',
    '.gif',
    '.webp',
    '.ico',
    '.bmp',
    '.pdf',
    '.woff',
    '.woff2',
    '.ttf',
    '.otf',
    '.mp3',
    '.wav',
    '.mp4',
    '.webm',
    '.zip',
    '.wasm',
    '.sqlite',
    '.db',
  ].includes(ext);
}

export function guessMimeType(filePath: string): string {
  const ext = extname(filePath);
  const map: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.ts': 'text/typescript',
    '.json': 'application/json',
    '.md': 'text/markdown',
    '.py': 'text/x-python',
    '.txt': 'text/plain',
    '.sql': 'application/sql',
  };
  return map[ext] || 'application/octet-stream';
}

export function detectDesktopGuiFramework(filePath: string, content: string): string | null {
  const ext = extname(filePath);
  if (ext === '.py' || ext === '.pyw') {
    if (/(?:^|\n)\s*(?:import\s+tkinter|from\s+tkinter\b|import\s+customtkinter|from\s+customtkinter\b)/m.test(content)) {
      return 'Python Tkinter';
    }
    if (/(?:^|\n)\s*(?:import\s+PyQt[56]|from\s+PyQt[56]\b|import\s+PySide[26]|from\s+PySide[26]\b)/m.test(content)) {
      return 'Python PyQt / PySide';
    }
    if (/(?:^|\n)\s*(?:import\s+pygame\b|from\s+pygame\b)/m.test(content)) {
      return 'Python Pygame';
    }
    if (/(?:^|\n)\s*(?:import\s+wx\b|from\s+wx\b)/m.test(content)) {
      return 'Python wxPython';
    }
  }
  if (ext === '.java') {
    if (/javafx\./.test(content)) {
      return 'JavaFX';
    }
    if (/javax\.swing|java\.awt/.test(content)) {
      return 'Java Swing / AWT';
    }
  }
  if (ext === '.cs') {
    if (/using\s+(?:System\.Windows\.Forms|System\.Windows\b|Avalonia\b|Gtk\b)/.test(content)) {
      return 'C# GUI (WinForms / WPF / Avalonia)';
    }
  }
  if (ext === '.cpp' || ext === '.cc' || ext === '.c' || ext === '.hpp' || ext === '.h') {
    if (/#include\s*<Q(?:Application|Widget|MainWindow|Dialog)/.test(content)) {
      return 'C++ Qt';
    }
    if (/#include\s*<gtk\/gtk\.h>/.test(content)) {
      return 'C / C++ GTK';
    }
    if (/#include\s*<(?:SDL[23]?\/)?SDL\.h>/.test(content)) {
      return 'C / C++ SDL';
    }
  }
  if (['.js', '.mjs', '.cjs', '.ts', '.mts'].includes(ext)) {
    if (/\brequire\s*\(\s*['"]electron['"]\s*\)|\bfrom\s+['"]electron['"]/.test(content)) {
      return 'Electron Desktop App';
    }
  }
  return null;
}
