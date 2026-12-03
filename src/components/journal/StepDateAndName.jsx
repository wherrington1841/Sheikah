import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Loader2 } from 'lucide-react';
import { fetchJournaledDates } from '../../utils/journalUtils';

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

function StepDateAndName({
  selectedDate,
  setSelectedDate,
  setMaxVisitedStep,
  isGoogleConnected,
  onSelectDate,
  isLoadingDoc
}) {
  // Parse initial selected date to determine active view month/year
  const initialParts = selectedDate ? selectedDate.split('-') : [];
  const initialYear = initialParts.length === 3 ? parseInt(initialParts[0], 10) : new Date().getFullYear();
  const initialMonth = initialParts.length === 3 ? parseInt(initialParts[1], 10) - 1 : new Date().getMonth();

  const [viewYear, setViewYear] = useState(initialYear);
  const [viewMonth, setViewMonth] = useState(initialMonth);

  const [journaledDates, setJournaledDates] = useState([]);
  const [isLoadingDates, setIsLoadingDates] = useState(false);

  // Fetch journaled dates from Google Drive for current view month & year
  useEffect(() => {
    let isMounted = true;
    async function loadDates() {
      setIsLoadingDates(true);
      // viewMonth is 0-11, API expects 1-12
      const dates = await fetchJournaledDates(viewYear, viewMonth + 1);
      if (isMounted) {
        setJournaledDates(dates);
        setIsLoadingDates(false);
      }
    }
    loadDates();
    return () => { isMounted = false; };
  }, [viewYear, viewMonth, isGoogleConnected]);

  // Calendar logic calculation
  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(prev => prev - 1);
    } else {
      setViewMonth(prev => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(prev => prev + 1);
    } else {
      setViewMonth(prev => prev + 1);
    }
  };

  const handleSelectDate = (day) => {
    const formattedMonth = String(viewMonth + 1).padStart(2, '0');
    const formattedDay = String(day).padStart(2, '0');
    const dateStr = `${viewYear}-${formattedMonth}-${formattedDay}`;
    const status = getJournalStatus(dateStr);
    if (onSelectDate) {
      onSelectDate(dateStr, status);
    } else {
      setSelectedDate(dateStr);
      setMaxVisitedStep(1);
    }
  };

  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  const getJournalStatus = (dateStr) => {
    const found = journaledDates.find(item => {
      if (typeof item === 'string') return item === dateStr;
      return item?.date === dateStr;
    });
    if (!found) return null;
    if (typeof found === 'string') return 'edited';
    return found.status || (found.isEdited ? 'edited' : 'unedited');
  };

  return (
    <div className="space-y-4">
      {/* Calendar Header / Controls */}
      <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm relative">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-2">
            <CalendarIcon className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </h3>
          </div>
          <div className="flex items-center space-x-1">
            <button
              onClick={handlePrevMonth}
              disabled={isLoadingDates}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 rounded-lg text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
              title="Previous Month"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={() => {
                const now = new Date();
                setViewYear(now.getFullYear());
                setViewMonth(now.getMonth());
              }}
              disabled={isLoadingDates}
              className="px-2.5 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 disabled:opacity-50 rounded-lg transition-colors border border-blue-100 dark:border-blue-500/30 cursor-pointer"
            >
              Today
            </button>
            <button
              onClick={handleNextMonth}
              disabled={isLoadingDates}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 rounded-lg text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
              title="Next Month"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Weekday Labels */}
        <div className="grid grid-cols-7 gap-1 text-center mb-2">
          {DAYS_OF_WEEK.map((day) => (
            <div key={day} className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 py-1">
              {day}
            </div>
          ))}
        </div>

        {/* Calendar Grid Container with Loading Overlay */}
        <div className="relative">
          {(isLoadingDates || isLoadingDoc) && (
            <div className="absolute inset-0 bg-slate-50/70 dark:bg-slate-900/70 backdrop-blur-[1px] z-10 flex items-center justify-center rounded-xl transition-all">
              <div className="flex items-center space-x-2 bg-white dark:bg-slate-800 px-4 py-2 rounded-xl shadow-md border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600 dark:text-blue-400" />
                <span>{isLoadingDoc ? 'Loading existing journal...' : 'Polling Google Drive...'}</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-7 gap-1.5">
            {/* Empty padding slots for start of month */}
            {Array.from({ length: firstDayOfMonth }).map((_, index) => (
              <div key={`empty-${index}`} className="h-12 rounded-xl bg-transparent" />
            ))}

            {/* Days */}
            {Array.from({ length: daysInMonth }).map((_, index) => {
              const dayNum = index + 1;
              const formattedMonth = String(viewMonth + 1).padStart(2, '0');
              const formattedDay = String(dayNum).padStart(2, '0');
              const dateStr = `${viewYear}-${formattedMonth}-${formattedDay}`;

              const isSelected = selectedDate === dateStr;
              const status = getJournalStatus(dateStr);
              const isToday = todayStr === dateStr;

              let cardStyles = 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-400 dark:hover:border-blue-500/60 hover:bg-blue-50/40 dark:hover:bg-blue-500/10';
              if (isSelected) {
                cardStyles = 'bg-blue-600 text-white border-blue-700 shadow-md font-bold ring-2 ring-blue-300 dark:ring-blue-500/50';
              } else if (status === 'edited') {
                cardStyles = 'bg-emerald-600 border-emerald-700 text-white font-bold shadow-sm hover:bg-emerald-500';
              } else if (status === 'unedited') {
                cardStyles = 'bg-amber-500 border-amber-600 text-white font-bold shadow-sm hover:bg-amber-400';
              } else if (isToday) {
                cardStyles = 'bg-blue-50 dark:bg-blue-500/20 border-blue-200 dark:border-blue-500/40 text-blue-800 dark:text-blue-200 font-semibold hover:bg-blue-100 dark:hover:bg-blue-500/30 hover:border-blue-300';
              }

              return (
                <button
                  key={dateStr}
                  onClick={() => handleSelectDate(dayNum)}
                  className={`relative h-12 rounded-xl border flex flex-col items-center justify-center transition-all duration-150 p-1 group cursor-pointer ${cardStyles}`}
                >
                  <span className="text-sm">{dayNum}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected Date Header Display Below Calendar */}
      <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 shadow-xs flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
        <span className="font-medium text-slate-500 dark:text-slate-400">Selected Date:</span>
        <span className="font-mono font-bold text-sm text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
          {selectedDate}
        </span>
      </div>
    </div>
  );
}

export default StepDateAndName;
