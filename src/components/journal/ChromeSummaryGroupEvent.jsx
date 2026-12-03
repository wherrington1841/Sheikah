import React, { useState } from 'react';

function ChromeSummaryGroupEvent({ event }) {
  const [isOpen, setIsOpen] = useState(false);
  const timeRange = event.endTimeStr ? `${event.startTimeStr} - ${event.endTimeStr}` : event.startTimeStr;

  const deviceIcon = event.isLocal === false ? '📱' : '💻';

  const headerText = event.summary
    ? `- [${timeRange}] ${deviceIcon} ${event.summary} (${event.count} ${event.count === 1 ? 'page' : 'pages'})`
    : `- [${timeRange}] ${deviceIcon} ${event.count} ${event.count === 1 ? 'Page' : 'Pages'} Browsed`;

  return (
    <li className="list-none my-1.5">
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between gap-1.5 cursor-pointer select-none text-slate-700 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 transition-colors"
      >
        <span>{headerText}</span>
        <span className="text-[10px] text-slate-400 dark:text-slate-500 w-3 text-center flex-shrink-0">{isOpen ? '▼' : '▶'}</span>
      </div>
      {isOpen && (
        <ul className="pl-4 mt-1.5 space-y-1.5 border-l border-slate-200 dark:border-slate-700 ml-1.5 py-0.5 text-slate-500 dark:text-slate-400 font-normal max-h-60 overflow-y-auto">
          {event.pages.map((p, idx) => {
            let domain = '';
            try {
              domain = new URL(p.url).hostname.replace('www.', '');
            } catch (e) {
              domain = p.url;
            }
            return (
              <li key={idx} className="flex items-center gap-1.5 whitespace-nowrap overflow-x-auto scrollbar-none py-0.5">
                <span className="text-slate-400 dark:text-slate-500 font-mono text-[10px] flex-shrink-0">[{p.timeStr}]</span>
                <a
                  href={p.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline hover:text-sky-500 dark:hover:text-sky-400 text-left flex-shrink-0"
                >
                  {p.title}
                </a>
                {domain && <span className="text-slate-400 dark:text-slate-500 text-[11px] flex-shrink-0">({domain})</span>}
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

export default ChromeSummaryGroupEvent;
