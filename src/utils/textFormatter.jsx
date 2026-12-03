import React from 'react';

/**
 * Parses markdown-style double asterisks (**text**) and single asterisks (*text*),
 * handles headers (# through ######), and renders them safely as React JSX.
 */
export const formatMessageText = (text) => {
  if (!text) return '';

  // Clean scoping signals if any remain
  const cleaned = text.replace(/\[READY_TO_GENERATE\]/g, '').trim();

  // Split by newlines to process line-by-line
  const lines = cleaned.split('\n');
  const renderedLines = [];

  lines.forEach((line, lineIdx) => {
    // Check for headers (up to h6)
    const headerMatch = line.match(/^(#{1,6})\s+(.*)$/);
    const isHeader = !!headerMatch;
    const headerLevel = isHeader ? headerMatch[1].length : 0;
    const processedLine = isHeader ? headerMatch[2] : line;

    // Parse inline styles (bold/italics) for the processed content of the line
    const inlineResult = [];
    const boldParts = processedLine.split(/(\*\*.*?\*\*)/g);

    boldParts.forEach((part, boldIdx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        const boldText = part.slice(2, -2);
        inlineResult.push(
          <strong key={`b-${boldIdx}`} className="font-bold text-slate-900 dark:text-slate-100 bg-blue-50/45 dark:bg-blue-500/20 px-0.5 rounded">
            {boldText}
          </strong>
        );
      } else {
        const italicParts = part.split(/(\*.*?\*)/g);
        italicParts.forEach((subPart, italicIdx) => {
          if (subPart.startsWith('*') && subPart.endsWith('*')) {
            const italicText = subPart.slice(1, -1);
            inlineResult.push(
              <em key={`i-${boldIdx}-${italicIdx}`} className="italic text-slate-700 dark:text-slate-300 font-medium">
                {italicText}
              </em>
            );
          } else {
            inlineResult.push(subPart);
          }
        });
      }
    });

    if (isHeader) {
      // Determine size and spacing classes based on header level
      let headerClass = '';
      if (headerLevel === 1) {
        headerClass = 'block font-black text-slate-950 dark:text-white text-lg md:text-xl mt-5 mb-2';
      } else if (headerLevel === 2) {
        headerClass = 'block font-bold text-slate-900 dark:text-slate-100 text-base md:text-lg mt-4 mb-1.5';
      } else if (headerLevel === 3) {
        headerClass = 'block font-bold text-slate-900 dark:text-slate-100 text-sm md:text-base mt-3 mb-1';
      } else {
        headerClass = 'block font-semibold text-slate-800 dark:text-slate-200 text-xs md:text-sm mt-2 mb-0.5';
      }

      renderedLines.push(
        <span key={`line-${lineIdx}`} className={headerClass}>
          {inlineResult}
        </span>
      );
    } else {
      renderedLines.push(
        <span key={`line-${lineIdx}`}>
          {inlineResult}
          {lineIdx < lines.length - 1 ? '\n' : ''}
        </span>
      );
    }
  });

  return renderedLines;
};

