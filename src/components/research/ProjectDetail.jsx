import { useState, useEffect, useRef } from 'react';
import { ArrowLeft, BookOpen, CheckCircle, Lock, Play, HelpCircle, Award, Check, Sparkles, Loader2, Settings } from 'lucide-react';
import { upgradeCurriculum } from '../../utils/researchStorage';
function ProjectDetail({ project, onBack, onStartLearn, onStartQuiz, onReviewQuiz, onUpdateProject, onOpenSettings }) {
  const [selectedSubtopicId, setSelectedSubtopicId] = useState(
    project.curriculum?.find(c => c.status === 'available')?.id || 
    project.curriculum?.[0]?.id || 
    ''
  );

  const containerRef = useRef(null);
  const selectedIdRef = useRef(selectedSubtopicId);

  // Keep selectedIdRef in sync with state changes
  useEffect(() => {
    selectedIdRef.current = selectedSubtopicId;
  }, [selectedSubtopicId]);

  // Center the initially selected subtopic on mount
  useEffect(() => {
    const container = containerRef.current;
    if (container) {
      const selectedCard = container.querySelector(`[data-chapter-id="${selectedSubtopicId}"]`);
      if (selectedCard) {
        selectedCard.scrollIntoView({
          block: 'nearest',
          inline: 'center'
        });
      }
    }
  }, []);

  const handleScroll = () => {
    if (!containerRef.current || window.innerWidth >= 1024) return;

    const container = containerRef.current;
    const containerCenter = container.scrollLeft + container.clientWidth / 2;

    let closestId = '';
    let minDistance = Infinity;

    const cards = container.querySelectorAll('[data-chapter-id]');
    cards.forEach(card => {
      const cardCenter = card.offsetLeft + card.clientWidth / 2;
      const distance = Math.abs(containerCenter - cardCenter);
      if (distance < minDistance) {
        minDistance = distance;
        closestId = card.getAttribute('data-chapter-id');
      }
    });

    if (closestId && closestId !== selectedIdRef.current) {
      selectedIdRef.current = closestId;
      setSelectedSubtopicId(closestId);
    }
  };

  const selectedSubtopic = project.curriculum?.find(c => c.id === selectedSubtopicId);

  const [isUpgrading, setIsUpgrading] = useState(false);

  const isLegacy = project.curriculum?.some(chapter => 
    chapter.outline?.some(item => typeof item === 'string')
  );

  const handleUpgrade = async () => {
    if (isUpgrading) return;
    setIsUpgrading(true);
    try {
      const responseCurriculum = await upgradeCurriculum(project.curriculum);
      const upgradedCurriculum = responseCurriculum.map(upgradedCh => {
        const existingCh = project.curriculum.find(c => c.id === upgradedCh.id || c.title === upgradedCh.title);
        return {
          ...existingCh,
          outline: upgradedCh.outline
        };
      });

      await onUpdateProject({
        ...project,
        curriculum: upgradedCurriculum
      });
    } catch (err) {
      alert("Failed to upgrade roadmap: " + err.message);
    } finally {
      setIsUpgrading(false);
    }
  };

  const getSubtopicStyle = (status, isSelected) => {
    let base = "p-4 rounded-xl border transition-all cursor-pointer flex items-center justify-between ";
    if (isSelected) {
      base += "border-blue-500 bg-blue-50/30 dark:bg-blue-500/15 shadow-sm ring-1 ring-blue-500 ";
    } else {
      base += "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/50 dark:hover:bg-slate-800/60 bg-white dark:bg-slate-900 ";
    }

    if (status === 'locked') {
      base += "opacity-60";
    }

    return base;
  };

  const titleLength = project.topic?.length || 0;
  const fontSizeClass = titleLength > 50 
    ? 'text-xs sm:text-sm' 
    : titleLength > 30 
      ? 'text-sm sm:text-base' 
      : 'text-base md:text-lg';

  return (
    <div className="space-y-6">
      {/* Top Workspace Header (replaces global header on project detail page) */}
      <div className="sticky top-0 bg-slate-50 dark:bg-slate-950 z-20 flex flex-row items-center justify-between safe-top md:pt-3 pb-4 -mt-4 md:-mt-3 border-b border-slate-200 dark:border-slate-800 flex-shrink-0 relative">
        {/* Left: Back Button */}
        <div className="flex items-center">
          <button
            onClick={onBack}
            className="text-slate-500 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 transition-colors text-sm font-semibold border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 shadow-sm flex items-center justify-center"
          >
            &larr;
          </button>
        </div>

        {/* Center: Title */}
        <div className="flex items-center space-x-2 absolute left-1/2 transform -translate-x-1/2 max-w-[50vw] md:max-w-[60vw]">
          <h1 className={`${fontSizeClass} font-bold text-slate-800 dark:text-slate-100 tracking-tight text-center`} title={project.topic}>
            {project.topic}
          </h1>
        </div>

        {/* Right: Key Status & Settings */}
        <div className="flex items-center space-x-2 z-10">
          <button
            onClick={onOpenSettings}
            className="flex items-center justify-center p-2 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 transition-all shadow-sm"
            title="Project Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Upgrade Banner for Legacy Curriculums */}
      {isLegacy && (
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50/50 dark:from-blue-500/10 dark:to-indigo-500/10 border border-blue-200 dark:border-blue-500/30 rounded-xl p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center space-x-2 text-blue-800 dark:text-blue-300 font-bold text-sm">
              <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 animate-pulse" />
              <span>Upgrade Available: Core Concepts</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400 text-xs leading-relaxed max-w-2xl">
              This roadmap was generated using an older version of the app. Upgrade now to define specific core concepts for each module, enabling precise, targeted tutoring in the Study Room and accurate quiz grading.
            </p>
          </div>
          <button
            onClick={handleUpgrade}
            disabled={isUpgrading}
            className="w-full sm:w-auto flex items-center justify-center space-x-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-bold py-2 px-4 rounded-lg text-xs transition-colors shadow-sm"
          >
            {isUpgrading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Upgrading...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Upgrade Roadmap</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Main Grid: Left = Chapters, Right = Detail Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Chapters List */}
        <div className="lg:col-span-7 space-y-4">
          <h3 className="text-sm font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Study Roadmap</h3>
          <div 
            ref={containerRef}
            onScroll={handleScroll}
            className="flex lg:flex-col overflow-x-auto lg:overflow-x-visible snap-x snap-mandatory lg:snap-none gap-4 lg:gap-0 lg:space-y-3 pb-4 lg:pb-0 px-4 lg:px-0 -mx-4 lg:mx-0 scrollbar-none scroll-smooth relative"
          >
            {/* Draw a timeline vertical connecting line */}
            <div className="hidden lg:block absolute left-[29px] top-6 bottom-6 w-0.5 bg-slate-200 dark:bg-slate-800 z-0"></div>

            {project.curriculum?.map((chapter, index) => {
              const isSelected = chapter.id === selectedSubtopicId;
              const isLocked = chapter.status === 'locked';
              const isCompleted = chapter.status === 'completed';

              return (
                <div 
                  key={chapter.id}
                  data-chapter-id={chapter.id}
                  onClick={(e) => {
                    setSelectedSubtopicId(chapter.id);
                    e.currentTarget.scrollIntoView({
                      behavior: 'smooth',
                      block: 'nearest',
                      inline: 'center'
                    });
                  }}
                  className={`${getSubtopicStyle(chapter.status, isSelected)} relative z-10 w-[82vw] sm:w-[320px] lg:w-full shrink-0 lg:shrink snap-center`}
                >
                  <div className="flex items-start space-x-4">
                    {/* Chapter Number Badge */}
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 ${
                      isCompleted 
                        ? 'bg-green-100 dark:bg-green-500/20 text-green-700 dark:text-green-400' 
                        : isLocked 
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500' 
                          : 'bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-400'
                    }`}>
                      {isCompleted ? <Check className="w-4 h-4" /> : index + 1}
                    </div>

                    <div className="space-y-1">
                      <h4 className="font-bold text-slate-800 dark:text-slate-100 text-sm md:text-base">
                        {chapter.title}
                      </h4>
                      <p className="text-slate-500 dark:text-slate-400 text-xs md:text-sm line-clamp-1">
                        {chapter.description}
                      </p>
                    </div>
                  </div>

                  {/* Right Status Indicators */}
                  <div>
                    {isLocked ? (
                      <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                    ) : isCompleted ? (
                      <span className="px-2 py-0.5 bg-green-50 dark:bg-green-500/15 border border-green-200 dark:border-green-500/30 text-green-700 dark:text-green-400 text-[10px] font-bold rounded-full">
                        Mastered
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-400 text-[10px] font-bold rounded-full">
                        Study
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Chapter Details Panel */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-6">
          {selectedSubtopic ? (
            <>
              {/* Header Details */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500 uppercase">Chapter Details</span>
                  {selectedSubtopic.status === 'completed' && selectedSubtopic.quiz?.score !== undefined && (
                    <div className="flex items-center space-x-1 text-yellow-600 dark:text-yellow-400 bg-yellow-50 dark:bg-yellow-500/15 px-2 py-0.5 rounded-full border border-yellow-200 dark:border-yellow-500/30 text-xs font-semibold">
                      <Award className="w-3.5 h-3.5" />
                      <span>{selectedSubtopic.quiz.score} / 5 Score</span>
                    </div>
                  )}
                </div>
                <h3 className="font-bold text-slate-800 dark:text-slate-100 text-lg">{selectedSubtopic.title}</h3>
                <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed">{selectedSubtopic.description}</p>
              </div>

              <hr className="border-slate-100 dark:border-slate-800" />

              {/* Concepts Outline */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Concept Checklist</h4>
                <ul className="space-y-3">
                  {selectedSubtopic.outline?.map((item, idx) => {
                    const isObject = typeof item === 'object' && item !== null;
                    const moduleName = isObject ? item.module : item;
                    const isCompleted = selectedSubtopic.status === 'completed' || (isObject && !!item.completed);

                    return (
                      <li key={idx} className="space-y-1">
                        <div className="flex items-start space-x-2.5 text-slate-700 dark:text-slate-200 text-sm font-semibold">
                          <CheckCircle className={`w-4 h-4 mt-0.5 flex-shrink-0 ${
                            isCompleted ? 'text-green-500 dark:text-green-400' : 'text-slate-300 dark:text-slate-600'
                          }`} />
                          <span>{moduleName}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Action Buttons */}
              <div className="pt-2">
                {selectedSubtopic.status === 'locked' ? (
                  <div className="flex items-center space-x-2 text-slate-500 dark:text-slate-400 text-sm bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3 rounded-lg">
                    <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500 flex-shrink-0" />
                    <span>Complete previous chapters to unlock this chapter.</span>
                  </div>
                ) : selectedSubtopic.status === 'completed' ? (
                  <div className="space-y-3">
                    <button
                      onClick={() => onReviewQuiz(selectedSubtopic)}
                      className="w-full py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 font-semibold rounded-lg text-sm transition-colors text-center block"
                    >
                      Review Graded Quiz
                    </button>
                    <button
                      onClick={() => onStartLearn(selectedSubtopic)}
                      className="w-full py-2.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/40 hover:border-blue-300 font-semibold rounded-lg text-sm transition-colors text-center block"
                    >
                      Re-enter Study Room
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selectedSubtopic.quiz?.score !== undefined && (
                      <button
                        onClick={() => onReviewQuiz(selectedSubtopic)}
                        className="w-full py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 font-semibold rounded-lg text-sm transition-colors text-center block"
                      >
                        Review Graded Quiz
                      </button>
                    )}
                    <button
                      onClick={() => onStartLearn(selectedSubtopic)}
                      className="w-full flex items-center justify-center space-x-1.5 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-sm shadow-sm transition-colors"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Enter Study Room</span>
                    </button>
                    {/* Allow jumping to quiz if they have already had some interaction */}
                    <button
                      onClick={() => onStartQuiz(selectedSubtopic)}
                      className="w-full py-2.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-semibold rounded-lg text-sm transition-colors text-center block"
                    >
                      {selectedSubtopic.quiz?.score !== undefined ? 'Retake Quiz' : 'Jump to Quiz'}
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="text-center py-12 text-slate-400 dark:text-slate-500">
              <BookOpen className="w-12 h-12 mx-auto mb-2 opacity-50" />
              <p className="text-sm">Select a chapter on the left to start learning!</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ProjectDetail;
