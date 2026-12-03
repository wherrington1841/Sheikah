import { useState, useEffect, useCallback, useRef } from 'react';
import { AlertCircle, Info, Database } from 'lucide-react';

// Sub-components
import ResearchDashboard from '../components/research/ResearchDashboard';
import DefineChat from '../components/research/DefineChat';
import ProjectDetail from '../components/research/ProjectDetail';
import LearnChat from '../components/research/LearnChat';
import QuizTaker from '../components/research/QuizTaker';
import SettingsModal from '../components/research/SettingsModal';
import ProjectSettingsModal from '../components/research/ProjectSettingsModal';

// Storage API
import {
  getProjects,
  saveProject,
  deleteProject
} from '../utils/researchStorage';

function ResearchApp() {
  const [projects, setProjects] = useState([]);
  const [activeProject, setActiveProject] = useState(null);
  const [activeSubtopic, setActiveSubtopic] = useState(null);
  const [isReviewOnly, setIsReviewOnly] = useState(false);

  // Navigation: 'dashboard' | 'define' | 'project' | 'learn' | 'quiz'
  const [currentView, setCurrentView] = useState('dashboard');

  // Settings & Status
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isProjectSettingsOpen, setIsProjectSettingsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  // Fallback to localStorage if Google Sheets are not set up on the backend
  const [isFallbackMode, setIsFallbackMode] = useState(false);

  // Ref to track pending save promises to avoid race conditions on sync
  const pendingSaveRef = useRef(Promise.resolve());

  // Local storage CRUD fallback functions
  const getLocalProjects = () => {
    try {
      const data = localStorage.getItem('local_research_projects');
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.error('Failed to read local projects:', e);
      return [];
    }
  };

  const saveLocalProject = (project) => {
    try {
      const localList = getLocalProjects();
      const idx = localList.findIndex(p => p.id === project.id);
      if (idx !== -1) {
        localList[idx] = project;
      } else {
        localList.push(project);
      }
      localStorage.setItem('local_research_projects', JSON.stringify(localList));
      return project;
    } catch (e) {
      console.error('Failed to save local project:', e);
      return project;
    }
  };

  const deleteLocalProject = (id) => {
    try {
      const localList = getLocalProjects();
      const filtered = localList.filter(p => p.id !== id);
      localStorage.setItem('local_research_projects', JSON.stringify(filtered));
      return true;
    } catch (e) {
      console.error('Failed to delete local project:', e);
      return false;
    }
  };

  // Sync projects list from Sheets DB or localStorage fallback
  const syncProjects = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    setError('');

    try {
      // Wait for any pending saves to finish before fetching
      await pendingSaveRef.current;
      const remoteProjects = await getProjects();
      setProjects(remoteProjects);
      setIsFallbackMode(false);
    } catch (err) {
      // Catch sheets database configuration error and fallback to localStorage
      if (err.message?.includes('Sheets DB not configured') || err.message?.includes('environment variables')) {
        console.warn('Sheets DB is not configured. Falling back to local storage.');
        setIsFallbackMode(true);
        setProjects(getLocalProjects());
      } else {
        setError(err.message || 'Failed to load projects from Sheets API.');
      }
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  // Set theme on mount and clean up on unmount
  useEffect(() => {
    document.documentElement.classList.add('theme-research');
    return () => {
      document.documentElement.classList.remove('theme-research');
    };
  }, []);

  // Fetch projects on mount
  useEffect(() => {
    syncProjects();
  }, [syncProjects]);



  // Create new research project
  const handleStartNewProject = async (topic) => {
    setIsLoading(true);
    setError('');

    const newProj = {
      id: `proj_${Date.now()}`,
      topic,
      status: 'defining',
      createdDate: new Date().toISOString(),
      lastActiveDate: new Date().toISOString(),
      messages: [],
      curriculum: []
    };

    try {
      if (isFallbackMode) {
        saveLocalProject(newProj);
        setProjects(getLocalProjects());
        setActiveProject(newProj);
        setCurrentView('define');
      } else {
        const saved = await saveProject(newProj);
        setProjects(prev => [saved, ...prev]);
        setActiveProject(saved);
        setCurrentView('define');
      }
    } catch (err) {
      setError(err.message || 'Failed to create new project.');
    } finally {
      setIsLoading(false);
    }
  };

  // Update a project (persists to backend or localStorage)
  const handleUpdateProject = async (updatedProject) => {
    // Keep local React state fast
    setProjects(prev => prev.map(p => p.id === updatedProject.id ? updatedProject : p));
    if (activeProject && activeProject.id === updatedProject.id) {
      setActiveProject(updatedProject);
      if (activeSubtopic) {
        const updatedSub = updatedProject.curriculum?.find(ch => ch.id === activeSubtopic.id);
        if (updatedSub) {
          setActiveSubtopic(updatedSub);
        }
      }
    }

    const saveOperation = async () => {
      try {
        if (isFallbackMode) {
          saveLocalProject(updatedProject);
        } else {
          await saveProject(updatedProject);
        }
      } catch (err) {
        console.error('Error auto-saving project data:', err);
        setError(err.message || 'Failed to auto-save project progress to database.');
      }
    };

    const promise = saveOperation();
    pendingSaveRef.current = promise;
    return promise;
  };

  // Curriculum generation callback
  const handleCurriculumGenerated = async (completedProject) => {
    setActiveProject(completedProject);
    setCurrentView('project');
    await handleUpdateProject(completedProject);
  };

  // Delete a project
  const handleDeleteProject = async (id) => {
    setIsLoading(true);
    try {
      if (isFallbackMode) {
        deleteLocalProject(id);
        setProjects(getLocalProjects());
      } else {
        const success = await deleteProject(id);
        if (success) {
          setProjects(prev => prev.filter(p => p.id !== id));
        }
      }
      if (activeProject?.id === id) {
        setActiveProject(null);
        setCurrentView('dashboard');
      }
    } catch (err) {
      setError(err.message || 'Failed to delete project.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleImportProjects = async (importedProjects) => {
    if (!Array.isArray(importedProjects)) {
      throw new Error('Imported data must be an array of projects.');
    }

    setIsLoading(true);
    setError('');
    try {
      if (isFallbackMode) {
        const localList = getLocalProjects();
        const merged = [...localList];

        for (const proj of importedProjects) {
          const idx = merged.findIndex(p => p.id === proj.id);
          if (idx !== -1) {
            merged[idx] = proj;
          } else {
            merged.push(proj);
          }
        }
        localStorage.setItem('local_research_projects', JSON.stringify(merged));
        setProjects(merged);
      } else {
        const updatedList = [...projects];
        for (const proj of importedProjects) {
          const saved = await saveProject(proj);
          const idx = updatedList.findIndex(p => p.id === saved.id);
          if (idx !== -1) {
            updatedList[idx] = saved;
          } else {
            updatedList.unshift(saved);
          }
        }
        setProjects(updatedList);
      }
    } catch (err) {
      setError(err.message || 'Failed to import projects.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className={`bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans flex flex-col ${(currentView === 'learn' || currentView === 'define')
      ? 'h-screen md:min-h-screen overflow-hidden'
      : 'min-h-screen'
      }`}>
      {/* Main Container */}
      <main className={`flex-1 w-full mx-auto min-h-0 ${(currentView === 'learn' || currentView === 'define')
        ? 'max-w-6xl px-0 py-0 md:px-6 md:pt-2 md:pb-6 flex flex-col overflow-hidden'
        : 'max-w-6xl px-4 md:px-6 pt-4 md:pt-3 pb-8'
        }`}>


        {/* Error Callouts */}
        {error && (
          <div className="mb-6 mx-4 md:mx-0 flex items-center space-x-2 text-sm text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl p-4">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Local Persistence Fallback Banner */}
        {isFallbackMode && (
          <div className="mb-6 mx-4 md:mx-0 flex items-start space-x-3 text-xs md:text-sm text-amber-800 dark:text-amber-300 bg-amber-50/50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl p-4">
            <Database className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Local Storage Persistence Fallback</p>
              <p className="text-amber-700 dark:text-amber-400/90 mt-0.5 leading-relaxed">
                Google Sheets integration parameters (GOOGLE_SHEETS_ID, etc.) are missing on the server.
                Data is currently saved directly inside your browser's local storage so you can experiment freely.
              </p>
            </div>
          </div>
        )}

        {/* View Swapper Controller */}
        {currentView === 'dashboard' && (
          <ResearchDashboard
            projects={projects}
            onSelectProject={(project) => {
              setActiveProject(project);
              if (project.status === 'defining') {
                setCurrentView('define');
              } else {
                setCurrentView('project');
              }
            }}
            onStartNewProject={handleStartNewProject}
            onDeleteProject={handleDeleteProject}
            onOpenSettings={() => setIsSettingsOpen(true)}
            isLoading={isLoading}
            onContinueProject={(project, subtopic) => {
              setActiveProject(project);
              setActiveSubtopic(subtopic);
              setCurrentView('learn');
            }}
          />
        )}

        {currentView === 'define' && activeProject && (
          <DefineChat
            project={activeProject}
            onBack={() => {
              setActiveProject(null);
              setCurrentView('dashboard');
            }}
            onCurriculumGenerated={handleCurriculumGenerated}
            onUpdateProject={handleUpdateProject}
          />
        )}

        {currentView === 'project' && activeProject && (
          <ProjectDetail
            project={activeProject}
            onBack={() => {
              setActiveProject(null);
              setCurrentView('dashboard');
            }}
            onStartLearn={(subtopic) => {
              setActiveSubtopic(subtopic);
              setCurrentView('learn');
            }}
            onStartQuiz={(subtopic) => {
              setActiveSubtopic(subtopic);
              setIsReviewOnly(false);
              setCurrentView('quiz');
            }}
            onReviewQuiz={(subtopic) => {
              setActiveSubtopic(subtopic);
              setIsReviewOnly(true);
              setCurrentView('quiz');
            }}
            onUpdateProject={handleUpdateProject}
            onOpenSettings={() => setIsProjectSettingsOpen(true)}
          />
        )}

        {currentView === 'learn' && activeProject && activeSubtopic && (
          <LearnChat
            project={activeProject}
            subtopic={activeSubtopic}
            onBack={() => {
              // Reload project detail
              setCurrentView('project');
            }}
            onStartQuiz={() => {
              setIsReviewOnly(false);
              setCurrentView('quiz');
            }}
            onUpdateProject={handleUpdateProject}
          />
        )}

        {currentView === 'quiz' && activeProject && activeSubtopic && (
          <QuizTaker
            project={activeProject}
            subtopic={activeSubtopic}
            onBack={() => {
              setCurrentView('project');
            }}
            onUpdateProject={handleUpdateProject}
            isReviewOnly={isReviewOnly}
          />
        )}

      </main>



      {/* settings modal overlay */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        projects={projects}
        onImportProjects={handleImportProjects}
        isLoading={isLoading}
      />

      {/* project settings modal overlay */}
      <ProjectSettingsModal
        isOpen={isProjectSettingsOpen}
        onClose={() => setIsProjectSettingsOpen(false)}
        project={activeProject}
        onUpdateProject={handleUpdateProject}
        onDeleteProject={handleDeleteProject}
      />
    </div>
  );
}

export default ResearchApp;
