import React from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, Settings, Clock } from 'lucide-react'
import Header from '../common/Header'

function ShoppingListHeader({
  loading,
  totalActive,
  totalChecked,
  onFetchItems,
  children,
}) {
  const subtitle = totalActive > 0 ? `${totalChecked} / ${totalActive} items checked` : null

  const refreshButton = (
    <button
      onClick={onFetchItems}
      disabled={loading}
      className="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
      title="Refresh list"
    >
      <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
    </button>
  )

  const pastItemsButton = (
    <Link
      to="/shopping/past"
      className="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
      title="Past Items"
    >
      <Clock className="h-4 w-4" />
    </Link>
  )

  const settingsButton = (
    <Link
      to="/shopping/categories"
      className="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
      title="Manage Categories"
    >
      <Settings className="h-4 w-4" />
    </Link>
  )

  return (
    <Header
      title="Shopping List"
      subtitle={subtitle}
      loading={loading}
      bottomClassName="max-w-3xl mx-auto"
      mobileRight={
        <>
          {pastItemsButton}
          {settingsButton}
        </>
      }
      desktopRight={
        <>
          {refreshButton}
          {pastItemsButton}
          {settingsButton}
        </>
      }
    >
      {children}
    </Header>
  )
}

export default ShoppingListHeader
