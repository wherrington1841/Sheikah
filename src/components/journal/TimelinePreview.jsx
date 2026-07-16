import React from 'react';
import { Calendar } from 'lucide-react';
import ChromeSummaryGroupEvent from './ChromeSummaryGroupEvent';

function TimelinePreview({ timelineData }) {
  if (!timelineData || !timelineData.timeline || timelineData.timeline.length === 0) {
    return (
      <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-center text-sm text-slate-500 flex-shrink-0">
        No events or locations recorded for this day.
      </div>
    );
  }

  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm flex-1 flex flex-col min-h-0">
      <div className="flex items-center space-x-2 p-3.5 bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold text-sm">
        <Calendar className="w-4 h-4 text-blue-500" />
        <span>Generated Timeline</span>
      </div>

      <div className="p-4 bg-slate-50/50 flex-1 overflow-y-auto space-y-3">
        <div className="space-y-3 font-mono text-xs text-left">
          {timelineData.timeline.map((block, i) => {
            const icon = block.label === 'In Transit' ? '🚙' : (block.label === 'Home' ? '🏠' : '📍');
            return (
              <div key={i} className="space-y-1">
                <div className="text-slate-800 font-semibold">
                  - {icon} {block.label} [{block.startStr} - {block.endStr}] [{block.durationStr}]
                </div>
                {block.events && block.events.length > 0 ? (
                  <ul className="pl-4 space-y-0.5 text-slate-600">
                    {block.events.map((event, j) => {
                      if (typeof event === 'object' && event.type === 'chrome-summary-group') {
                        return <ChromeSummaryGroupEvent key={j} event={event} />;
                      }
                      return <li key={j} className="whitespace-pre-wrap">{event}</li>;
                    })}
                  </ul>
                ) : (
                  <div className="pl-4 text-slate-400 italic">*(No events recorded)*</div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default TimelinePreview;
