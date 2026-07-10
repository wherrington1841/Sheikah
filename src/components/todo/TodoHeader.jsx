import React from 'react'
import { Link } from 'react-router-dom'
import {
  Plus,
  Settings,
  ZoomIn,
  ZoomOut,
  ChevronDown,
  ListFilter,
  X
} from 'lucide-react'

function TodoHeader({
  loading,
  filterDate,
  onClearDateFilter,
  assigneeFilter,
  setAssigneeFilter,
  viewFilter,
  setViewFilter,
  isViewDropdownOpen,
  setIsViewDropdownOpen,
  isLargeUI,
  onToggleLargeUI,
  onOpenCreateModal,
  onOpenFilterModal,
  currentTodosCount,
  futureTodosCount,
  pastTodosCount
}) {
  return (
    <>
      {/* ── Mobile sticky header ─────────────────────────────────────────────── */}
      <header className="md:hidden sticky top-0 bg-slate-50/95 backdrop-blur-md z-30 flex flex-col safe-top -mt-3 border-b border-slate-200 flex-shrink-0 relative">
        <div className="flex flex-row items-center justify-between px-3 py-2">
          {/* Left: Back & Filter */}
          <div className="flex items-center space-x-1.5 z-10">
            <Link
              to="/"
              className="text-slate-500 hover:text-slate-800 transition-colors text-sm font-semibold border border-slate-200 px-3 py-1.5 rounded-lg bg-white shadow-sm flex items-center justify-center"
              title="Back"
            >
              &larr;
            </Link>
            <button
              onClick={onOpenFilterModal}
              className={`flex items-center justify-center p-2 border rounded-lg transition-all shadow-sm ${
                assigneeFilter !== 'all' || viewFilter !== 'current' || filterDate
                  ? 'border-blue-200 bg-blue-50 text-blue-600 hover:bg-blue-100 hover:border-blue-300'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:border-slate-300'
              }`}
              title="Filter Tasks"
            >
              <ListFilter className="w-4 h-4" />
            </button>
          </div>

          {/* Center: Title */}
          <div className="flex items-center space-x-2 absolute left-1/2 transform -translate-x-1/2">
            <h1 className="text-lg font-bold text-slate-800 tracking-tight whitespace-nowrap flex items-center gap-1.5">
              Todo
              {loading && (
                <span className="inline-block w-1.5 h-1.5 bg-blue-500 rounded-full animate-ping" />
              )}
            </h1>
          </div>

          {/* Right: Add Task & Settings */}
          <div className="flex items-center space-x-1.5 z-10">
            <button
              onClick={onOpenCreateModal}
              className="flex items-center justify-center p-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg shadow-sm transition-colors"
              title="Add Task"
            >
              <Plus className="w-4 h-4" />
            </button>
            <Link
              to="/todo/settings"
              className="flex items-center justify-center p-2 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 transition-all shadow-sm"
              title="Settings"
            >
              <Settings className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* ── Desktop header (md+) ─────────────────────────────────────────────── */}
      <header className="hidden md:flex w-full flex-row justify-between items-center px-4 pt-4 pb-3 border-b border-slate-200 bg-slate-50 gap-4 flex-none sticky top-0 z-30 shadow-sm">
        {/* Left Section: Back & Assignee Selector Segmented Control */}
        <div className="flex items-center gap-3 z-10">
          <Link
            to="/"
            className="text-slate-500 hover:text-slate-800 transition-colors text-sm font-semibold border border-slate-200 px-3 py-1.5 rounded-lg bg-white shadow-sm flex items-center justify-center"
          >
            &larr;
          </Link>
          
          <div className="flex items-center bg-white border border-slate-200 p-1 rounded-lg shadow-sm gap-1">
            {['all', 'Will', 'Jonathon'].map((filter) => (
              <button
                key={filter}
                onClick={() => setAssigneeFilter(filter)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  assigneeFilter === filter
                    ? 'bg-blue-50 text-blue-700 border border-blue-100 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50 border border-transparent'
                }`}
              >
                {filter === 'all' ? 'All' : filter}
              </button>
            ))}
          </div>
        </div>

        {/* Center Section: Title centered absolutely */}
        <div className="absolute left-1/2 transform -translate-x-1/2 flex items-center gap-2 z-10">
          <h1 className="text-lg font-bold text-slate-800 tracking-tight whitespace-nowrap">
            Todo
          </h1>
          {filterDate && (
            <span className="flex items-center gap-1.5 px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200/60 rounded-full text-[10px] font-bold shadow-sm">
              <span>📅 {new Date(filterDate + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
              <button
                onClick={onClearDateFilter}
                className="hover:bg-blue-100 rounded p-0.5 transition-colors"
                title="Clear date filter"
              >
                <X className="w-3 h-3 text-blue-600" />
              </button>
            </span>
          )}
        </div>

        {/* Right Section: View Selector, Zoom, Settings and Add Task */}
        <div className="flex items-center gap-3 z-10">
          {/* View Filter Dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsViewDropdownOpen(!isViewDropdownOpen)}
              className="flex items-center justify-between gap-2 px-3 py-2 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 hover:text-slate-800 transition-all shadow-sm"
            >
              <span>
                {viewFilter === 'current' ? 'Current' : viewFilter === 'future' ? 'Future' : 'Past'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 stroke-[2.5px]" />
            </button>
            {isViewDropdownOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsViewDropdownOpen(false)} />
                <div className="absolute right-0 mt-1.5 w-36 bg-white border border-slate-200 rounded-xl shadow-lg py-1 z-50 animate-in fade-in slide-in-from-top-1 duration-100">
                  {[
                    { id: 'current', label: 'Current', count: currentTodosCount },
                    { id: 'future', label: 'Future' },
                    { id: 'past', label: 'Past' }
                  ].map((option) => (
                    <button
                      key={option.id}
                      onClick={() => {
                        setViewFilter(option.id)
                        setIsViewDropdownOpen(false)
                      }}
                      className={`w-full text-left px-3 py-2 text-xs font-semibold transition-colors flex items-center justify-between ${
                        viewFilter === option.id
                          ? 'bg-blue-50 text-blue-700'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-800'
                      }`}
                    >
                      <span>{option.label}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <button
            onClick={onToggleLargeUI}
            title={isLargeUI ? "Disable Large UI" : "Enable Large UI"}
            className={`flex items-center justify-center p-2 border rounded-lg transition-all shadow-sm ${
              isLargeUI 
                ? 'border-blue-200 bg-blue-50 hover:bg-blue-100 hover:border-blue-300' 
                : 'border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300'
            }`}
          >
            {isLargeUI ? (
              <ZoomIn className="w-4 h-4 text-blue-600" strokeWidth={2.5} />
            ) : (
              <ZoomOut className="w-4 h-4 text-slate-400" strokeWidth={1.5} />
            )}
          </button>

          <Link
            to="/todo/settings"
            className="flex items-center justify-center p-2 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 transition-all shadow-sm"
          >
            <Settings className="w-4 h-4" />
          </Link>

          <button
            onClick={onOpenCreateModal}
            className="flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg shadow-sm transition-colors text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Add Task</span>
          </button>
        </div>
      </header>
    </>
  )
}

export default TodoHeader
