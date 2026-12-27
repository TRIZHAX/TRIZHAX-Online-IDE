import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import '@xterm/xterm/css/xterm.css';
import { ThemeId } from '../../types/ide';
import { getThemeDef } from '../../constants/themes';

export interface TerminalHandle {
  writeln: (text: string) => void;
  write: (text: string) => void;
  clear: () => void;
  prompt: () => void;
  focus: () => void;
}

interface TerminalPaneProps {
  theme: ThemeId;
  cwdLabel: string;
  onExecuteCommand: (command: string) => void;
  onInterrupt: () => void;
  onRegisterHandle: (handle: TerminalHandle | null) => void;
}

export const TerminalPane = React.forwardRef<TerminalHandle, TerminalPaneProps>(
  function TerminalPaneInner({ theme, cwdLabel, onExecuteCommand, onInterrupt, onRegisterHandle }, ref) {
    const containerRef = useRef<HTMLDivElement>(null);
    const termRef = useRef<Terminal | null>(null);
    const fitRef = useRef<FitAddon | null>(null);
    const bufferRef = useRef('');
    const historyRef = useRef<string[]>([]);
    const historyIdxRef = useRef(-1);
    const cwdRef = useRef(cwdLabel);
    cwdRef.current = cwdLabel;

    const callbacksRef = useRef({ onExecuteCommand, onInterrupt });
    callbacksRef.current = { onExecuteCommand, onInterrupt };

    const writePrompt = () => {
      const term = termRef.current;
      if (!term) return;
      const loc = cwdRef.current ? `~/${cwdRef.current}` : '~';
      term.write(`\r\n\x1b[1;32mtrizhax@ide\x1b[0m:\x1b[1;36m${loc}\x1b[0m$ `);
    };

    const handleApi: TerminalHandle = {
      writeln: (text: string) => {
        const term = termRef.current;
        if (!term) return;
        const normalized = text.replace(/\r?\n/g, '\r\n');
        term.writeln(normalized);
      },
      write: (text: string) => {
        const term = termRef.current;
        if (!term) return;
        term.write(text.replace(/\r?\n/g, '\r\n'));
      },
      clear: () => {
        termRef.current?.clear();
      },
      prompt: () => writePrompt(),
      focus: () => termRef.current?.focus(),
    };

    useImperativeHandle(ref, () => handleApi);

    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;

      const themeDef = getThemeDef(theme);
      const term = new Terminal({
        cursorBlink: true,
        cursorStyle: 'block',
        fontSize: 12.5,
        fontFamily: '"JetBrains Mono", "Fira Code", Consolas, monospace',
        lineHeight: 1.35,
        scrollback: 2500,
        convertEol: true,
        theme: themeDef.xtermTheme,
      });

      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.loadAddon(new WebLinksAddon());
      term.open(el);
      fitRef.current = fitAddon;
      termRef.current = term;

      try {
        fitAddon.fit();
      } catch {
      }

      term.writeln('\x1b[1;36mTRIZHAX IDE\x1b[0m \x1b[90m— Integrated Workspace Shell (type "help" for commands)\x1b[0m');
      term.write(`\x1b[1;32mtrizhax@ide\x1b[0m:\x1b[1;36m~\x1b[0m$ `);

      term.onData((data) => {
        if (data === '\x03') {
          bufferRef.current = '';
          term.write('^C');
          callbacksRef.current.onInterrupt();
          writePrompt();
          return;
        }
        if (data === '\x0c') {
          term.clear();
          writePrompt();
          return;
        }
        if (data === '\r') {
          const cmd = bufferRef.current;
          bufferRef.current = '';
          term.write('\r\n');
          if (cmd.trim()) {
            historyRef.current = [cmd, ...historyRef.current.slice(0, 60)];
            historyIdxRef.current = -1;
          }
          callbacksRef.current.onExecuteCommand(cmd);
          return;
        }
        if (data === '\x7f' || data === '\b') {
          if (bufferRef.current.length > 0) {
            bufferRef.current = bufferRef.current.slice(0, -1);
            term.write('\b \b');
          }
          return;
        }
        if (data === '\x1b[A') {
          const hist = historyRef.current;
          if (hist.length === 0) return;
          const nextIdx = Math.min(historyIdxRef.current + 1, hist.length - 1);
          historyIdxRef.current = nextIdx;
          while (bufferRef.current.length > 0) {
            bufferRef.current = bufferRef.current.slice(0, -1);
            term.write('\b \b');
          }
          bufferRef.current = hist[nextIdx];
          term.write(bufferRef.current);
          return;
        }
        if (data === '\x1b[B') {
          const hist = historyRef.current;
          if (historyIdxRef.current < 0) return;
          while (bufferRef.current.length > 0) {
            bufferRef.current = bufferRef.current.slice(0, -1);
            term.write('\b \b');
          }
          const nextIdx = historyIdxRef.current - 1;
          historyIdxRef.current = nextIdx;
          if (nextIdx >= 0) {
            bufferRef.current = hist[nextIdx];
            term.write(bufferRef.current);
          }
          return;
        }
        if (data.startsWith('\x1b')) return;

        bufferRef.current += data.replace(/\r?\n/g, '');
        term.write(data.replace(/\r?\n/g, ''));
      });

      const ro = new ResizeObserver(() => {
        try {
          fitAddon.fit();
        } catch {
        }
      });
      ro.observe(el);

      onRegisterHandle(handleApi);

      return () => {
        ro.disconnect();
        onRegisterHandle(null);
        term.dispose();
        termRef.current = null;
        fitRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
      if (termRef.current) {
        termRef.current.options.theme = getThemeDef(theme).xtermTheme;
      }
    }, [theme]);

    return (
      <div
        ref={containerRef}
        className="w-full h-full min-h-0 overflow-hidden"
        style={{ backgroundColor: getThemeDef(theme).xtermTheme.background || '#080c17' }}
      />
    );
  }
);
