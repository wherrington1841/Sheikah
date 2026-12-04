import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  Wallet,
  CheckSquare,
  ShoppingBag,
  BookOpen,
  Calendar as CalendarIcon,
  Mic,
  Sliders,
  Tv,
  Film,
  Star,
  Settings,
  User,
  Sun,
  Moon
} from 'lucide-react'
import { getLocalDateString } from '../utils/todoHelpers'
import { useUser } from '../context/UserContext'
import { useTheme } from '../context/ThemeContext'
import UserLoginModal from '../components/common/UserLoginModal'
import Header from '../components/common/Header'

function PortalPage() {
  const { currentUser, isAuthenticated, logout } = useUser()
  const { isDark, toggleTheme } = useTheme()
  const [todoBadgeCount, setTodoBadgeCount] = useState(null)
  const [shoppingBadgeCount, setShoppingBadgeCount] = useState(null)
  const [budgetBadgeCount, setBudgetBadgeCount] = useState(null)
  const [isUserModalOpen, setIsUserModalOpen] = useState(false)

  // Sync login modal state with authentication status
  useEffect(() => {
    if (!isAuthenticated || !currentUser) {
      setIsUserModalOpen(true)
    } else {
      setIsUserModalOpen(false)
    }
  }, [isAuthenticated, currentUser])

  useEffect(() => {
    if (!currentUser) return

    // Fetch Todo badge count (due today or overdue)
    fetch('/todo-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'get-todos' })
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.todos)) {
          const today = getLocalDateString()
          const dueCount = data.todos.filter((t) => {
            if (t.tags?.includes('Flexible')) return false
            if (t.completed_at) return false
            if (!t.due_date) return false
            const isAssignedToUserOrUnassigned = !t.assigned_to || t.assigned_to === currentUser.id
            if (!isAssignedToUserOrUnassigned) return false
            return t.due_date <= today
          }).length
          setTodoBadgeCount(dueCount)
        }
      })
      .catch(() => { })

    // Fetch Shopping List badge count (active items)
    fetch('/api/shopping-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'get-items' })
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.activeItems)) {
          setShoppingBadgeCount(data.activeItems.length)
        }
      })
      .catch(() => { })

    // Fetch Budget unreviewed transactions count for active user
    fetch(`/budget-api?limit=1&reviewed=false&userId=${encodeURIComponent(currentUser.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.unreviewedCount === 'number') {
          setBudgetBadgeCount(data.unreviewedCount)
        } else if (data && typeof data.total === 'number') {
          setBudgetBadgeCount(data.total)
        }
      })
      .catch(() => { })
  }, [currentUser])

  // Pinned Favorites (Top 3 Apps) - Render side-by-side on one row
  const favorites = [
    {
      to: '/todo',
      title: 'Todo Manager',
      icon: CheckSquare,
      color: 'bg-indigo-50 text-indigo-600 border-indigo-200 hover:bg-indigo-100/50 dark:bg-indigo-500/15 dark:text-indigo-400 dark:border-indigo-500/30 dark:hover:bg-indigo-500/20',
      badge: todoBadgeCount !== null && todoBadgeCount > 0 ? todoBadgeCount : null,
      badgeColor: 'bg-rose-500 text-white'
    },
    {
      to: '/budget',
      title: 'Budget',
      icon: Wallet,
      color: 'bg-emerald-50 text-emerald-600 border-emerald-200 hover:bg-emerald-100/50 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30 dark:hover:bg-emerald-500/20',
      badge: budgetBadgeCount !== null && budgetBadgeCount > 0 ? budgetBadgeCount : null,
      badgeColor: 'bg-emerald-600 text-white'
    },
    {
      to: '/shopping',
      title: 'Shopping List',
      icon: ShoppingBag,
      color: 'bg-blue-50 text-blue-600 border-blue-200 hover:bg-blue-100/50 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/30 dark:hover:bg-blue-500/20',
      badge: shoppingBadgeCount !== null && shoppingBadgeCount > 0 ? shoppingBadgeCount : null,
      badgeColor: 'bg-blue-600 text-white'
    }
  ]

  // Secondary Applications
  const secondaryApps = [
    {
      to: '/research',
      title: 'Research Assistant',
      icon: BookOpen,
      color: 'text-amber-600 bg-amber-50 border-amber-200 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30'
    },
    {
      to: '/calendar',
      title: 'Calendar',
      icon: CalendarIcon,
      color: 'text-cyan-600 bg-cyan-50 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-400 dark:border-cyan-500/30'
    },
    {
      to: '/journal',
      title: 'Voice Journal',
      icon: Mic,
      color: 'text-purple-600 bg-purple-50 border-purple-200 dark:bg-purple-500/15 dark:text-purple-400 dark:border-purple-500/30'
    },
    {
      to: '/stremio',
      title: 'Show Shuffler',
      icon: Tv,
      color: 'text-violet-600 bg-violet-50 border-violet-200 dark:bg-violet-500/15 dark:text-violet-400 dark:border-violet-500/30'
    },
    {
      to: '/media',
      title: 'Watchlist',
      icon: Film,
      color: 'text-rose-600 bg-rose-50 border-rose-200 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30'
    }
  ]

  const leftActions = (
    <div className="flex items-center gap-2.5">
      <Link
        to="/control"
        title="Control Panel / Settings"
        aria-label="Control Panel"
        className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600 shadow-sm transition-all flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        <Settings className="w-4 h-4" />
      </Link>

      <button
        type="button"
        onClick={toggleTheme}
        title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600 shadow-sm transition-all flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
      </button>
    </div>
  )

  const rightActions = (
    <div className="flex items-center gap-2">
      {/* User Profile Login / Switch Button */}
      {currentUser ? (
        <button
          onClick={() => setIsUserModalOpen(true)}
          title="Switch User Profile or Manage Account"
          className="flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white transition-all cursor-pointer group"
        >
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shadow-sm group-hover:scale-105 transition-transform"
            style={{ backgroundColor: currentUser.color || '#6366f1' }}
          >
            {currentUser.avatar || currentUser.name.charAt(0).toUpperCase()}
          </div>
          <span className="hidden sm:inline">{currentUser.name}</span>
        </button>
      ) : (
        <button
          onClick={() => setIsUserModalOpen(true)}
          className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5"
        >
          <User className="w-4 h-4" />
          <span>Log In</span>
        </button>
      )}
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex flex-col font-sans">
      <Header
        title="Sheikah Portal"
        subtitle={new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
        backTo={null}
        desktopLeft={leftActions}
        mobileLeft={leftActions}
        desktopRight={rightActions}
        mobileRight={rightActions}
      />

      <UserLoginModal
        isOpen={isUserModalOpen}
        onClose={() => setIsUserModalOpen(false)}
      />

      <main className="flex-1 max-w-3xl w-full mx-auto space-y-8 py-8 px-4 sm:px-6">

        {/* Favorites Section (Main 3 Side-by-Side on One Row) */}
        <div>
          <div className="flex items-center gap-1.5 mb-3">
            <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Primary Apps
            </h2>
          </div>
          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            {favorites.map((app) => {
              const IconComp = app.icon
              return (
                <Link
                  key={app.to}
                  to={app.to}
                  className="group relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-sm hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 transition-all duration-200 flex flex-col items-center justify-start text-center h-full"
                >
                  {/* Badge floating on top right of button */}
                  {app.badge !== null && (
                    <span className={`absolute -top-2 -right-2 text-xs font-bold px-2 py-0.5 rounded-full ${app.badgeColor} shadow-md border-2 border-white dark:border-slate-950 min-w-[22px] text-center`}>
                      {app.badge}
                    </span>
                  )}
                  <div className={`p-3 rounded-xl border mb-3 shrink-0 ${app.color} transition-colors`}>
                    <IconComp className="w-6 h-6 sm:w-7 sm:h-7" />
                  </div>
                  <div className="flex-1 flex items-center justify-center w-full">
                    <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors leading-tight">
                      {app.title}
                    </h3>
                  </div>
                </Link>
              )
            })}
          </div>
        </div>

        {/* Secondary Applications */}
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
            More Apps
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            {secondaryApps.map((app) => {
              const IconComp = app.icon
              return (
                <Link
                  key={app.to}
                  to={app.to}
                  className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-sm hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 transition-all duration-200 flex flex-col items-center justify-center text-center"
                >
                  <div className={`p-2.5 rounded-lg border mb-2 shrink-0 ${app.color}`}>
                    <IconComp className="w-5 h-5" />
                  </div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate w-full">
                    {app.title}
                  </h3>
                </Link>
              )
            })}
          </div>
        </div>
      </main>
    </div>
  )
}

export default PortalPage
