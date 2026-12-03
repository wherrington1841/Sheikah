import { useState, useEffect } from 'react';
import { X, Settings, Sliders, Trash2, RotateCcw, RefreshCw, Edit3 } from 'lucide-react';

function ProjectSettingsModal({ isOpen, onClose, project, onUpdateProject, onDeleteProject }) {
  const [topic, setTopic] = useState(project?.topic || '');
  const [quizSize, setQuizSize] = useState(() => {
    return project?.settings?.quizSize || ''; // Empty string means Inherit/Default
  });

  useEffect(() => {
    if (isOpen && project) {
      setTopic(project.topic || '');
      setQuizSize(project.settings?.quizSize || '');
    }
  }, [isOpen, project]);

  if (!isOpen || !project) return null;

  const handleSave = async (e) => {
    e.preventDefault();
    if (!topic.trim()) {
      alert("Project topic cannot be empty.");
      return;
    }

    try {
      const updatedProject = {
        ...project,
        topic: topic.trim(),
        settings: {
          ...project.settings,
          quizSize: quizSize === '' ? undefined : parseInt(quizSize, 10),
        }
      };
      await onUpdateProject(updatedProject);
      onClose();
    } catch (err) {
      alert("Failed to save settings: " + err.message);
    }
  };

  const handleResetProgress = async () => {
    if (!confirm("Are you sure you want to reset your study progress for this project? This will clear all quiz scores, completed checklists, and lock future chapters again. The study roadmap structure will remain intact.")) {
      return;
    }

    try {
      const resetCurriculum = project.curriculum?.map((chapter, index) => {
        const resetOutline = chapter.outline?.map(item => {
          if (typeof item === 'object' && item !== null) {
            return { ...item, completed: false };
          }
          return item;
        }) || [];

        return {
          ...chapter,
          status: index === 0 ? 'available' : 'locked',
          quiz: undefined,
          outline: resetOutline
        };
      }) || [];

      const updatedProject = {
        ...project,
        status: 'in_progress',
        curriculum: resetCurriculum,
        lastActiveDate: new Date().toISOString()
      };

      await onUpdateProject(updatedProject);
      alert("Project progress has been reset!");
      onClose();
    } catch (err) {
      alert("Failed to reset progress: " + err.message);
    }
  };

  const handleRescopeCurriculum = async () => {
    if (!confirm("Are you sure you want to re-scope this project? This will completely erase your current study roadmap, quiz scores, and all chat history for this project, returning you to the scoping interview phase.")) {
      return;
    }

    try {
      const updatedProject = {
        ...project,
        status: 'defining',
        curriculum: [],
        messages: [],
        lastActiveDate: new Date().toISOString()
      };

      await onUpdateProject(updatedProject);
      alert("Project curriculum reset. Navigating to scoping interview.");
      onClose();
    } catch (err) {
      alert("Failed to re-scope: " + err.message);
    }
  };

  const handleDelete = () => {
    if (confirm(`Are you absolutely sure you want to permanently delete the study project "${project.topic}"? This action cannot be undone.`)) {
      onDeleteProject(project.id);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70 backdrop-blur-sm p-4 animate-fade-in">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden transform transition-all duration-300 scale-100">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center space-x-2 font-semibold text-slate-800 dark:text-slate-100">
            <Settings className="w-5 h-5 text-blue-500 animate-spin-slow" />
            <span>Project Settings</span>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Container */}
        <form onSubmit={handleSave}>
          <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
            
            {/* Rename Project */}
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-2">
                <Edit3 className="w-4 h-4 text-blue-500" />
                <span>Project Name</span>
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Project topic..."
                className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                required
              />
            </div>

            <hr className="border-slate-100 dark:border-slate-800" />

            {/* Custom Project Quiz Size */}
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-2">
                <Sliders className="w-4 h-4 text-blue-500" />
                <span>Evaluation Quiz Size</span>
              </label>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Choose the number of questions to generate for this project.
              </p>
              <div className="grid grid-cols-4 gap-2 pt-1">
                {[
                  { value: '', label: 'Default' },
                  { value: '3', label: '3 Qs' },
                  { value: '5', label: '5 Qs' },
                  { value: '10', label: '10 Qs' }
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setQuizSize(option.value)}
                    className={`py-2 px-1 text-xs font-medium rounded-lg border transition-all ${
                      quizSize.toString() === option.value
                        ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-500 text-blue-700 dark:text-blue-400 shadow-sm'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <hr className="border-slate-100 dark:border-slate-800" />

            {/* Curriculum Actions */}
            <div className="space-y-3">
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Roadmap Controls
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleResetProgress}
                  className="flex items-center justify-center space-x-2 px-3 py-2 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-xs font-medium transition-all shadow-sm"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>Reset Progress</span>
                </button>

                <button
                  type="button"
                  onClick={handleRescopeCurriculum}
                  className="flex items-center justify-center space-x-2 px-3 py-2 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-xs font-medium transition-all shadow-sm"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>Re-scope</span>
                </button>
              </div>
            </div>

            <hr className="border-slate-100 dark:border-slate-800" />

            {/* Danger Zone */}
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-red-600 dark:text-red-400">
                Danger Zone
              </label>
              <button
                type="button"
                onClick={handleDelete}
                className="w-full flex items-center justify-center space-x-2 px-3 py-2.5 border border-red-200 dark:border-red-500/30 hover:border-red-300 dark:hover:border-red-500/50 text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 rounded-lg text-xs font-semibold transition-all shadow-sm"
              >
                <Trash2 className="w-4 h-4 text-red-600 dark:text-red-400" />
                <span>Delete This Project</span>
              </button>
            </div>

          </div>

          {/* Footer */}
          <div className="flex justify-end space-x-3 px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-medium rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg shadow-sm transition-colors"
            >
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default ProjectSettingsModal;
