import React, { useEffect, useId, useState } from 'react';
import katex from 'katex';
import mermaid from 'mermaid';
import { Check, Code2, Copy, Download, Eye, Sparkles } from 'lucide-react';

const KEYWORDS = new Set([
  'abstract', 'as', 'async', 'await', 'bool', 'boolean', 'break', 'case', 'catch',
  'char', 'class', 'const', 'continue', 'def', 'default', 'delete', 'do', 'double',
  'elif', 'else', 'enum', 'except', 'export', 'extends', 'false', 'finally', 'float',
  'for', 'from', 'fun', 'function', 'if', 'import', 'in', 'include', 'int', 'interface',
  'let', 'long', 'match', 'new', 'none', 'null', 'nullptr', 'package', 'pass', 'private',
  'protected', 'public', 'raise', 'return', 'self', 'short', 'signed', 'sizeof', 'static',
  'struct', 'switch', 'template', 'this', 'throw', 'throws', 'true', 'try', 'typedef',
  'typeof', 'unsigned', 'using', 'var', 'void', 'while', 'with', 'yield', 'SELECT',
  'FROM', 'WHERE', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'TABLE', 'JOIN', 'ON',
]);

function highlightCodeLine(line: string): React.ReactNode[] {
  const tokenRegex =
    /(\/\/.*$|#.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    let cls = 'text-slate-100';
    if (token.startsWith('//') || token.startsWith('#')) {
      cls = 'text-slate-400 italic';
    } else if (
      token.startsWith('"') ||
      token.startsWith("'") ||
      token.startsWith('`')
    ) {
      cls = 'text-emerald-300';
    } else if (/^\d/.test(token)) {
      cls = 'text-amber-300';
    } else if (KEYWORDS.has(token)) {
      cls = 'text-[#C084FC] font-medium';
    }
    nodes.push(
      <span key={keyIdx++} className={cls}>
        {token}
      </span>
    );
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }
  return nodes.length > 0 ? nodes : [' '];
}

const CodeBlock: React.FC<{ language: string; code: string }> = ({
  language,
  code,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const lines = code.split('\n');

  return (
    <div className="my-3 rounded-xl border border-slate-200 dark:border-[#2B2347] bg-[#0B0914] overflow-hidden">
      <div className="px-3.5 py-1.5 border-b border-[#1E1833] bg-[#120E1F] flex items-center justify-between gap-2 text-[11px]">
        <span className="font-mono uppercase tracking-wider text-slate-400">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopyCode}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded hover:bg-[#1E1833] text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Copy code</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3.5 font-mono text-xs overflow-x-auto leading-relaxed text-slate-100">
        <code>
          {lines.map((ln, idx) => (
            <div key={idx}>{highlightCodeLine(ln)}</div>
          ))}
        </code>
      </pre>
    </div>
  );
};

let mermaidRenderCounter = 0;

const MermaidDiagramBlock: React.FC<{ code: string; streaming?: boolean }> = ({
  code,
  streaming,
}) => {
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [svg, setSvg] = useState<string>('');
  const [renderFailed, setRenderFailed] = useState(false);
  const [showSource, setShowSource] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (streaming || !code.trim()) {
      return;
    }

    const renderDiagram = async () => {
      try {
        const isDark =
          typeof document !== 'undefined' &&
          document.documentElement.classList.contains('dark');
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: isDark ? 'dark' : 'default',
          themeVariables: isDark
            ? {
                primaryColor: '#1E1638',
                primaryBorderColor: '#8B5CF6',
                primaryTextColor: '#F1F5F9',
                lineColor: '#A78BFA',
                secondaryColor: '#141122',
                tertiaryColor: '#0E0C17',
              }
            : {
                primaryColor: '#EEF2FF',
                primaryBorderColor: '#3B82F6',
                primaryTextColor: '#0F172A',
                lineColor: '#3B82F6',
              },
        });
        const uniqueId = `edumate-mmd-${reactId}-${++mermaidRenderCounter}`;
        const result = await mermaid.render(uniqueId, code.trim());
        if (!cancelled) {
          setSvg(result.svg);
          setRenderFailed(false);
        }
      } catch {
        if (!cancelled) {
          setRenderFailed(true);
        }
      }
    };

    void renderDiagram();
    return () => {
      cancelled = true;
    };
  }, [code, streaming, reactId]);

  const handleDownloadSvg = () => {
    if (!svg) return;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `edumate-diagram-${Date.now()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (streaming || renderFailed || !svg) {
    return <CodeBlock language="mermaid" code={code} />;
  }

  return (
    <div className="my-3 rounded-xl border border-blue-500/30 bg-blue-500/[0.04] dark:bg-[#0B0914] overflow-hidden">
      <div className="px-3.5 py-2 border-b border-blue-500/20 bg-blue-500/[0.07] dark:bg-[#120E1F] flex items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-blue-600 dark:text-blue-400">
          Visual Concept Diagram
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowSource((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded hover:bg-blue-500/15 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
          >
            {showSource ? <Eye className="w-3 h-3" /> : <Code2 className="w-3 h-3" />}
            <span>{showSource ? 'Diagram' : 'Source'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded hover:bg-blue-500/15 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>SVG</span>
          </button>
        </div>
      </div>

      {showSource ? (
        <pre className="p-3.5 font-mono text-xs overflow-x-auto leading-relaxed text-slate-800 dark:text-slate-100">
          <code>{code}</code>
        </pre>
      ) : (
        <div
          className="p-4 overflow-x-auto flex justify-center [&_svg]:max-w-full [&_svg]:h-auto"
          // Safe strictly because mermaid.initialize runs with securityLevel: 'strict'
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      )}
    </div>
  );
};

type CalloutColor = 'blue' | 'purple' | 'green' | 'orange';

const CALLOUT_STYLES: Record<
  CalloutColor,
  { container: string; heading: string }
> = {
  blue: {
    container:
      'border-blue-500/35 bg-blue-500/[0.07] dark:bg-blue-500/[0.08]',
    heading: 'text-blue-700 dark:text-blue-300',
  },
  purple: {
    container:
      'border-[#8B5CF6]/35 bg-[#8B5CF6]/[0.07] dark:bg-[#8B5CF6]/[0.09]',
    heading: 'text-[#6D28D9] dark:text-[#C4B5FD]',
  },
  green: {
    container:
      'border-emerald-500/35 bg-emerald-500/[0.07] dark:bg-emerald-500/[0.08]',
    heading: 'text-emerald-700 dark:text-emerald-300',
  },
  orange: {
    container:
      'border-orange-500/35 bg-orange-500/[0.07] dark:bg-orange-500/[0.08]',
    heading: 'text-orange-700 dark:text-orange-300',
  },
};

const KatexSpan: React.FC<{ tex: string; displayMode: boolean }> = ({
  tex,
  displayMode,
}) => {
  let html = '';
  try {
    html = katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      trust: false,
      strict: false,
    });
  } catch {
    return (
      <code className="font-mono text-xs text-[#C4B5FD]">
        {displayMode ? `$$${tex}$$` : `$${tex}$`}
      </code>
    );
  }

  if (displayMode) {
    return (
      <div
        className="my-3 py-2 px-3 rounded-lg bg-slate-100/70 dark:bg-[#120E1F] border border-slate-200/80 dark:border-[#241E3A] overflow-x-auto text-center"
        // Safe strictly because KaTeX renderToString runs with trust:false on isolated math substring
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <span
      className="inline-block align-middle"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|\$[^$\n]+\$)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-800 dark:text-slate-200">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-[#181428] font-mono text-xs text-slate-900 dark:text-[#E9D5FF]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      return <KatexSpan key={idx} tex={part.slice(1, -1)} displayMode={false} />;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?[\s:-]+\|[\s|:-]*$/.test(trimmed) && trimmed.includes('-');
}

function parseTableRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map((cell) => cell.trim());
}

export const MarkdownRenderer: React.FC<{
  content: string;
  streaming?: boolean;
}> = React.memo(({ content, streaming }) => {
  const lines = content.split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // Colored Concept Callout block: :::callout[Title]{color="blue|purple|green|orange"}
    const calloutMatch = trimmed.match(
      /^:::callout(?:\[([^\]]+)\])?(?:\{color="(blue|purple|green|orange)"\})?$/i
    );
    if (calloutMatch) {
      const calloutTitle = calloutMatch[1] || 'Key Concept';
      const colorKey = ((calloutMatch[2] || 'blue').toLowerCase() as CalloutColor);
      const bodyLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== ':::') {
        bodyLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trim() === ':::') {
        i++;
      }
      const style = CALLOUT_STYLES[colorKey] ?? CALLOUT_STYLES.blue;
      elements.push(
        <div
          key={`callout-${i}`}
          className={`my-3 rounded-xl border p-3.5 space-y-1.5 ${style.container}`}
        >
          <div className={`flex items-center gap-1.5 text-xs font-semibold ${style.heading}`}>
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{calloutTitle}</span>
          </div>
          <div className="text-xs text-slate-700 dark:text-slate-200 space-y-1 leading-relaxed">
            {bodyLines
              .filter((ln) => ln.trim().length > 0)
              .map((ln, idx) => (
                <p key={idx}>{renderInlineMarkdown(ln.trim())}</p>
              ))}
          </div>
        </div>
      );
      continue;
    }

    // Fenced code blocks & Mermaid Diagrams
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim().toLowerCase();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i++;
      }
      if (lang === 'mermaid') {
        elements.push(
          <MermaidDiagramBlock
            key={`mermaid-${i}`}
            code={codeLines.join('\n')}
            streaming={streaming}
          />
        );
      } else {
        elements.push(
          <CodeBlock key={`code-${i}`} language={lang} code={codeLines.join('\n')} />
        );
      }
      continue;
    }

    // Multi-line or single-line Display Math $$ ... $$
    if (trimmed.startsWith('$$')) {
      if (trimmed.endsWith('$$') && trimmed.length > 4) {
        elements.push(
          <KatexSpan
            key={`math-${i}`}
            tex={trimmed.slice(2, -2).trim()}
            displayMode={true}
          />
        );
        i++;
        continue;
      }
      const mathLines: string[] = [trimmed.slice(2)];
      i++;
      while (i < lines.length && !lines[i].trim().endsWith('$$')) {
        mathLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) {
        mathLines.push(lines[i].trim().slice(0, -2));
        i++;
      }
      elements.push(
        <KatexSpan
          key={`mathblk-${i}`}
          tex={mathLines.join('\n').trim()}
          displayMode={true}
        />
      );
      continue;
    }

    // Markdown Table block
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = parseTableRow(rawLine);
      i += 2;
      const rows: string[][] = [];
      while (
        i < lines.length &&
        lines[i].trim().includes('|') &&
        lines[i].trim() !== ''
      ) {
        rows.push(parseTableRow(lines[i]));
        i++;
      }
      elements.push(
        <div
          key={`tbl-${i}`}
          className="my-2.5 overflow-x-auto rounded-lg border border-slate-200 dark:border-[#2B2347]"
        >
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-100 dark:bg-[#141122] text-slate-900 dark:text-white">
              <tr>
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="px-3 py-2 font-semibold border-b border-slate-200 dark:border-[#241E3A]"
                  >
                    {renderInlineMarkdown(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-[#241E3A] bg-white dark:bg-[#0E0C17]">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50/80 dark:hover:bg-[#141122]">
                  {headers.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-3 py-2 text-slate-700 dark:text-slate-200 align-top"
                    >
                      {renderInlineMarkdown(row[cIdx] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (!trimmed) {
      elements.push(<div key={`sp-${i}`} className="h-1" />);
      i++;
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      elements.push(
        <hr key={`hr-${i}`} className="my-2 border-slate-200 dark:border-[#241E3A]" />
      );
      i++;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      elements.push(
        <h4
          key={`h-${i}`}
          className={`font-semibold text-slate-900 dark:text-white pt-1.5 ${
            level <= 2 ? 'text-base' : 'text-sm'
          }`}
        >
          {renderInlineMarkdown(headingMatch[2])}
        </h4>
      );
      i++;
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      elements.push(
        <div
          key={`q-${i}`}
          className="my-2 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17] px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 space-y-1"
        >
          {quoteLines.map((ql, qIdx) => (
            <p key={qIdx}>{renderInlineMarkdown(ql)}</p>
          ))}
        </div>
      );
      continue;
    }

    const numberedMatch = trimmed.match(/^(\d+\.)\s+(.+)$/);
    if (numberedMatch) {
      elements.push(
        <div key={`ol-${i}`} className="flex items-start gap-2 pl-1.5">
          <span className="font-mono text-xs font-semibold text-[#7C3AED] dark:text-[#A78BFA] mt-0.5 tabular-nums shrink-0">
            {numberedMatch[1]}
          </span>
          <span className="flex-1">{renderInlineMarkdown(numberedMatch[2])}</span>
        </div>
      );
      i++;
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      elements.push(
        <div key={`ul-${i}`} className="flex items-start gap-2 pl-2">
          <span className="text-[#7C3AED] dark:text-[#A78BFA] mt-0.5 shrink-0">•</span>
          <span className="flex-1">{renderInlineMarkdown(bulletMatch[1])}</span>
        </div>
      );
      i++;
      continue;
    }

    elements.push(<p key={`p-${i}`}>{renderInlineMarkdown(trimmed)}</p>);
    i++;
  }

  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {elements}
      {streaming && (
        <span
          aria-hidden="true"
          className="inline-block w-2 h-4 ml-1 align-middle bg-[#7C3AED] dark:bg-[#A78BFA] animate-pulse rounded-xs"
        />
      )}
    </div>
  );
});
