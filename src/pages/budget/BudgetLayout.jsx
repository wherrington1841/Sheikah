import { useState, useEffect } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import Header from '../../components/common/Header'
import { BarChart3, List, Tags, Building2, RefreshCw } from 'lucide-react'
import { syncAllPlaidConnections } from '../../utils/plaidSync'
import { useUser } from '../../context/UserContext'

function BudgetLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const { currentUser, isAuthenticated } = useUser()
  const userId = currentUser?.id || ''

  const [loading, setLoading] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const [lastSyncResult, setLastSyncResult] = useState(null)

  const defaultCategories = [
    { id: 1, name: 'Food & Dining', type: 'expense', color: '#ef4444' },
    { id: 2, name: 'Transportation', type: 'expense', color: '#f97316' },
    { id: 3, name: 'Shopping', type: 'expense', color: '#eab308' },
    { id: 4, name: 'Entertainment', type: 'expense', color: '#84cc16' },
    { id: 5, name: 'Bills & Utilities', type: 'expense', color: '#06b6d4' },
    { id: 6, name: 'Salary', type: 'income', color: '#10b981' },
    { id: 7, name: 'Freelance', type: 'income', color: '#8b5cf6' },
  ]

  const getCachedTransactions = (uId) => {
    try {
      const cached = localStorage.getItem(`sheikah_budget_transactions_${uId}`) || localStorage.getItem('sheikah_budget_transactions')
      if (cached) {
        const parsed = JSON.parse(cached)
        return parsed.filter(t => t.type !== 'investment_trade')
      }
      return []
    } catch (e) {
      return []
    }
  }

  const getCachedCategories = (uId) => {
    try {
      const cached = localStorage.getItem(`sheikah_budget_categories_${uId}`) || localStorage.getItem('sheikah_budget_categories')
      return cached ? JSON.parse(cached) : defaultCategories
    } catch (e) {
      return defaultCategories
    }
  }

  const getCachedPlaidConnections = (uId) => {
    try {
      const cached = localStorage.getItem(`sheikah_budget_plaid_connections_${uId}`) || localStorage.getItem('sheikah_budget_plaid_connections')
      return cached ? JSON.parse(cached) : []
    } catch (e) {
      return []
    }
  }

  const [transactions, setTransactions] = useState(() => getCachedTransactions(userId))
  const [categories, setCategories] = useState(() => getCachedCategories(userId))
  const [plaidConnections, setPlaidConnections] = useState(() => getCachedPlaidConnections(userId))

  // Update cached states whenever current user switches
  useEffect(() => {
    setTransactions(getCachedTransactions(userId))
    setCategories(getCachedCategories(userId))
    setPlaidConnections(getCachedPlaidConnections(userId))
  }, [userId])

  const updateCache = (newTxs, newCats, newConns) => {
    try {
      if (newCats !== undefined) {
        localStorage.setItem(`sheikah_budget_categories_${userId}`, JSON.stringify(newCats))
      }
      if (newConns !== undefined) {
        localStorage.setItem(`sheikah_budget_plaid_connections_${userId}`, JSON.stringify(newConns))
      }
      if (newTxs !== undefined) {
        try {
          localStorage.setItem(`sheikah_budget_transactions_${userId}`, JSON.stringify(newTxs))
        } catch (e) {
          try {
            localStorage.setItem(`sheikah_budget_transactions_${userId}`, JSON.stringify(newTxs.slice(0, 300)))
          } catch (err) {
            console.warn('Unable to cache transactions to localStorage:', err)
          }
        }
      }
    } catch (e) {
      console.error('Error caching budget data:', e)
    }
  }

  const setSharedTransactions = (updater) => {
    setTransactions(prev => {
      const updated = typeof updater === 'function' ? updater(prev) : updater
      updateCache(updated, undefined, undefined)
      return updated
    })
  }

  const setSharedCategories = (updater) => {
    setCategories(prev => {
      const updated = typeof updater === 'function' ? updater(prev) : updater
      updateCache(undefined, updated, undefined)
      return updated
    })
  }

  const setSharedPlaidConnections = (updater) => {
    setPlaidConnections(prev => {
      const updated = typeof updater === 'function' ? updater(prev) : updater
      updateCache(undefined, undefined, updated)
      return updated
    })
  }

  const triggerPlaidSync = async (silent = false, force = true) => {
    setIsSyncing(true)
    if (!silent) setLoading(true)
    try {
      const res = await syncAllPlaidConnections({ userId, silent, force })
      setLastSyncResult(res)
    } catch (err) {
      console.error('Plaid sync error:', err)
    } finally {
      setIsSyncing(false)
      if (!silent) setLoading(false)
    }
  }

  const tabs = [
    { id: 'dashboard', name: 'Dashboard', icon: BarChart3, path: '/budget/dashboard' },
    { id: 'transactions', name: 'Transactions', icon: List, path: '/budget/transactions' },
    { id: 'categories', name: 'Categories', icon: Tags, path: '/budget/categories' },
    { id: 'bank-connect', name: 'Bank Connect', icon: Building2, path: '/budget/bank-connect' },
  ]

  const currentTab = tabs.find(t => location.pathname.includes(t.id))?.id || 'dashboard'

  const handleTabChange = (tabId) => {
    const target = tabs.find(t => t.id === tabId)
    if (target) {
      navigate(target.path)
    }
  }

  const syncButton = (
    <button
      onClick={() => triggerPlaidSync(false, true)}
      disabled={isSyncing}
      title="Sync Plaid Connections"
      className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg shadow-sm text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
    >
      <RefreshCw className={`w-3.5 h-3.5 text-blue-600 dark:text-blue-400 ${isSyncing ? 'animate-spin' : ''}`} />
      <span className="hidden sm:inline">{isSyncing ? 'Syncing...' : 'Sync Plaid'}</span>
    </button>
  )

  const navTabs = (
    <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 rounded-lg shadow-sm gap-1">
      {tabs.map((tab) => {
        const Icon = tab.icon
        const isActive = currentTab === tab.id
        return (
          <button
            key={tab.id}
            onClick={() => handleTabChange(tab.id)}
            title={tab.name}
            className={`flex items-center justify-center p-2 rounded-md transition-all cursor-pointer ${isActive
                ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-100 dark:border-blue-500/30 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 border border-transparent'
              }`}
          >
            <Icon className="w-4 h-4" />
          </button>
        )
      })}
    </div>
  )

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const activeTabObj = tabs.find(t => t.id === currentTab) || tabs[0]
  const ActiveIcon = activeTabObj.icon

  const mobileNavDropdown = (
    <div className="relative">
      <button
        onClick={() => setMobileMenuOpen(prev => !prev)}
        className="flex items-center gap-1 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-sm text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        title={activeTabObj.name}
      >
        <ActiveIcon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
        <span className="text-[9px] text-slate-400">▼</span>
      </button>

      {mobileMenuOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="absolute right-0 mt-1.5 w-44 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 overflow-hidden py-1 animate-fade-in">
            {tabs.map((tab) => {
              const Icon = tab.icon
              const isActive = currentTab === tab.id
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    handleTabChange(tab.id)
                    setMobileMenuOpen(false)
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium transition-colors text-left ${
                    isActive
                      ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 font-semibold'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'}`} />
                  <span>{tab.name}</span>
                </button>
              )
            })}
          </div>
        </>
      )}
    </div>
  )

  const [headerExtra, setHeaderExtra] = useState(null)

  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 min-h-screen flex flex-col font-sans large-ui">
      <Header
        title="Budget"
        loading={loading || isSyncing}
        backTo="/"
        desktopLeft={
          <div className="flex items-center gap-2">
            {navTabs}
            {syncButton}
          </div>
        }
        desktopRight={headerExtra}
        mobileRight={
          <div className="flex items-center gap-1.5">
            {syncButton}
            {headerExtra}
            {mobileNavDropdown}
          </div>
        }
      />

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 flex-1">
        <Outlet context={{
          userId,
          currentUser,
          loading,
          setLoading,
          isSyncing,
          lastSyncResult,
          triggerPlaidSync,
          transactions,
          setTransactions: setSharedTransactions,
          categories,
          setCategories: setSharedCategories,
          plaidConnections,
          setPlaidConnections: setSharedPlaidConnections,
          setHeaderExtra,
        }} />
      </main>
    </div>
  )
}

export default BudgetLayout
