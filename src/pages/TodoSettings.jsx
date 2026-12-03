import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, RotateCcw, Bell, ExternalLink } from 'lucide-react'
import { useInactivityRedirect } from '../hooks/useInactivityRedirect'
import ColorPicker from '../components/common/ColorPicker'

function TodoSettings() {
  useInactivityRedirect()
  const [unassignedColor, setUnassignedColor] = useState('#10b981')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    document.documentElement.classList.add('theme-research')
    const savedUnassigned = localStorage.getItem('todo-color-unassigned')
    if (savedUnassigned) setUnassignedColor(savedUnassigned)
    return () => {
      document.documentElement.classList.remove('theme-research')
    }
  }, [])

  const handleUnassignedColorChange = (newColor) => {
    setUnassignedColor(newColor)
    localStorage.setItem('todo-color-unassigned', newColor)
    setSaved(true)
  }

  const handleReset = () => {
    if (confirm('Reset unassigned color to default?')) {
      setUnassignedColor('#10b981')
      localStorage.removeItem('todo-color-unassigned')
      setSaved(true)
    }
  }

  useEffect(() => {
    if (saved) {
      const timer = setTimeout(() => setSaved(false), 2000)
      return () => clearTimeout(timer)
    }
  }, [saved])

  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 min-h-screen flex flex-col px-4 md:px-6 pt-0 pb-20 font-sans">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-md flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 mb-6 safe-top">
        <div className="flex items-center space-x-3">
          <Link
            to="/todo"
            className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/50 dark:hover:bg-slate-800 rounded-lg transition-colors"
            title="Back to Tasks"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-xl md:text-2xl font-bold text-slate-950 dark:text-slate-100 tracking-tight">
            Todo Settings
          </h1>
        </div>
      </header>

      {/* Settings Form Container */}
      <main className="max-w-2xl w-full mx-auto space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Assignee Colors
            </h2>
            <button
              type="button"
              onClick={handleReset}
              className="flex items-center space-x-1.5 px-3 py-1.5 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Defaults</span>
            </button>
          </div>

          {saved && (
            <div className="bg-green-50 dark:bg-green-500/10 border border-green-200 dark:border-green-500/30 text-green-700 dark:text-green-400 px-4 py-3 rounded-lg text-sm font-medium animate-fadeIn">
              Settings successfully saved!
            </div>
          )}

          <div className="space-y-4">
            <ColorPicker
              label="Unassigned Tasks"
              color={unassignedColor}
              onChange={handleUnassignedColorChange}
              variant="inline"
            />
          </div>
        </div>

        {/* Link to Control Panel Notifications */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm flex items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 p-2.5 rounded-xl">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Push Notifications & Reminders</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Configure device alerts, task due-times, and daily digests in the Control Panel.</p>
            </div>
          </div>
          <Link
            to="/control"
            className="flex items-center space-x-1.5 px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold transition-colors flex-shrink-0"
          >
            <span>Control Panel</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </main>
    </div>
  )
}

export default TodoSettings
