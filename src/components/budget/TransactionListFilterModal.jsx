import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, ChevronDown, Undo2 } from 'lucide-react'
import CategorySelector from './CategorySelector'
import Dropdown from '../common/Dropdown'
import { WheelDatePicker } from '../common/DateTimePickers'
import { setModalOpenState } from '../../App'

function TransactionListFilterModal({
  categories,
  transactionTypes,
  plaidConnections = [],
  selectedCategory,
  selectedType,
  selectedAccount,
  selectedMonthStr,
  onApplyFilters,
  onClose
}) {
  // Support single category ID/string, array of categories, or comma-separated category IDs string
  const parseCategoryProp = (prop) => {
    if (Array.isArray(prop)) return prop
    if (typeof prop === 'string' && prop.trim()) {
      return prop.split(',').map(s => s.trim()).filter(Boolean)
    }
    return prop ? [prop] : []
  }

  const [localCategories, setLocalCategories] = useState(() => parseCategoryProp(selectedCategory))
  const [localType, setLocalType] = useState(selectedType || '')
  const [localAccount, setLocalAccount] = useState(selectedAccount || '')
  const [localMonthStr, setLocalMonthStr] = useState(selectedMonthStr || '')
  const [showCategorySelector, setShowCategorySelector] = useState(false)

  // Update local state when props change
  useEffect(() => {
    setLocalCategories(parseCategoryProp(selectedCategory))
    setLocalType(selectedType || '')
    setLocalAccount(selectedAccount || '')
    setLocalMonthStr(selectedMonthStr || '')
  }, [selectedCategory, selectedType, selectedAccount, selectedMonthStr])

  // Track modal open state for global scroll control
  useEffect(() => {
    setModalOpenState(true)
    return () => setModalOpenState(false)
  }, [])

  const handleApply = (cats = localCategories, type = localType, acc = localAccount, monthStr = localMonthStr) => {
    const categoryParam = Array.isArray(cats) ? cats.join(',') : (cats || '')
    onApplyFilters(categoryParam, type, acc, monthStr)
  }

  const handleTypeChange = (e) => {
    setLocalType(e.target.value)
  }

  const getSelectedCategoryNames = () => {
    if (localCategories.length === 0) return 'All Categories'
    
    // Map each selected ID/value to its corresponding category name
    const names = localCategories.map(catVal => {
      const cat = categories.find(c => String(c.id) === String(catVal) || c.name === catVal)
      return cat ? cat.name : catVal
    })

    return names.join(', ')
  }

  // Account options setup
  const effectivePlaidConnections = plaidConnections.length > 0 ? plaidConnections : (() => {
    try {
      const cached = localStorage.getItem('sheikah_budget_plaid_connections')
      return cached ? JSON.parse(cached) : []
    } catch (e) {
      return []
    }
  })()

  const getAccountOptionColor = (accountName, accountId, plaidConns = []) => {
    if (!accountName) return undefined

    for (const conn of plaidConns) {
      if (conn.accountColors) {
        if (accountId && conn.accountColors[accountId]) {
          return conn.accountColors[accountId]
        }
        if (conn.accountNames) {
          const matchEntry = Object.entries(conn.accountNames).find(([, name]) => {
            const clean = name.replace(/[\uFFFD®™©]/g, '').replace(/\s+/g, ' ').trim()
            return clean.toLowerCase() === accountName.toLowerCase()
          })
          if (matchEntry && conn.accountColors[matchEntry[0]]) {
            return conn.accountColors[matchEntry[0]]
          }
        }
      }
    }

    const lower = accountName.toLowerCase()
    if (lower.includes('robinhood')) return '#10B981'
    if (lower.includes('crypto') || lower.includes('bitcoin')) return '#F59E0B'
    if (lower.includes('checking') || lower.includes('bank')) return '#3B82F6'
    if (lower.includes('credit') || lower.includes('card')) return '#8B5CF6'
    if (lower.includes('savings')) return '#06B6D4'
    if (lower.includes('investment') || lower.includes('roth') || lower.includes('401k')) return '#6366F1'

    const defaultColors = [
      '#3B82F6', '#10B981', '#8B5CF6', '#F59E0B',
      '#EC4899', '#06B6D4', '#6366F1', '#F97316', '#14B8A6'
    ]
    let hash = 0
    for (let i = 0; i < accountName.length; i++) {
      hash = accountName.charCodeAt(i) + ((hash << 5) - hash)
    }
    return defaultColors[Math.abs(hash) % defaultColors.length]
  }

  const accountOptions = [
    { value: '', label: 'All Accounts' }
  ]
  const seenAccountValues = new Set([''])

  effectivePlaidConnections.forEach(conn => {
    const instName = conn.institutionName || conn.institution_name || ''
    const namesMap = conn.accountNames || {}
    const colorsMap = conn.accountColors || {}
    Object.entries(namesMap).forEach(([accId, accName]) => {
      const cleanName = accName.replace(/[\uFFFD®™©]/g, '').replace(/\s+/g, ' ').trim()
      if (cleanName && !seenAccountValues.has(accId)) {
        seenAccountValues.add(accId)
        const accountColor = colorsMap[accId] || getAccountOptionColor(cleanName, accId, effectivePlaidConnections)
        accountOptions.push({
          value: accId,
          label: instName ? `${instName} • ${cleanName}` : cleanName,
          color: accountColor
        })
      }
    })
  })

  // Move Unassigned to the bottom of the account list
  accountOptions.push({ value: 'unassigned', label: 'Unassigned', color: '#94A3B8' })
  seenAccountValues.add('unassigned')

  if (localAccount && !seenAccountValues.has(localAccount)) {
    accountOptions.push({
      value: localAccount,
      label: 'Account (' + localAccount.slice(0, 8) + ')',
      color: getAccountOptionColor(localAccount, localAccount, effectivePlaidConnections)
    })
  }

  const handleClearAll = () => {
    setLocalCategories([])
    setLocalType('')
    setLocalAccount('')
    setLocalMonthStr('')
    onApplyFilters('', '', '', '')
  }

  const handleClearCategory = (e) => {
    e.stopPropagation()
    setLocalCategories([])
  }

  const handleClearType = (e) => {
    e.stopPropagation()
    setLocalType('')
  }

  const handleClearAccount = (e) => {
    e.stopPropagation()
    setLocalAccount('')
  }

  const handleClearMonth = (e) => {
    e.stopPropagation()
    setLocalMonthStr('')
  }

  const hasActiveFilters = localCategories.length > 0 || Boolean(localType) || Boolean(localAccount) || Boolean(localMonthStr)

  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-content max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl w-full text-slate-800 dark:text-slate-100 flex flex-col overflow-visible relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800 rounded-t-xl bg-white dark:bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors p-1.5 rounded-md"
            title="Close"
          >
            <X className="h-5 w-5" />
          </button>

          <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100 text-center flex-1 mx-2">
            Filter Transactions
          </h2>

          <div className="flex items-center justify-end">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearAll}
                className="px-2.5 py-1.5 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 text-xs font-semibold rounded-md transition-colors shadow-xs"
                title="Clear all filters"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 flex-1 overflow-visible">
          {/* Month Filter Wheel Picker */}
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Month
            </label>
            <WheelDatePicker
              mode="month"
              value={localMonthStr}
              onChange={(val) => setLocalMonthStr(val)}
              containerCls="w-full"
            />
          </div>
          {/* Category Selection Trigger */}
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Category
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCategorySelector(true)}
                className="flex-1 flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 hover:border-blue-500 hover:bg-slate-100 dark:hover:bg-slate-700/80 transition-all text-left font-medium text-sm pr-4 min-w-0"
              >
                <span className="text-slate-700 dark:text-slate-200 truncate font-medium">
                  {getSelectedCategoryNames()}
                </span>
                <ChevronDown className="w-4 h-4 text-slate-400 flex-shrink-0 ml-2" />
              </button>
              {localCategories.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearCategory}
                  className="p-3 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 rounded-lg transition-colors shadow-xs flex items-center justify-center flex-shrink-0"
                  title="Clear category filter"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Type Dropdown */}
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Transaction Type
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Dropdown
                  value={localType}
                  onChange={(val) => setLocalType(val)}
                  options={[
                    { value: '', label: 'All Types' },
                    ...transactionTypes.map((type) => {
                      const val = typeof type === 'object' ? type.value : type
                      const label = typeof type === 'object' ? type.label : (
                        typeof type === 'string'
                          ? type.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
                          : String(type)
                      )
                      return { value: val, label }
                    })
                  ]}
                  triggerCls={`w-full flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:border-blue-500 hover:bg-slate-100 dark:hover:bg-slate-700/80 transition-all font-medium text-sm text-left pr-4 ${
                    localType ? 'text-blue-600 dark:text-blue-400 font-semibold' : 'text-slate-700 dark:text-slate-200'
                  }`}
                  listCls="absolute left-0 z-[100] mt-1 w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl overflow-hidden animate-fade-in"
                  itemCls="w-full flex items-center justify-between px-4 py-2.5 text-sm text-left transition-colors"
                />
              </div>
              {localType && (
                <button
                  type="button"
                  onClick={handleClearType}
                  className="p-3 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 rounded-lg transition-colors shadow-xs flex items-center justify-center flex-shrink-0"
                  title="Clear type filter"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Account Dropdown */}
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Account
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Dropdown
                  value={localAccount}
                  onChange={(val) => setLocalAccount(val)}
                  options={accountOptions}
                  triggerCls={`w-full flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:border-blue-500 hover:bg-slate-100 dark:hover:bg-slate-700/80 transition-all font-medium text-sm text-left pr-4 ${
                    localAccount ? 'text-blue-600 dark:text-blue-400 font-semibold' : 'text-slate-700 dark:text-slate-200'
                  }`}
                  listCls="absolute left-0 z-[100] mt-1 w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl overflow-hidden animate-fade-in max-h-60 overflow-y-auto"
                  itemCls="w-full flex items-center justify-between px-4 py-2.5 text-sm text-left transition-colors"
                />
              </div>
              {localAccount && (
                <button
                  type="button"
                  onClick={handleClearAccount}
                  className="p-3 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 rounded-lg transition-colors shadow-xs flex items-center justify-center flex-shrink-0"
                  title="Clear account filter"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/80 rounded-b-xl flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => handleApply()}
            className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors shadow-sm"
          >
            Done
          </button>
        </div>
      </div>

      {/* Category Selector Modal with multiSelect */}
      {showCategorySelector && (
        <CategorySelector
          categories={categories}
          multiSelect={true}
          selectedCategories={localCategories}
          onSelectCategory={(updated) => {
            setLocalCategories(updated)
          }}
          onClose={() => setShowCategorySelector(false)}
          onDone={() => handleApply()}
          title="Filter by Category"
          isNested={true}
        />
      )}
    </div>,
    document.body
  )
}

export default TransactionListFilterModal
