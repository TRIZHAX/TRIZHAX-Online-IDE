export type RuntimeTier = 'browser' | 'wasm' | 'cloud';

export type PreviewMode = 'web' | 'desktop-gui' | 'markdown' | 'sql' | 'plot' | 'none';

export type SidebarView = 'explorer' | 'search' | 'git' | 'cloud' | 'extensions' | 'settings';

export type BottomTab = 'terminal' | 'output' | 'problems' | 'debug';

export type MobileTab = 'editor' | 'files' | 'terminal' | 'preview' | 'extensions';

export type ViewportPreset = 'desktop' | 'tablet' | 'mobile' | 'full';

export type IconThemeId = 'cyber-neon' | 'vivid-flat' | 'minimal';

export type ThemeId =
  | 'cyber-dark'
  | 'neon-cyan'
  | 'midnight-purple'
  | 'emerald-matrix'
  | 'sunset-synth'
  | 'high-contrast';

export type LanguageId =
  | 'html'
  | 'css'
  | 'javascript'
  | 'typescript'
  | 'react'
  | 'nodejs'
  | 'python'
  | 'sql'
  | 'bash'
  | 'markdown'
  | 'json'
  | 'c'
  | 'cpp'
  | 'java'
  | 'csharp'
  | 'php'
  | 'go'
  | 'rust'
  | 'ruby'
  | 'kotlin'
  | 'dart';

export interface LanguageDefinition {
  id: LanguageId;
  label: string;
  shortLabel: string;
  monacoLanguage: string;
  extensions: string[];
  tier: RuntimeTier;
  runtimeName: string;
  supportsDesktopGui?: boolean;
  supportsBrowserGui?: boolean;
  supportsDebugRepl?: boolean;
  entryCandidates: string[];
  badgeColor: string;
  description: string;
}

export interface ProjectFile {
  path: string;
  content: string;
  isBinary?: boolean;
  mimeType?: string;
  updatedAt: number;
}

export interface ProjectRecord {
  id: string;
  name: string;
  description: string;
  language: LanguageId;
  templateId?: string;
  folders: string[];
  createdAt: number;
  updatedAt: number;
  storageBackend: 'opfs' | 'idb';
  openTabs: string[];
  activeTab: string | null;
}

export interface EditorSettings {
  theme: ThemeId;
  iconTheme: IconThemeId;
  fontSize: number;
  tabSize: number;
  wordWrap: 'on' | 'off';
  minimap: boolean;
  lineNumbers: 'on' | 'off' | 'relative';
  fontLigatures: boolean;
  formatOnSave: boolean;
  autoSaveDelayMs: number;
  autoPreview: boolean;
  liveServerAutoReload: boolean;
  cloudRunnerUrl: string;
  cloudRunnerToken: string;
  pyodideIndexUrl: string;
  googleAutoSync: boolean;
  googleSyncDebounceMs: number;
}

export interface ProblemDiagnostic {
  id: string;
  filePath: string;
  line: number;
  column: number;
  endLine?: number;
  endColumn?: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
  source: string;
}

export interface OutputLogEntry {
  id: string;
  timestamp: number;
  stream: 'stdout' | 'stderr' | 'system' | 'info' | 'success' | 'warn';
  text: string;
  source?: string;
}

export interface ConsolePreviewMessage {
  id: string;
  level: 'log' | 'info' | 'warn' | 'error' | 'clear';
  args: string[];
  timestamp: number;
}

export interface SqlQueryResult {
  columns: string[];
  values: (string | number | Uint8Array | null)[][];
  rowsAffected?: number;
  statement: string;
  durationMs: number;
}

export interface RuntimeStatusState {
  state: 'idle' | 'loading' | 'running' | 'error' | 'stopped';
  runtimeName: string;
  message: string;
  progress?: number;
  startedAt?: number;
  exitCode?: number | null;
}

export interface SaveState {
  status: 'saved' | 'saving' | 'unsaved' | 'error';
  lastSavedAt: number | null;
  backend: 'opfs' | 'idb';
  errorMessage?: string;
}

export interface StorageStats {
  usageBytes: number;
  quotaBytes: number;
  opfsSupported: boolean;
  opfsProjectCount: number;
  idbProjectCount: number;
  cacheBytesEstimate: number;
  cacheEntryCount: number;
  localStorageBytes: number;
  persisted: boolean;
}

export interface GitCommit {
  id: string;
  message: string;
  author: string;
  branch: string;
  timestamp: number;
  parentId: string | null;
  snapshot: Record<string, string>;
}

export interface GitFileStatus {
  path: string;
  status: 'added' | 'modified' | 'deleted' | 'untracked';
  staged: boolean;
  oldContent?: string;
  newContent?: string;
}

export interface GitRepoState {
  projectId: string;
  branch: string;
  branches: Record<string, string | null>;
  stagedPaths: string[];
  commits: GitCommit[];
}

export type ExtensionCategory =
  | 'Themes'
  | 'Formatters'
  | 'Linters'
  | 'Tools'
  | 'Languages'
  | 'Snippets'
  | 'Preview';

export interface ExtensionSnippet {
  label: string;
  insertText: string;
  documentation: string;
  languages: string[];
}

export interface ExtensionManifest {
  id: string;
  name: string;
  version: string;
  publisher: string;
  description: string;
  category: ExtensionCategory;
  icon: string;
  color: string;
  builtIn: boolean;
  defaultInstalled?: boolean;
  contributes?: {
    themes?: ThemeId[];
    iconThemes?: IconThemeId[];
    commands?: { id: string; title: string }[];
    snippets?: ExtensionSnippet[];
    formatter?: string[];
    linter?: string[];
    features?: string[];
  };
  apiVersion: '1.0';
}

export interface InstalledExtensionState {
  id: string;
  installed: boolean;
  enabled: boolean;
  installedAt: number;
  customManifest?: ExtensionManifest;
}

export interface CloudHealthInfo {
  reachable: boolean;
  url: string;
  checkedAt: number;
  languages?: string[];
  desktopGui?: boolean;
  maxMemoryMb?: number;
  maxTimeoutSec?: number;
  error?: string;
}

export interface CloudSessionInfo {
  sessionId: string;
  noVncUrl?: string;
  wsUrl?: string;
  language: LanguageId;
  status: 'starting' | 'running' | 'stopped' | 'error';
  message?: string;
}
