import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface MarkdownMessageProps {
  text: string;
}

const CodeBlock: React.FC<{ language: string; code: string }> = ({
  language,
  code,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(code).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div
      dir="ltr"
      className="my-2.5 rounded-lg overflow-hidden border border-white/[0.1] bg-[#0B0E14]"
    >
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#121722] border-b border-white/[0.07] text-[11px] text-slate-400">
        <span className="font-mono uppercase tracking-wider">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-400" />
              <span className="text-emerald-300">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-xs leading-relaxed font-mono text-slate-100 nova-scroll">
        <code>{code}</code>
      </pre>
    </div>
  );
};

function renderInline(line: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex =
    /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*|_[^_\n]+_|\[[^\]]+\]\((https?:\/\/[^\s)]+)\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          dir="ltr"
          className="px-1.5 py-0.5 mx-0.5 rounded bg-white/[0.08] border border-white/[0.08] font-mono text-[12px] text-sky-200"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      nodes.push(
        <strong key={key} className="font-semibold text-white">
          {renderInline(token.slice(2, -2), `${key}-b`)}
        </strong>,
      );
    } else if (
      (token.startsWith('*') && token.endsWith('*')) ||
      (token.startsWith('_') && token.endsWith('_'))
    ) {
      nodes.push(
        <em key={key} className="italic text-slate-200">
          {renderInline(token.slice(1, -1), `${key}-i`)}
        </em>,
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (linkMatch) {
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sky-400 hover:text-sky-300 underline underline-offset-2"
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }

  return nodes;
}

function isTableDivider(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/.test(trimmed);
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

export const MarkdownMessage: React.FC<MarkdownMessageProps> = ({ text }) => {
  const elements: React.ReactNode[] = [];
  const fenceSplit = text.split(/(```[\s\S]*?```)/g);

  fenceSplit.forEach((segment, segIdx) => {
    if (!segment) return;

    if (segment.startsWith('```') && segment.endsWith('```')) {
      const inner = segment.slice(3, -3);
      const newlineIdx = inner.indexOf('\n');
      const language =
        newlineIdx >= 0 ? inner.slice(0, newlineIdx).trim() : '';
      const code =
        newlineIdx >= 0 ? inner.slice(newlineIdx + 1).replace(/\n$/, '') : inner;
      elements.push(
        <CodeBlock key={`code-${segIdx}`} language={language} code={code} />,
      );
      return;
    }

    // Handle an unclosed streaming code fence gracefully
    const unclosedIdx = segment.indexOf('```');
    if (unclosedIdx >= 0) {
      const before = segment.slice(0, unclosedIdx);
      if (before.trim()) {
        elements.push(
          <React.Fragment key={`pre-${segIdx}`}>
            {renderTextBlocks(before, `pre-${segIdx}`)}
          </React.Fragment>,
        );
      }
      const rest = segment.slice(unclosedIdx + 3);
      const nl = rest.indexOf('\n');
      const language = nl >= 0 ? rest.slice(0, nl).trim() : '';
      const code = nl >= 0 ? rest.slice(nl + 1) : rest;
      elements.push(
        <CodeBlock key={`stream-code-${segIdx}`} language={language} code={code} />,
      );
      return;
    }

    elements.push(
      <React.Fragment key={`seg-${segIdx}`}>
        {renderTextBlocks(segment, `seg-${segIdx}`)}
      </React.Fragment>,
    );
  });

  return <div className="space-y-2 text-sm leading-relaxed text-slate-100">{elements}</div>;
};

function renderTextBlocks(blockText: string, prefix: string): React.ReactNode[] {
  const lines = blockText.split('\n');
  const out: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push(
        <hr key={`${prefix}-hr-${i}`} className="border-white/[0.1] my-2.5" />,
      );
      i += 1;
      continue;
    }

    // Heading (#, ##, ###, ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = headingMatch[2];
      const cls =
        level === 1
          ? 'text-base font-bold text-white pt-1'
          : level === 2
            ? 'text-[15px] font-semibold text-white pt-1'
            : 'text-sm font-semibold text-sky-200 pt-0.5';
      out.push(
        <div key={`${prefix}-h-${i}`} dir="auto" className={cls}>
          {renderInline(content, `${prefix}-h-${i}`)}
        </div>,
      );
      i += 1;
      continue;
    }

    // Markdown table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableDivider(lines[i + 1])
    ) {
      const headers = parseTableRow(trimmed);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(parseTableRow(lines[i]));
        i += 1;
      }
      out.push(
        <div
          key={`${prefix}-tbl-${i}`}
          className="overflow-x-auto my-2 rounded-lg border border-white/[0.1]"
        >
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#111622] text-slate-200">
              <tr>
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="px-3 py-2 font-semibold border-b border-white/[0.08]"
                  >
                    {renderInline(h, `${prefix}-th-${i}-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="bg-[#0D1119]/70">
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 text-slate-200">
                      {renderInline(row[cIdx] || '', `${prefix}-td-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      out.push(
        <blockquote
          key={`${prefix}-q-${i}`}
          dir="auto"
          className="border-l-2 border-sky-400/50 pl-3 py-0.5 text-slate-300 italic space-y-1"
        >
          {quoteLines.map((ql, qIdx) => (
            <p key={qIdx}>{renderInline(ql, `${prefix}-ql-${i}-${qIdx}`)}</p>
          ))}
        </blockquote>,
      );
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      out.push(
        <ul
          key={`${prefix}-ul-${i}`}
          dir="auto"
          className="list-disc ps-5 space-y-1 text-slate-100"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `${prefix}-uli-${i}-${idx}`)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i += 1;
      }
      out.push(
        <ol
          key={`${prefix}-ol-${i}`}
          dir="auto"
          className="list-decimal ps-5 space-y-1 text-slate-100"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `${prefix}-oli-${i}-${idx}`)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Paragraph (collect contiguous plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        /^(#{1,4})\s+/.test(cur) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(cur) ||
        cur.startsWith('>') ||
        /^[-*•]\s+/.test(cur) ||
        /^\d+[.)]\s+/.test(cur) ||
        (cur.includes('|') && i + 1 < lines.length && isTableDivider(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(lines[i]);
      i += 1;
    }

    if (paraLines.length > 0) {
      out.push(
        <p key={`${prefix}-p-${i}`} dir="auto" className="whitespace-pre-wrap">
          {renderInline(paraLines.join('\n'), `${prefix}-pi-${i}`)}
        </p>,
      );
    }
  }

  return out;
}
