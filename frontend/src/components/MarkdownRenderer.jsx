import React from 'react';

function normalizeContent(text) {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/[*`]/g, '')
    .replace(/(?:Walikelas\s*\/\s*)?Kesiswaan\s*\/\s*BK/gi, 'Walikelas/Kesiswaan/BK')
    .replace(/\b(?:Murid\s*\/\s*Peserta\s*Didik|Peserta\s*Didik|Murid)\b/gi, 'Murid');
}

function renderInline(text) {
  const parts = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index).replace(/[*#]/g, ''));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key++} className="font-black text-[#0d0d0d]">
          {token.slice(2, -2).replace(/\*/g, '')}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <strong key={key++} className="font-black text-[#0d0d0d]">
          {token.slice(1, -1)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code key={key++} className="px-1.5 py-0.5 bg-[#e5dfd6] border border-black/20 rounded font-mono text-xs font-bold text-[#6d28d9]">
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex).replace(/[*#]/g, ''));
  }

  return parts;
}

function parseTableRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map(cell => cell.trim());
}

function isTableSeparator(line) {
  const trimmed = line.trim();
  return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(trimmed);
}

export default function MarkdownRenderer({ content }) {
  if (!content) return null;

  const lines = normalizeContent(content).split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push(<hr key={i} className="border-t-2 border-black/15 my-3" />);
      i++;
      continue;
    }

    // Headings (#, ##, ###)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2].replace(/^\*\*(.+)\*\*$/, '$1');
      const sizeClass =
        level === 1 ? 'text-lg font-black mt-3 mb-1.5' :
        level === 2 ? 'text-base font-black mt-3 mb-1.5' :
        'text-sm font-black mt-2.5 mb-1 text-[#6d28d9]';
      blocks.push(
        <div key={i} className={`${sizeClass} tracking-tight`}>
          {renderInline(text)}
        </div>
      );
      i++;
      continue;
    }

    // Markdown Table
    if (trimmed.startsWith('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = parseTableRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseTableRow(lines[i]));
        i++;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="overflow-x-auto my-3 border-[2px] border-black rounded-lg bg-white shadow-[2px_2px_0_#0d0d0d]">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#facc15] border-b-[2px] border-black">
                {headers.map((h, idx) => (
                  <th key={idx} className="px-3 py-2 font-black text-[#0d0d0d] border-r border-black/20 last:border-r-0">
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="border-b border-black/15 last:border-b-0 even:bg-[#faf6ef]">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 font-medium text-[#0d0d0d] border-r border-black/10 last:border-r-0">
                      {renderInline(cell)}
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

    // Unordered list (* or -)
    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      const startKey = i;
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${startKey}`} className="list-disc pl-5 space-y-1 my-1.5 text-sm font-medium text-[#1f2937]">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">{renderInline(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list (1. 2. ...)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      const startKey = i;
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${startKey}`} className="list-decimal pl-5 space-y-1.5 my-1.5 text-sm font-medium text-[#1f2937]">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">{renderInline(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Regular paragraph
    blocks.push(
      <p key={i} className="text-sm font-medium text-[#1f2937] leading-relaxed my-1.5">
        {renderInline(trimmed)}
      </p>
    );
    i++;
  }

  return <div className="space-y-1">{blocks}</div>;
}
