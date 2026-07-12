import React from 'react';
import { DatePicker } from '../common/DateTimePickers';

function StepDateAndName({
  selectedDate,
  setSelectedDate,
  docName,
  setDocName,
  setMaxVisitedStep
}) {
  return (
    <div>
      <div className="space-y-4 max-w-md">
        <div>
          <label className="text-xs uppercase tracking-wider text-slate-500 font-semibold mb-1 block">
            Journal Date
          </label>
          <DatePicker
            value={selectedDate}
            onChange={(val) => setSelectedDate(val)}
            inputCls="w-full p-2.5 bg-white border border-slate-200 rounded-lg text-base md:text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200 font-mono"
            required
          />
        </div>
        <div>
          <label className="text-xs uppercase tracking-wider text-slate-500 font-semibold mb-1 block">
            Google Doc Name
          </label>
          <input
            type="text"
            value={docName}
            onChange={(e) => {
              setDocName(e.target.value);
              setMaxVisitedStep(1);
            }}
            placeholder="Document Title"
            className="w-full p-2.5 bg-white border border-slate-200 rounded-lg text-base md:text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200"
          />
        </div>
      </div>
    </div>
  );
}

export default StepDateAndName;
