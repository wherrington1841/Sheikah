import { useState, useEffect } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import Header from '../../components/common/Header'
import { BarChart3, List, Tags, Building2 } from 'lucide-react'
import { syncAllPlaidConnections } from '../../utils/plaidSync'

function BudgetLayout() {
  const location = useLocation()
  const navigate = useNavigate()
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

  const [transactions, setTransactions] = useState(() => {
    try {
      const cached = localStorage.getItem('sheikah_budget_transactions')
      if (cached) {
        const parsed = JSON.parse(cached)
        // Purge any stale pre-migration investment_trade items from cache so fresh income transactions load
        return parsed.filter(t => t.type !== 'investment_trade')
      }
      return []
    } catch (e) {
      return []
    }
  })

  const [categories, setCategories] = useState(() => {
    try {
      const cached = localStorage.getItem('sheikah_budget_categories')
      return cached ? JSON.parse(cached) : defaultCategories
    } catch (e) {
      return defaultCategories
    }
  })

  const [plaidConnections, setPlaidConnections] = useState(() => {
    try {
      const cached = localStorage.getItem('sheikah_budget_plaid_connections')
      return cached ? JSON.parse(cached) : []
    } catch (e) {
      return []
    }
  })

  const updateCache = (newTxs, newCats, newConns) => {
    try {
      if (newCats !== undefined) localStorage.setItem('sheikah_budget_categories', JSON.stringify(newCats))
      if (newConns !== undefined) localStorage.setItem('sheikah_budget_plaid_connections', JSON.stringify(newConns))
      if (newTxs !== undefined) {
        try {
          localStorage.setItem('sheikah_budget_transactions', JSON.stringify(newTxs))
        } catch (e) {
          try {
            localStorage.setItem('sheikah_budget_transactions', JSON.stringify(newTxs.slice(0, 300)))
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

  const triggerPlaidSync = async (silent = false) => {
    setIsSyncing(true)
    if (!silent) setLoading(true)
    try {
      const res = await syncAllPlaidConnections({ silent })
      setLastSyncResult(res)
    } catch (err) {
      console.error('Auto Plaid sync error:', err)
    } finally {
      setIsSyncing(false)
      if (!silent) setLoading(false)
    }
  }

  // Fetch fresh transactions every time any budget page is opened / loaded
  useEffect(() => {
    triggerPlaidSync(true)
  }, [location.pathname])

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

  const navTabs = (
    <div className="flex items-center bg-white border border-slate-200 p-1 rounded-lg shadow-sm gap-1">
      {tabs.map((tab) => {
        const Icon = tab.icon
        const isActive = currentTab === tab.id
        return (
          <button
            key={tab.id}
            onClick={() => handleTabChange(tab.id)}
            title={tab.name}
            className={`flex items-center justify-center p-2 rounded-md transition-all cursor-pointer ${isActive
                ? 'bg-blue-50 text-blue-700 border border-blue-100 shadow-sm'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50 border border-transparent'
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
        className="flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg shadow-sm text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
        title={activeTabObj.name}
      >
        <ActiveIcon className="w-4 h-4 text-blue-600" />
        <span className="text-[9px] text-slate-400">▼</span>
      </button>

      {mobileMenuOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="absolute right-0 mt-1.5 w-44 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden py-1 animate-fade-in">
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
                      ? 'bg-blue-50 text-blue-700 font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-blue-600' : 'text-slate-400'}`} />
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
    <div className="bg-slate-50 text-slate-800 min-h-screen flex flex-col font-sans large-ui">
      <Header
        title="Budget"
        loading={loading || isSyncing}
        backTo="/"
        desktopLeft={navTabs}
        desktopRight={headerExtra}
        mobileRight={
          <div className="flex items-center gap-1.5">
            {headerExtra}
            {mobileNavDropdown}
          </div>
        }
      />


      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 flex-1">
        <Outlet context={{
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

