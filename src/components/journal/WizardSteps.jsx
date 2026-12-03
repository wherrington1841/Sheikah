import React from 'react';
import { Check } from 'lucide-react';

function WizardSteps({
  currentStep,
  setCurrentStep,
  maxVisitedStep,
  stepContainerRef,
  handleStepScroll,
  timelineData
}) {
  const steps = [
    { num: 1, label: 'Pick Date' },
    { num: 2, label: 'Timeline' },
    { num: 3, label: 'Record' },
    { num: 4, label: 'Transcribe' },
  ];

  return (
    <div className="hidden md:block max-w-4xl w-full mx-auto px-4 mt-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm overflow-hidden">
        <div
          ref={stepContainerRef}
          onScroll={handleStepScroll}
          className="flex md:grid md:grid-cols-4 overflow-x-auto md:overflow-x-visible snap-x snap-mandatory md:snap-none gap-3 md:gap-2 pb-2 md:pb-0 scrollbar-none scroll-smooth relative"
        >
          {steps.map((step, idx) => {
            const isActive = currentStep === step.num;
            const isCompleted = maxVisitedStep > step.num;
            const isLocked = step.num > maxVisitedStep;
            return (
              <button
                key={step.num}
                data-step-num={step.num}
                disabled={isLocked}
                onClick={(e) => {
                  setCurrentStep(step.num);
                  e.currentTarget.scrollIntoView({
                    behavior: 'smooth',
                    block: 'nearest',
                    inline: 'center'
                  });
                }}
                className={`flex items-center space-x-2 text-left p-2.5 rounded-lg transition-all relative z-10 w-[75vw] sm:w-[280px] md:w-full shrink-0 md:shrink-1 snap-center border ${
                  isActive
                    ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-400 font-semibold'
                    : isCompleted
                    ? 'bg-emerald-50/50 dark:bg-emerald-500/10 border-emerald-100 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 cursor-pointer'
                    : 'bg-slate-50/50 dark:bg-slate-800/40 border-slate-100 dark:border-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold border flex-shrink-0 ${
                    isActive
                      ? 'bg-blue-600 text-white border-blue-600'
                      : isCompleted
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                </span>
                <span className="text-xs font-medium tracking-wide truncate">{step.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default WizardSteps;
