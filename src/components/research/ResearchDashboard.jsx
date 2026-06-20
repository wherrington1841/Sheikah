import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Plus, BookOpen, RefreshCw, Award, Play, BookOpenCheck, Settings, Trash2 } from 'lucide-react';

function ResearchDashboard({
  projects,
  onSelectProject,
  onStartNewProject,
  onDeleteProject,
  onOpenSettings,
  isLoading,
  onContinueProject
}) {
  const [newTopic, setNewTopic] = useState('');

  // Calculate learning stats
  const stats = useMemo(() => {
    if (!projects || projects.length === 0) {
      return { total: 0, completed: 0, lessonsMastered: 0, avgScore: 0 };
    }

    const total = projects.length;
    const completed = projects.filter(p => p.status === 'completed').length;

    let lessonsMastered = 0;
    let totalScore = 0;
    let gradedQuizzesCount = 0;

    projects.forEach(p => {
      if (p.curriculum) {
        p.curriculum.forEach(sub => {
          if (sub.status === 'completed') {
            lessonsMastered += 1;
          }
          if (sub.quiz?.score !== undefined) {
            totalScore += sub.quiz.score;
            gradedQuizzesCount += 1;
          }
        });
      }
    });

    const avgScore = gradedQuizzesCount > 0
      ? Math.round((totalScore / (gradedQuizzesCount * 5)) * 100)
      : 0;

    return { total, completed, lessonsMastered, avgScore };
  }, [projects]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!newTopic.trim()) return;
    onStartNewProject(newTopic.trim());
    setNewTopic('');
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'defining':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-50 text-amber-700 border border-amber-200">Scoping</span>;
      case 'curriculum_ready':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-blue-50 text-blue-700 border border-blue-200">Ready</span>;
      case 'in_progress':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-green-50 text-green-700 border border-green-200">Learning</span>;
      case 'completed':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-yellow-50 text-yellow-700 border border-yellow-200">Mastered</span>;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Workspace Header (replaces global header on main dashboard page) */}
      <div className="sticky top-0 bg-slate-50 z-20 flex flex-row items-center justify-between safe-top md:pt-3 pb-4 -mt-4 md:-mt-3 border-b border-slate-200 flex-shrink-0">
        {/* Left: Portal Back Button */}
        <div className="flex items-center">
          <Link
            to="/"
            className="text-slate-500 hover:text-slate-800 transition-colors text-sm font-semibold border border-slate-200 px-3 py-1.5 rounded-lg bg-white shadow-sm flex items-center justify-center"
          >
            &larr;
          </Link>
        </div>

        {/* Center: Title & Icon */}
        <div className="flex items-center space-x-2 absolute left-1/2 transform -translate-x-1/2">
          <BookOpen className="w-5 h-5 text-blue-600 flex-shrink-0" />
          <h1 className="text-lg font-bold text-slate-800 tracking-tight whitespace-nowrap">Research Workspace</h1>
        </div>

        {/* Right: Key Status & Settings */}
        <div className="flex items-center space-x-2 z-10">


          <button
            onClick={onOpenSettings}
            className="flex items-center justify-center p-2 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 transition-all shadow-sm"
            title="Research Workspace Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Top Welcome / Info Header */}
      <div className="bg-white p-5 md:p-6 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-lg md:text-xl font-bold text-slate-800">Learn Anything</h2>
        <p className="text-slate-600 text-sm mt-1 leading-relaxed">
          State a topic you want to learn. The AI will interview you, design a custom roadmap, study with you, and test your retention.
        </p>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-lg">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium uppercase tracking-wider">Total Projects</div>
            <div className="text-2xl font-bold text-slate-800 mt-0.5">{stats.total}</div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-green-50 text-green-600 rounded-lg">
            <BookOpenCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium uppercase tracking-wider">Completed Projects</div>
            <div className="text-2xl font-bold text-slate-800 mt-0.5">{stats.completed}</div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-indigo-50 text-indigo-600 rounded-lg">
            <Play className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium uppercase tracking-wider">Modules Mastered</div>
            <div className="text-2xl font-bold text-slate-800 mt-0.5">{stats.lessonsMastered}</div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-yellow-50 text-yellow-600 rounded-lg">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium uppercase tracking-wider">Average Score</div>
            <div className="text-2xl font-bold text-slate-800 mt-0.5">{stats.avgScore}%</div>
          </div>
        </div>
      </div>

      {/* Start New Project Form */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h3 className="text-md font-bold text-slate-800 mb-3">Initiate a New Study Project</h3>
        <form onSubmit={handleSubmit} className="flex flex-col md:flex-row gap-3">
          <input
            type="text"
            value={newTopic}
            onChange={(e) => setNewTopic(e.target.value)}
            placeholder="e.g. React server components, Quantum computing basics, Ancient Roman history..."
            className="flex-1 px-4 py-2.5 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base md:text-sm"
            disabled={isLoading}
          />
          <button
            type="submit"
            disabled={isLoading || !newTopic.trim()}
            className="flex items-center justify-center space-x-1.5 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-semibold rounded-lg text-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Start Project</span>
          </button>
        </form>
      </div>

      {/* Project Listings */}
      <div className="space-y-4">
        <h3 className="text-md font-bold text-slate-800">Your Active Study Projects</h3>
        {isLoading && projects.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto"></div>
            <p className="text-slate-500 text-sm mt-3">Connecting to database...</p>
          </div>
        ) : projects.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border border-slate-200 border-dashed">
            <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-700 font-medium">No study projects active yet</p>
            <p className="text-slate-500 text-xs mt-1">Submit a topic above to generate your first learning path!</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {projects.map((project) => {
              // Calculate completion fraction
              const totalChapters = project.curriculum?.length || 0;
              const completedChapters = project.curriculum?.filter(c => c.status === 'completed').length || 0;
              const percent = totalChapters > 0 ? Math.round((completedChapters / totalChapters) * 100) : 0;

              return (
                <div
                  key={project.id}
                  className="bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between overflow-hidden"
                >
                  <div className="p-5 space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-bold text-slate-800 text-lg leading-tight line-clamp-2">
                        {project.topic}
                      </h4>
                      {getStatusBadge(project.status)}
                    </div>

                    {/* Progress details */}
                    {project.status !== 'defining' && (
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs font-semibold text-slate-500">
                          <span>Chapters completed</span>
                          <span>{completedChapters}/{totalChapters} ({percent}%)</span>
                        </div>
                        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                          <div
                            className="bg-blue-500 h-full transition-all duration-500"
                            style={{ width: `${percent}%` }}
                          ></div>
                        </div>
                      </div>
                    )}

                    {project.status === 'defining' && (
                      <p className="text-xs text-amber-600 bg-amber-50/50 p-2 rounded border border-amber-100">
                        Scoping conversation in progress. Click resume to generate your roadmap.
                      </p>
                    )}
                  </div>

                  <div className="flex border-t border-slate-100 bg-slate-50/50 p-3 items-center justify-between">
                    <span className="text-slate-400 text-xs">
                      Active {new Date(project.lastActiveDate || project.createdDate).toLocaleDateString()}
                    </span>

                    <div className="flex items-center space-x-2">
                      {project.status === 'defining' && (
                        <button
                          onClick={() => {
                            if (window.confirm(`Are you absolutely sure you want to permanently delete the study project "${project.topic}"? This action cannot be undone.`)) {
                              onDeleteProject(project.id);
                            }
                          }}
                          className="flex items-center justify-center p-1.5 bg-white border border-slate-200 hover:border-red-500 hover:bg-red-50 text-slate-500 hover:text-red-600 rounded-lg transition-colors"
                          title="Delete Project"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        onClick={() => onSelectProject(project)}
                        className="flex items-center space-x-1 px-3 py-1.5 bg-white border border-slate-200 hover:border-blue-500 text-blue-600 hover:bg-blue-50 rounded-lg text-xs font-semibold transition-colors"
                      >
                        <span>{project.status === 'defining' ? 'Resume' : 'View'}</span>
                      </button>

                      {project.status !== 'defining' && (
                        (() => {
                          const continueSubtopic = project.curriculum?.find(c => c.status === 'available');
                          if (!continueSubtopic) return null;
                          return (
                            <button
                              onClick={() => onContinueProject(project, continueSubtopic)}
                              className="flex items-center space-x-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-colors"
                            >
                              <span>Continue</span>
                              <Play className="w-3 h-3 fill-current" />
                            </button>
                          );
                        })()
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default ResearchDashboard;
