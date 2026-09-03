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
  Star,
  Settings,
  User
} from 'lucide-react'
import { getLocalDateString } from '../utils/todoHelpers'
import { useUser } from '../context/UserContext'
import UserLoginModal from '../components/common/UserLoginModal'

function PortalPage() {
  const { currentUser, isAuthenticated, logout } = useUser()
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
      color: 'bg-indigo-50 text-indigo-600 border-indigo-200 hover:bg-indigo-100/50',
      badge: todoBadgeCount !== null && todoBadgeCount > 0 ? todoBadgeCount : null,
      badgeColor: 'bg-rose-500 text-white'
    },
    {
      to: '/budget',
      title: 'Budget',
      icon: Wallet,
      color: 'bg-emerald-50 text-emerald-600 border-emerald-200 hover:bg-emerald-100/50',
      badge: budgetBadgeCount !== null && budgetBadgeCount > 0 ? budgetBadgeCount : null,
      badgeColor: 'bg-emerald-600 text-white'
    },
    {
      to: '/shopping',
      title: 'Shopping List',
      icon: ShoppingBag,
      color: 'bg-blue-50 text-blue-600 border-blue-200 hover:bg-blue-100/50',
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
      color: 'text-amber-600 bg-amber-50 border-amber-200'
    },
    {
      to: '/calendar',
      title: 'Calendar',
      icon: CalendarIcon,
      color: 'text-cyan-600 bg-cyan-50 border-cyan-200'
    },
    {
      to: '/journal',
      title: 'Voice Journal',
      icon: Mic,
      color: 'text-purple-600 bg-purple-50 border-purple-200'
    },
    {
      to: '/stremio',
      title: 'Show Shuffler',
      icon: Tv,
      color: 'text-violet-600 bg-violet-50 border-violet-200'
    }
  ]

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col items-center justify-start py-8 px-4 sm:px-6">
      <UserLoginModal
        isOpen={isUserModalOpen}
        onClose={() => setIsUserModalOpen(false)}
      />

      <div className="max-w-3xl w-full space-y-8">
        {/* Header */}
        <div className="border-b border-slate-200 pb-5 flex items-center justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Sheikah Portal
            </h1>
            <p className="text-xs text-slate-400 font-medium mt-0.5">
              {new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {/* User Profile Login / Switch Button */}
            {currentUser ? (
              <button
                onClick={() => setIsUserModalOpen(true)}
                title="Switch User Profile or Manage Account"
                className="p-1.5 pr-3 rounded-full bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300 shadow-sm transition-all flex items-center gap-2 text-xs font-semibold cursor-pointer"
              >
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold shadow-sm"
                  style={{ backgroundColor: currentUser.color || '#6366f1' }}
                >
                  {currentUser.avatar || currentUser.name.charAt(0).toUpperCase()}
                </div>
                <span>{currentUser.name}</span>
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

            <Link
              to="/control"
              title="Control Panel / Settings"
              className="p-2.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100 hover:border-slate-300 shadow-sm transition-all flex items-center gap-2 text-xs font-semibold"
            >
              <Settings className="w-4 h-4" />
              <span className="hidden sm:inline">Control Panel</span>
            </Link>
          </div>
        </div>

        {/* Favorites Section (Main 3 Side-by-Side on One Row) */}
        <div>
          <div className="flex items-center gap-1.5 mb-3">
            <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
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
                  className="group relative bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm hover:shadow-md hover:border-slate-300 transition-all duration-200 flex flex-col items-center justify-center text-center"
                >
                  {/* Badge floating on top right of button */}
                  {app.badge !== null && (
                    <span className={`absolute -top-2 -right-2 text-xs font-bold px-2 py-0.5 rounded-full ${app.badgeColor} shadow-md border-2 border-white min-w-[22px] text-center`}>
                      {app.badge}
                    </span>
                  )}
                  <div className={`p-3 rounded-xl border mb-3 ${app.color} transition-colors`}>
                    <IconComp className="w-6 h-6 sm:w-7 sm:h-7" />
                  </div>
                  <h3 className="text-xs sm:text-sm font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors">
                    {app.title}
                  </h3>
                </Link>
              )
            })}
          </div>
        </div>

        {/* Secondary Applications */}
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
            More Apps
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            {secondaryApps.map((app) => {
              const IconComp = app.icon
              return (
                <Link
                  key={app.to}
                  to={app.to}
                  className="group bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm hover:shadow-md hover:border-slate-300 transition-all duration-200 flex flex-col items-center justify-center text-center"
                >
                  <div className={`p-2.5 rounded-lg border mb-2 shrink-0 ${app.color}`}>
                    <IconComp className="w-5 h-5" />
                  </div>
                  <h3 className="text-xs font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors truncate w-full">
                    {app.title}
                  </h3>
                </Link>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

export default PortalPage
