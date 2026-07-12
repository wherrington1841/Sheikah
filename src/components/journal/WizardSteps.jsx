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
  const hasUnknownLocations = !timelineData || (timelineData.unknownLocations && timelineData.unknownLocations.length > 0);
  const steps = [
    { num: 1, label: 'Pick Date' },
    { num: 2, label: 'Timeline' },
    ...(hasUnknownLocations ? [{ num: 3, label: 'Locations' }] : []),
    { num: 4, label: 'Record' },
    { num: 5, label: 'Transcribe' },
  ];

  return (
    <div className="hidden md:block max-w-4xl w-full mx-auto px-4 mt-6">
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm overflow-hidden">
        <div
          ref={stepContainerRef}
          onScroll={handleStepScroll}
          className={`flex md:grid ${steps.length === 4 ? 'md:grid-cols-4' : 'md:grid-cols-5'} overflow-x-auto md:overflow-x-visible snap-x snap-mandatory md:snap-none gap-3 md:gap-2 pb-2 md:pb-0 scrollbar-none scroll-smooth relative`}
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
                    ? 'bg-blue-50 border-blue-200 text-blue-700 font-semibold'
                    : isCompleted
                    ? 'bg-emerald-50/50 border-emerald-100 text-emerald-700 hover:bg-emerald-50 cursor-pointer'
                    : 'bg-slate-50/50 border-slate-100 text-slate-400 cursor-not-allowed'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold border flex-shrink-0 ${
                    isActive
                      ? 'bg-blue-600 text-white border-blue-600'
                      : isCompleted
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-100 text-slate-400 border-slate-200'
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
