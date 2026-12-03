import React from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, Settings, Clock, CopyCheck } from 'lucide-react'
import Header from '../common/Header'

function ShoppingListHeader({
  loading,
  totalActive,
  totalChecked,
  onFetchItems,
  onClearChecked,
  children,
}) {
  const subtitle = totalActive > 0 ? `${totalChecked} / ${totalActive} items checked` : null

  const clearCheckedButton = totalChecked > 0 && (
    <button
      onClick={onClearChecked}
      className="p-2 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-lg text-rose-600 dark:text-rose-400 transition-colors"
      title={`Clear ${totalChecked} checked items`}
    >
      <CopyCheck className="h-4 w-4" />
    </button>
  )

  const refreshButton = (
    <button
      onClick={onFetchItems}
      disabled={loading}
      className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-300 transition-colors"
      title="Refresh list"
    >
      <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
    </button>
  )

  const pastItemsButton = (
    <Link
      to="/shopping/past"
      className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-300 transition-colors"
      title="Past Items"
    >
      <Clock className="h-4 w-4" />
    </Link>
  )

  const settingsButton = (
    <Link
      to="/shopping/categories"
      className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-300 transition-colors"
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
          {clearCheckedButton}
          {pastItemsButton}
          {settingsButton}
        </>
      }
      desktopRight={
        <>
          {clearCheckedButton}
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

