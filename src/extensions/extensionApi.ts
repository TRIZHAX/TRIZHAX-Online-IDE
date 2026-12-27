import { ExtensionCategory, ExtensionManifest, ExtensionSnippet, IconThemeId, ThemeId } from '../types/ide';

export const EXTENSION_API_VERSION = '1.0' as const;

export interface TrizhaxExtensionContext {
  registerCommand: (id: string, handler: () => void | Promise<void>) => void;
  getActiveFile: () => { path: string; content: string } | null;
  insertTextAtCursor: (text: string) => void;
  notify: (message: string, level?: 'info' | 'warn' | 'error' | 'success') => void;
}

const VALID_CATEGORIES: ExtensionCategory[] = [
  'Themes',
  'Formatters',
  'Linters',
  'Tools',
  'Languages',
  'Snippets',
  'Preview',
];

export function validateExtensionManifest(input: unknown): {
  valid: boolean;
  manifest?: ExtensionManifest;
  error?: string;
} {
  if (!input || typeof input !== 'object') {
    return { valid: false, error: 'Manifest must be a JSON object.' };
  }
  const obj = input as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !/^[a-z0-9][a-z0-9._-]{2,64}$/i.test(obj.id)) {
    return { valid: false, error: 'Invalid "id" (3-64 chars, alphanumeric, ".", "_", "-").' };
  }
  if (typeof obj.name !== 'string' || obj.name.trim().length < 2) {
    return { valid: false, error: 'Manifest requires a "name" string.' };
  }
  if (typeof obj.version !== 'string' || !/^\d+\.\d+\.\d+/.test(obj.version)) {
    return { valid: false, error: 'Manifest requires semver "version" (e.g. "1.0.0").' };
  }
  const category = VALID_CATEGORIES.includes(obj.category as ExtensionCategory)
    ? (obj.category as ExtensionCategory)
    : 'Tools';

  const rawContributes = (obj.contributes || {}) as Record<string, unknown>;
  const snippets: ExtensionSnippet[] = Array.isArray(rawContributes.snippets)
    ? rawContributes.snippets
        .filter(
          (s): s is ExtensionSnippet =>
            !!s &&
            typeof s === 'object' &&
            typeof (s as ExtensionSnippet).label === 'string' &&
            typeof (s as ExtensionSnippet).insertText === 'string' &&
            Array.isArray((s as ExtensionSnippet).languages)
        )
        .map((s) => ({
          label: s.label,
          insertText: s.insertText,
          documentation: typeof s.documentation === 'string' ? s.documentation : 'Custom snippet',
          languages: s.languages.map(String),
        }))
    : [];

  const manifest: ExtensionManifest = {
    id: obj.id,
    name: obj.name.trim(),
    version: obj.version,
    publisher: typeof obj.publisher === 'string' && obj.publisher.trim() ? obj.publisher.trim() : 'community',
    description: typeof obj.description === 'string' ? obj.description : 'Custom TRIZHAX extension.',
    category,
    icon: typeof obj.icon === 'string' ? obj.icon : 'Puzzle',
    color: typeof obj.color === 'string' ? obj.color : '#00e5ff',
    builtIn: false,
    apiVersion: EXTENSION_API_VERSION,
    contributes: {
      themes: Array.isArray(rawContributes.themes)
        ? (rawContributes.themes.filter((t) => typeof t === 'string') as ThemeId[])
        : undefined,
      iconThemes: Array.isArray(rawContributes.iconThemes)
        ? (rawContributes.iconThemes.filter((t) => typeof t === 'string') as IconThemeId[])
        : undefined,
      snippets: snippets.length > 0 ? snippets : undefined,
      commands: Array.isArray(rawContributes.commands)
        ? rawContributes.commands
            .filter(
              (c): c is { id: string; title: string } =>
                !!c && typeof c === 'object' && typeof c.id === 'string' && typeof c.title === 'string'
            )
            .slice(0, 20)
        : undefined,
      features: Array.isArray(rawContributes.features)
        ? rawContributes.features.map(String).slice(0, 20)
        : undefined,
    },
  };

  return { valid: true, manifest };
}

export const SAMPLE_CUSTOM_EXTENSION_JSON = JSON.stringify(
  {
    id: 'community.trizhax-extra-snippets',
    name: 'Extra Async Snippets',
    version: '1.0.0',
    publisher: 'community',
    category: 'Snippets',
    icon: 'Code2',
    color: '#00ffcc',
    apiVersion: '1.0',
    description: 'Adds fetch JSON helper, Python dataclass, and React effect snippets.',
    contributes: {
      snippets: [
        {
          label: 'txfetch',
          insertText: 'const res = await fetch("${1:url}");\nif (!res.ok) throw new Error(String(res.status));\nconst data = await res.json();',
          documentation: 'Async fetch with status guard',
          languages: ['javascript', 'typescript'],
        },
        {
          label: 'txdc',
          insertText: 'from dataclasses import dataclass\n\n@dataclass\nclass ${1:Item}:\n    name: str\n    value: int = 0',
          documentation: 'Python dataclass template',
          languages: ['python'],
        },
      ],
    },
  },
  null,
  2
);
