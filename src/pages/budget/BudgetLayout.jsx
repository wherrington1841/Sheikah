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

  return (
    <div className="bg-slate-50 text-slate-800 min-h-screen flex flex-col font-sans large-ui">
      <Header
        title="Budget"
        loading={loading || isSyncing}
        backTo="/"
        desktopLeft={navTabs}
        mobileRight={navTabs}
      />


      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 flex-1">
        <Outlet context={{ loading, setLoading, isSyncing, lastSyncResult, triggerPlaidSync }} />
      </main>
    </div>
  )
}

export default BudgetLayout

