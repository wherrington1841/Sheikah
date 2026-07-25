import { useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import PageNavigation from '../../components/budget/PageNavigation'
import Header from '../../components/common/Header'
import { BarChart3, List, Settings, Upload, Building2 } from 'lucide-react'

function BudgetLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)

  const tabs = [
    { id: 'dashboard', name: 'Dashboard', icon: BarChart3, path: '/budget/dashboard' },
    { id: 'transactions', name: 'Transactions', icon: List, path: '/budget/transactions' },
    { id: 'categories', name: 'Categories', icon: Settings, path: '/budget/categories' },
    { id: 'import', name: 'Import CSV', icon: Upload, path: '/budget/import' },
    { id: 'bank-connect', name: 'Bank Connect', icon: Building2, path: '/budget/bank-connect' },
  ]

  const currentTab = tabs.find(t => location.pathname.includes(t.id))?.id || 'dashboard'

  const handleTabChange = (tabId) => {
    const target = tabs.find(t => t.id === tabId)
    if (target) {
      navigate(target.path)
    }
  }

  return (
    <div className="bg-slate-50 text-slate-800 min-h-screen flex flex-col font-sans large-ui">
      <Header
        title="Budget"
        subtitle="Manage transactions & categories"
        loading={loading}
        backTo="/"
      >
        <PageNavigation
          tabs={tabs}
          activeTab={currentTab}
          onTabChange={handleTabChange}
        />
      </Header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 flex-1">
        <Outlet context={{ loading, setLoading }} />
      </main>
    </div>
  )
}

export default BudgetLayout
