import React, { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { X, Sparkles, Save, Wallet, Loader2, ArrowRight, Plus } from 'lucide-react'
import { CategoryIcon } from '../../utils/categoryIcons'
import { getMonthYear } from '../../utils/dateUtils'
import { setModalOpenState } from '../../App'
import Dropdown from '../common/Dropdown'

function BudgetBalancingModal({
  isOpen,
  onClose,
  categories = [],
  transactions = [],
  onUpdateCategory,
  onBatchUpdateCategories
}) {
  const [localCategories, setLocalCategories] = useState([])
  const [modalTransactions, setModalTransactions] = useState([])
  const [saving, setSaving] = useState(false)
  const [timeframe, setTimeframe] = useState('3')

  const timeframeOptions = [
    { value: '1', label: '1-Month Average' },
    { value: '3', label: '3-Month Average' },
    { value: '6', label: '6-Month Average' }
  ]

  // Formatted currency helper
  const formatCurrency = (amount) => {
    const num = Number(amount)
    if (isNaN(num) || !isFinite(num)) return '$0.00'
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2
    }).format(num)
  }

  const formatNumberWithCommas = (val) => {
    if (val === undefined || val === null || val === '') return ''
    if (typeof val === 'number') {
      const fixed = val.toFixed(2)
      const parts = fixed.split('.')
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',')
      return `${parts[0]}.${parts[1]}`
    }
    const str = val.toString()
    const parts = str.split('.')
    parts[0] = parts[0].replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    if (parts.length > 1) {
      return `${parts[0]}.${parts[1].slice(0, 2)}`
    }
    return parts[0]
  }

  const parseFormattedNumber = (val) => {
    if (!val && val !== 0) return 0
    const clean = val.toString().replace(/,/g, '')
    const num = parseFloat(clean)
    return isNaN(num) ? 0 : num
  }

  // Synchronize local categories on modal open and fetch all transactions if needed
  useEffect(() => {
    if (isOpen && categories.length > 0) {
      setModalOpenState(true)
      
      // Sort categories descending by initial budget amount ONCE on open
      const sortedInitial = categories.slice().sort((a, b) => (b.budget || 0) - (a.budget || 0))

      const mapped = sortedInitial.map(cat => ({
        ...cat,
        budgetInput: formatNumberWithCommas(Number(cat.budget || 0))
      }))
      setLocalCategories(mapped)

      // Fetch all transactions so 3-month averages are 100% accurate for every category
      let isMounted = true
      const uParam = userId ? `&userId=${encodeURIComponent(userId)}` : ''
      fetch(`/budget-api?limit=1000${uParam}`)
        .then(res => res.ok ? res.json() : null)
        .then(data => {
          if (isMounted && data && Array.isArray(data.transactions)) {
            setModalTransactions(data.transactions)
          }
        })
        .catch(err => console.error('Failed to fetch full transactions in balancing modal:', err))

      return () => {
        isMounted = false
        setModalOpenState(false)
      }
    }
  }, [isOpen, categories])

  // Combine passed transactions with fetched transactions for complete coverage
  const allTransactions = useMemo(() => {
    if (modalTransactions.length > 0) return modalTransactions
    return transactions || []
  }, [modalTransactions, transactions])

  // Compute 1-Month, 3-Month, and 6-Month Historical Averages for each category
  const historicalAvgs = useMemo(() => {
    if (!allTransactions || allTransactions.length === 0 || !categories || categories.length === 0) {
      return { avg1: {}, avg3: {}, avg6: {} }
    }

    const now = new Date()
    const baseYear = now.getFullYear()
    const baseMonth = now.getMonth()

    const getPastMonthKey = (bYear, bMonth, monthsBack) => {
      const d = new Date(bYear, bMonth - monthsBack, 1)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    }

    const keys1 = [1].map(i => getPastMonthKey(baseYear, baseMonth, i))
    const keys3 = [1, 2, 3].map(i => getPastMonthKey(baseYear, baseMonth, i))
    const keys6 = [1, 2, 3, 4, 5, 6].map(i => getPastMonthKey(baseYear, baseMonth, i))

    const avg1 = {}
    const avg3 = {}
    const avg6 = {}

    categories.forEach(cat => {
      const catTxs = allTransactions.filter(tx => {
        if (!tx || !tx.date || tx.excluded) return false
        
        const isCatMatch = (
          tx.categoryId === cat.id ||
          (tx.categoryId !== undefined && tx.categoryId !== null && String(tx.categoryId) === String(cat.id)) ||
          (tx.category && cat.name && String(tx.category).trim().toLowerCase() === String(cat.name).trim().toLowerCase())
        )

        if (cat.categoryType === 'income') {
          if (tx.type === 'internal transfer' || tx.type === 'savings outflow' || tx.type === 'savings_outflow') return false
          return tx.type === 'income' || isCatMatch
        } else {
          if (tx.type === 'income' || tx.type === 'internal transfer' || tx.type === 'savings outflow' || tx.type === 'savings_outflow') return false
          return isCatMatch
        }
      })

      const monthlyNetTotals = {}
      catTxs.forEach(tx => {
        const { month: txMonth, year: txYear } = getMonthYear(tx.date)
        const monthKey = `${txYear}-${String(txMonth + 1).padStart(2, '0')}`
        const amt = Number(tx.amount)
        if (isNaN(amt)) return
        const netVal = cat.categoryType === 'income' ? amt : -amt
        monthlyNetTotals[monthKey] = (monthlyNetTotals[monthKey] || 0) + netVal
      })

      const sum1 = keys1.reduce((acc, k) => acc + Math.max(0, monthlyNetTotals[k] || 0), 0)
      const sum3 = keys3.reduce((acc, k) => acc + Math.max(0, monthlyNetTotals[k] || 0), 0)
      const sum6 = keys6.reduce((acc, k) => acc + Math.max(0, monthlyNetTotals[k] || 0), 0)

      avg1[cat.id] = Math.round(sum1 * 100) / 100
      avg3[cat.id] = Math.round((sum3 / 3) * 100) / 100
      avg6[cat.id] = Math.round((sum6 / 6) * 100) / 100
    })

    return { avg1, avg3, avg6 }
  }, [categories, allTransactions])

  // Live Totals Calculations
  const { totalIncome, totalExpensesAndGoals, unbudgetedSurplus } = useMemo(() => {
    let income = 0
    let expenses = 0

    localCategories.forEach(cat => {
      const b = parseFormattedNumber(cat.budgetInput)
      if (cat.categoryType === 'income') {
        income += b
      } else {
        expenses += b
      }
    })

    const surplus = income - expenses
    return {
      totalIncome: income,
      totalExpensesAndGoals: expenses,
      unbudgetedSurplus: surplus
    }
  }, [localCategories])

  if (!isOpen) return null

  const handleInputChange = (id, rawVal) => {
    const clean = rawVal.replace(/[^0-9.]/g, '')
    const parts = clean.split('.')
    if (parts.length > 2) return
    const formatted = formatNumberWithCommas(clean)

    setLocalCategories(prev =>
      prev.map(cat => (cat.id === id ? { ...cat, budgetInput: formatted } : cat))
    )
  }

  // Auto-fit all expense categories to selected historical timeframe average
  const handleAutoFitAllFromHistory = () => {
    setLocalCategories(prev =>
      prev.map(cat => {
        if (cat.categoryType === 'income') return cat
        const avgsMap = timeframe === '1' ? historicalAvgs.avg1 : timeframe === '6' ? historicalAvgs.avg6 : historicalAvgs.avg3
        const avg = avgsMap[cat.id] || 0
        return {
          ...cat,
          budgetInput: formatNumberWithCommas(avg.toFixed(2))
        }
      })
    )
  }

  const handleSaveAll = async () => {
    setSaving(true)
    try {
      if (onBatchUpdateCategories) {
        const payload = localCategories.map(cat => ({
          ...cat,
          budget: parseFormattedNumber(cat.budgetInput)
        }))
        await onBatchUpdateCategories(payload)
      } else if (onUpdateCategory) {
        for (const cat of localCategories) {
          const newBudget = parseFormattedNumber(cat.budgetInput)
          if (newBudget !== cat.budget) {
            await onUpdateCategory({
              ...cat,
              budget: newBudget
            })
          }
        }
      }
      onClose()
    } catch (err) {
      console.error('Failed to save batch category updates:', err)
    } finally {
      setSaving(false)
    }
  }

  const isZeroBalanced = Math.abs(unbudgetedSurplus) < 0.01

  return createPortal(
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex flex-col justify-end sm:justify-center sm:p-4 overflow-hidden">
      <div className="bg-white dark:bg-slate-900 border border-transparent dark:border-slate-800 w-full sm:max-w-2xl sm:rounded-2xl shadow-2xl flex flex-col h-[94vh] sm:h-[90vh] max-h-[880px] overflow-hidden animate-in slide-in-from-bottom-6 duration-200">
        
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-gray-200 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900 shrink-0">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 rounded-xl">
              <Wallet className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-slate-100 leading-tight">
                Balance Monthly Budget
              </h2>
              <p className="text-xs text-gray-500 dark:text-slate-400 font-medium mt-0.5">
                Zero-Based Budget Allocation
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Live Surplus Summary Banner */}
        <div className="p-5 bg-slate-50 dark:bg-slate-900/60 border-b border-gray-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center justify-between gap-4 mb-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400 block">
                To Be Budgeted
              </span>
              <div className="text-3xl font-black flex items-center gap-2 mt-1">
                {isZeroBalanced ? (
                  <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                    $0.00 <span className="text-xs font-extrabold px-3 py-1 bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 rounded-full border border-emerald-200 dark:border-emerald-500/30">Balanced 🎉</span>
                  </span>
                ) : unbudgetedSurplus > 0 ? (
                  <span className="text-amber-600 dark:text-amber-400">+{formatCurrency(unbudgetedSurplus)}</span>
                ) : (
                  <span className="text-rose-600 dark:text-rose-400">-{formatCurrency(Math.abs(unbudgetedSurplus))}</span>
                )}
              </div>
            </div>

            <div className="text-right">
              <span className="text-xs font-bold text-gray-500 dark:text-slate-400 block">Budgeted vs Expected Income</span>
              <div className="text-sm font-extrabold text-gray-900 dark:text-slate-100 mt-1">
                {formatCurrency(totalExpensesAndGoals)} <span className="text-gray-500 dark:text-slate-400 font-semibold">/ {formatCurrency(totalIncome)}</span>
              </div>
            </div>
          </div>

          {/* Progress Bar */}
          {totalIncome > 0 && (
            <div className="mt-2">
              <div className="w-full bg-gray-200 dark:bg-slate-800 rounded-full h-2.5 overflow-hidden">
                <div
                  className={`h-2.5 rounded-full transition-all duration-300 ${
                    isZeroBalanced
                      ? 'bg-emerald-500'
                      : totalExpensesAndGoals > totalIncome
                      ? 'bg-rose-500'
                      : 'bg-amber-500'
                  }`}
                  style={{ width: `${Math.min((totalExpensesAndGoals / totalIncome) * 100, 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Master Quick Actions Toolbar */}
        <div className="p-3 bg-gray-100/70 dark:bg-slate-800/50 border-b border-gray-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex-1 min-w-0">
            <Dropdown
              value={timeframe}
              onChange={setTimeframe}
              options={timeframeOptions}
              triggerCls="w-full flex items-center justify-between gap-1.5 px-3 py-2 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-bold text-gray-800 dark:text-slate-100 hover:bg-gray-50 dark:hover:bg-slate-700 transition-all text-left shadow-2xs cursor-pointer"
              listCls="absolute left-0 z-50 mt-1.5 w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl shadow-lg overflow-hidden min-w-[160px]"
            />
          </div>

          <button
            type="button"
            onClick={handleAutoFitAllFromHistory}
            className="flex-1 min-w-0 px-3 py-2 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-500/15 text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 border border-gray-300 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-500/40 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all shadow-2xs cursor-pointer active:scale-98"
            title={`Auto-set all category target budgets using past ${timeframe}-month averages`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
            <span className="truncate">Auto-Fit All</span>
          </button>
        </div>

        {/* Scrollable Category Target Allocation List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 min-h-0">
          
          {/* Income Category Targets */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-extrabold text-emerald-800 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-2 px-1">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
              Expected Monthly Income
            </h3>
            {localCategories.filter(c => c.categoryType === 'income').map(cat => (
              <div key={cat.id} className="p-3 bg-emerald-50/50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-xl flex items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center space-x-3 min-w-0 flex-1">
                  <CategoryIcon categoryName={cat.name} color={cat.color} iconId={cat.iconId} size="w-8 h-8" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-gray-900 dark:text-slate-100 truncate">{cat.name}</p>
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Income Source</p>
                  </div>
                </div>

                <div className="relative w-[96px] shrink-0">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-sm font-bold text-emerald-700 dark:text-emerald-400 pointer-events-none">$</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={cat.budgetInput}
                    onChange={(e) => handleInputChange(cat.id, e.target.value)}
                    className="w-full pl-4 pr-1.5 py-1 text-sm sm:text-[15px] font-extrabold bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-500/40 rounded-xl text-right text-gray-900 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Expense & Goal Category Targets */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-extrabold text-gray-600 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2 px-1">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
              Expense & Goal Allocations
            </h3>

            {localCategories.filter(c => c.categoryType !== 'income').map(cat => {
              const avgsMap = timeframe === '1' ? historicalAvgs.avg1 : timeframe === '6' ? historicalAvgs.avg6 : historicalAvgs.avg3
              const selectedAvg = avgsMap[cat.id] || 0

              return (
                <div key={cat.id} className="p-3 bg-white dark:bg-slate-800/50 border border-gray-200 dark:border-slate-700 rounded-xl flex items-center justify-between gap-2.5 shadow-2xs hover:border-gray-300 dark:hover:border-slate-600 transition-colors">
                  {/* Left: Icon & Category Name */}
                  <div className="flex items-center space-x-2.5 min-w-0 flex-1">
                    <CategoryIcon categoryName={cat.name} color={cat.color} iconId={cat.iconId} size="w-7.5 h-7.5" className="shrink-0" />
                    <p className="text-sm font-bold text-gray-900 dark:text-slate-100 truncate">{cat.name}</p>
                  </div>

                  {/* Middle: Stacked Buttons (Top: + $Leftover, Bottom: Avg. ($Avg)) */}
                  <div className="flex flex-col items-end space-y-1 shrink-0">
                    {unbudgetedSurplus > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const current = parseFormattedNumber(cat.budgetInput)
                          const next = current + unbudgetedSurplus
                          handleInputChange(cat.id, next.toFixed(2))
                        }}
                        className="px-2 py-0.5 bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30 hover:border-amber-300 dark:hover:border-amber-500/50 rounded-md text-[11px] font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap shadow-2xs"
                        title={`Add remaining unbudgeted leftover (+${formatCurrency(unbudgetedSurplus)}) to ${cat.name}`}
                      >
                        + {formatCurrency(unbudgetedSurplus)}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleInputChange(cat.id, selectedAvg.toFixed(2))}
                      className="px-2 py-0.5 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 border border-blue-200/80 dark:border-blue-500/30 hover:border-blue-300 dark:hover:border-blue-500/50 rounded-md text-[11px] font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap shadow-2xs"
                      title={`Set budget to ${timeframe}-month average ($${formatNumberWithCommas(selectedAvg.toFixed(2))})`}
                    >
                      Avg. (${formatNumberWithCommas(selectedAvg.toFixed(2))})
                    </button>
                  </div>

                  {/* Right: Target Budget Input */}
                  <div className="relative w-[96px] shrink-0">
                    <span className="absolute left-2 top-1/2 -translate-y-1/2 text-sm font-bold text-gray-500 dark:text-slate-400 pointer-events-none">$</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={cat.budgetInput}
                      onChange={(e) => handleInputChange(cat.id, e.target.value)}
                      className="w-full pl-4 pr-1.5 py-1 text-sm sm:text-[15px] font-extrabold bg-gray-50 dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-xl text-right text-gray-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Footer Apply Bar */}
        <div className="p-4 sm:p-5 border-t border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2.5 text-sm font-bold text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleSaveAll}
            disabled={saving}
            className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 active:scale-98"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Applying Balances...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Apply & Save Balances</span>
              </>
            )}
          </button>
        </div>

      </div>
    </div>,
    document.body
  )
}

export default BudgetBalancingModal
