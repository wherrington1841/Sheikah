import { useState } from 'react';
import { X, Settings, Download, Upload, Sliders } from 'lucide-react';

function SettingsModal({ isOpen, onClose, projects = [], onImportProjects, isLoading }) {
  const [quizSize, setQuizSize] = useState(() => {
    return parseInt(localStorage.getItem('research_quiz_size') || '5', 10);
  });
  const [importing, setImporting] = useState(false);

  if (!isOpen) return null;

  const handleQuizSizeChange = (e) => {
    const value = parseInt(e.target.value, 10);
    setQuizSize(value);
    localStorage.setItem('research_quiz_size', value.toString());
  };

  const handleExport = () => {
    try {
      const dataStr = JSON.stringify(projects, null, 2);
      const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
      
      const exportFileDefaultName = `research_projects_backup_${new Date().toISOString().slice(0, 10)}.json`;
      
      const linkElement = document.createElement('a');
      linkElement.setAttribute('href', dataUri);
      linkElement.setAttribute('download', exportFileDefaultName);
      linkElement.click();
    } catch (err) {
      alert('Failed to export projects: ' + err.message);
    }
  };

  const handleFileChange = (e) => {
    const fileReader = new FileReader();
    const file = e.target.files[0];
    if (!file) return;

    setImporting(true);
    fileReader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target.result);
        if (!Array.isArray(parsed)) {
          alert('Invalid backup file. Must be a JSON array of projects.');
          setImporting(false);
          return;
        }
        await onImportProjects(parsed);
        alert('Projects successfully imported!');
      } catch (err) {
        alert('Failed to parse file: ' + err.message);
      } finally {
        setImporting(false);
        // Reset file input
        e.target.value = '';
      }
    };
    fileReader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70 backdrop-blur-sm p-4 animate-fade-in">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden transform transition-all duration-300 scale-100">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center space-x-2 font-semibold text-slate-800 dark:text-slate-100">
            <Settings className="w-5 h-5 text-blue-500 animate-spin-slow" />
            <span>Research Workspace Settings</span>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">

          {/* Quiz Configuration */}
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-2">
              <Sliders className="w-4 h-4 text-blue-500" />
              <span>Evaluation Quiz Size</span>
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Choose the default number of questions generated to evaluate your understanding of a subtopic.
            </p>
            <div className="grid grid-cols-3 gap-2 pt-1">
              {[3, 5, 10].map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => handleQuizSizeChange({ target: { value: size } })}
                  className={`py-2 px-3 text-sm font-medium rounded-lg border transition-all ${
                    quizSize === size
                      ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-500 text-blue-700 dark:text-blue-400 shadow-sm'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100'
                  }`}
                >
                  {size} Questions
                </button>
              ))}
            </div>
          </div>

          <hr className="border-slate-100 dark:border-slate-800" />

          {/* Data Backup & Restore */}
          <div className="space-y-4">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-2">
              <Download className="w-4 h-4 text-emerald-500" />
              <span>Data Backup & Restore</span>
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Export all your current research projects to a file, or restore them from a previous backup.
            </p>
            
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={handleExport}
                className="flex items-center justify-center space-x-2 px-3 py-2.5 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-200 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-sm font-medium transition-all shadow-sm"
              >
                <Download className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <span>Export Backup</span>
              </button>

              <label className="flex items-center justify-center space-x-2 px-3 py-2.5 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-200 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-sm font-medium transition-all shadow-sm cursor-pointer">
                <Upload className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <span>{importing || isLoading ? 'Importing...' : 'Import Backup'}</span>
                <input
                  type="file"
                  accept=".json"
                  onChange={handleFileChange}
                  disabled={importing || isLoading}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <hr className="border-slate-100 dark:border-slate-800" />

          {/* Footer */}
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg shadow-sm transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SettingsModal;
