import React, { useEffect, useRef } from 'react';
import Editor, { loader, OnMount } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';
import cssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker';
import htmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker';
import tsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';
import { EditorSettings, InstalledExtensionState, ProblemDiagnostic } from '../../types/ide';
import { IDE_THEMES } from '../../constants/themes';
import { detectMonacoLanguage } from '../../utils/detectLanguage';
import { collectActiveSnippets, isExtensionActive } from '../../extensions/extensionManager';
import { expandEmmet } from '../../services/emmetService';

if (typeof self !== 'undefined' && !self.MonacoEnvironment) {
  self.MonacoEnvironment = {
    getWorker(_: unknown, label: string) {
      if (label === 'json') return new jsonWorker();
      if (label === 'css' || label === 'scss' || label === 'less') return new cssWorker();
      if (label === 'html' || label === 'handlebars' || label === 'razor') return new htmlWorker();
      if (label === 'typescript' || label === 'javascript') return new tsWorker();
      return new editorWorker();
    },
  };
}
loader.config({ monaco });

let themesRegistered = false;
function ensureThemesRegistered() {
  if (themesRegistered) return;
  for (const theme of IDE_THEMES) {
    monaco.editor.defineTheme(`trizhax-${theme.id}`, theme.monacoTheme);
  }
  monaco.languages.typescript.typescriptDefaults.setCompilerOptions({
    target: monaco.languages.typescript.ScriptTarget.ESNext,
    allowNonTsExtensions: true,
    moduleResolution: monaco.languages.typescript.ModuleResolutionKind.NodeJs,
    module: monaco.languages.typescript.ModuleKind.ESNext,
    jsx: monaco.languages.typescript.JsxEmit.React,
    allowJs: true,
    noEmit: true,
    skipLibCheck: true,
  });
  monaco.languages.typescript.typescriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: true, // Keep fast syntax errors without false missing-node_modules errors
    noSyntaxValidation: false,
  });
  themesRegistered = true;
}

export interface EditorHandle {
  insertAtCursor: (text: string) => void;
  revealLine: (line: number, column?: number) => void;
  openFind: () => void;
  focus: () => void;
}

interface MonacoEditorPaneProps {
  filePath: string;
  content: string;
  settings: EditorSettings;
  diagnostics: ProblemDiagnostic[];
  extensionStates: Map<string, InstalledExtensionState>;
  isMobile?: boolean;
  onChange: (value: string) => void;
  onSaveShortcut: () => void;
  onRunShortcut: () => void;
  onFormatShortcut: () => void;
  onRegisterHandle: (handle: EditorHandle | null) => void;
}

export function MonacoEditorPane({
  filePath,
  content,
  settings,
  diagnostics,
  extensionStates,
  isMobile = false,
  onChange,
  onSaveShortcut,
  onRunShortcut,
  onFormatShortcut,
  onRegisterHandle,
}: MonacoEditorPaneProps): React.ReactElement {
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const completionDisposableRef = useRef<monaco.IDisposable[]>([]);
  const callbacksRef = useRef({ onSaveShortcut, onRunShortcut, onFormatShortcut });
  callbacksRef.current = { onSaveShortcut, onRunShortcut, onFormatShortcut };

  const monacoLanguage = detectMonacoLanguage(filePath);
  const emmetActive = isExtensionActive(extensionStates, 'trizhax.emmet');

  useEffect(() => {
    ensureThemesRegistered();
  }, []);

  useEffect(() => {
    completionDisposableRef.current.forEach((d) => d.dispose());
    completionDisposableRef.current = [];
    const langs = ['javascript', 'typescript', 'python', 'html', 'css', 'sql', 'cpp', 'markdown'];
    for (const lang of langs) {
      const snippets = collectActiveSnippets(extensionStates, lang);
      if (snippets.length === 0) continue;
      const disp = monaco.languages.registerCompletionItemProvider(lang, {
        provideCompletionItems(model, position) {
          const word = model.getWordUntilPosition(position);
          const range = {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: word.startColumn,
            endColumn: word.endColumn,
          };
          return {
            suggestions: snippets.map((s) => ({
              label: s.label,
              kind: monaco.languages.CompletionItemKind.Snippet,
              insertText: s.insertText,
              insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              documentation: s.documentation,
              range,
            })),
          };
        },
      });
      completionDisposableRef.current.push(disp);
    }
    return () => {
      completionDisposableRef.current.forEach((d) => d.dispose());
      completionDisposableRef.current = [];
    };
  }, [extensionStates]);

  useEffect(() => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!model) return;
    const fileDiags = diagnostics.filter((d) => d.filePath === filePath);
    const markers: monaco.editor.IMarkerData[] = fileDiags.map((d) => ({
      severity:
        d.severity === 'error'
          ? monaco.MarkerSeverity.Error
          : d.severity === 'warning'
          ? monaco.MarkerSeverity.Warning
          : monaco.MarkerSeverity.Info,
      message: d.message,
      source: d.source,
      startLineNumber: Math.max(1, d.line),
      startColumn: Math.max(1, d.column),
      endLineNumber: Math.max(1, d.endLine || d.line),
      endColumn: Math.max(2, d.endColumn || d.column + 20),
    }));
    monaco.editor.setModelMarkers(model, 'trizhax-linter', markers);
  }, [diagnostics, filePath]);

  const handleMount: OnMount = (editor) => {
    ensureThemesRegistered();
    editorRef.current = editor;
    monaco.editor.setTheme(`trizhax-${settings.theme}`);

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      callbacksRef.current.onSaveShortcut();
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      callbacksRef.current.onRunShortcut();
    });
    editor.addCommand(monaco.KeyCode.F5, () => {
      callbacksRef.current.onRunShortcut();
    });
    editor.addCommand(monaco.KeyMod.Shift | monaco.KeyMod.Alt | monaco.KeyCode.KeyF, () => {
      callbacksRef.current.onFormatShortcut();
    });

    editor.addCommand(monaco.KeyCode.Tab, () => {
      const model = editor.getModel();
      const pos = editor.getPosition();
      if (!model || !pos) {
        editor.trigger('keyboard', 'tab', null);
        return;
      }
      const lang = model.getLanguageId();
      const isMarkup = lang === 'html' || filePath.endsWith('.jsx') || filePath.endsWith('.tsx');
      if (isMarkup && emmetActive) {
        const linePrefix = model.getLineContent(pos.lineNumber).slice(0, pos.column - 1);
        const match = linePrefix.match(/([a-zA-Z.#!][\w.#>+*{}:\-="' ]*)$/);
        if (match) {
          const expanded = expandEmmet(match[1], lang !== 'html');
          if (expanded) {
            const startCol = pos.column - match[1].length;
            editor.executeEdits('emmet', [
              {
                range: new monaco.Range(pos.lineNumber, startCol, pos.lineNumber, pos.column),
                text: expanded,
              },
            ]);
            return;
          }
        }
      }
      editor.trigger('keyboard', 'tab', null);
    });

    onRegisterHandle({
      insertAtCursor: (text: string) => {
        const sel = editor.getSelection();
        if (!sel) return;
        editor.executeEdits('trizhax-insert', [{ range: sel, text, forceMoveMarkers: true }]);
        editor.focus();
      },
      revealLine: (line: number, column = 1) => {
        editor.revealLineInCenter(line);
        editor.setPosition({ lineNumber: line, column });
        editor.focus();
      },
      openFind: () => {
        editor.trigger('keyboard', 'actions.find', null);
      },
      focus: () => editor.focus(),
    });
  };

  useEffect(() => {
    return () => onRegisterHandle(null);
  }, [onRegisterHandle]);

  useEffect(() => {
    ensureThemesRegistered();
    monaco.editor.setTheme(`trizhax-${settings.theme}`);
  }, [settings.theme]);

  return (
    <div className="relative w-full h-full min-h-0 min-w-0" style={{ backgroundColor: 'var(--tx-bg-editor)' }}>
      <Editor
        path={`file:///${filePath}`}
        value={content}
        language={monacoLanguage}
        theme={`trizhax-${settings.theme}`}
        onMount={handleMount}
        onChange={(val) => onChange(val ?? '')}
        loading={
          <div className="w-full h-full flex items-center justify-center text-xs text-cyan-300/80 font-mono">
            Loading Monaco Editor…
          </div>
        }
        options={{
          fontSize: settings.fontSize,
          fontFamily: '"JetBrains Mono", "Fira Code", "Cascadia Code", Consolas, monospace',
          fontLigatures: settings.fontLigatures,
          tabSize: settings.tabSize,
          insertSpaces: true,
          wordWrap: settings.wordWrap,
          lineNumbers: settings.lineNumbers,
          minimap: { enabled: settings.minimap && !isMobile },
          folding: true,
          smoothScrolling: true,
          cursorBlinking: 'smooth',
          cursorSmoothCaretAnimation: 'on',
          automaticLayout: true,
          scrollBeyondLastLine: false,
          renderWhitespace: 'selection',
          bracketPairColorization: { enabled: true },
          colorDecorators: isExtensionActive(extensionStates, 'trizhax.color-picker'),
          padding: { top: 10, bottom: 12 },
          suggestOnTriggerCharacters: true,
          quickSuggestions: { other: true, comments: false, strings: false },
          formatOnPaste: false,
          accessibilitySupport: 'auto',
          lineNumbersMinChars: isMobile ? 3 : 4,
          glyphMargin: !isMobile,
        }}
      />
    </div>
  );
}
