import React, { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { Palette, Trash2, X, Save, Sparkles } from 'lucide-react'
import { CategoryIcon, iconMap } from '../../utils/categoryIcons'
import { setModalOpenState } from '../../App'
import { WheelDatePicker } from '../common/DateTimePickers'
import ColorPicker from '../common/ColorPicker'
import { getMonthYear } from '../../utils/dateUtils'

function CategoryModal({
  isOpen,
  onClose,
  category,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  transactions = []
}) {
  const isEditing = Boolean(category && category.id)
  const [formData, setFormData] = useState({
    name: '',
    color: '#3b82f6',
    iconId: 0,
    budget: '',
    categoryType: 'expense',
    targetGoalAmount: '',
    targetGoalDate: '',
    showIconPicker: false,
    showTypeDropdown: false
  })
  const [loading, setLoading] = useState(false)

  // Helpers for formatted currency inputs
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
    if (!val) return 0
    const clean = val.toString().replace(/,/g, '')
    const num = parseFloat(clean)
    return isNaN(num) ? 0 : num
  }

  useEffect(() => {
    if (category && category.id) {
      setFormData({
        name: category.name || '',
        color: category.color || '#3b82f6',
        iconId: category.iconId !== undefined ? category.iconId : 0,
        budget: category.budget !== undefined && category.budget !== null ? formatNumberWithCommas(Number(category.budget)) : '',
        categoryType: category.categoryType || 'expense',
        targetGoalAmount: category.targetGoalAmount !== undefined && category.targetGoalAmount !== null ? formatNumberWithCommas(Number(category.targetGoalAmount)) : '',
        targetGoalDate: category.targetGoalDate || '',
        showIconPicker: false
      })
    } else {
      setFormData({
        name: '',
        color: '#3b82f6',
        iconId: 0,
        budget: '',
        categoryType: 'expense',
        targetGoalAmount: '',
        targetGoalDate: '',
        showIconPicker: false
      })
    }
  }, [category, isOpen])

  useEffect(() => {
    if (isOpen) {
      setModalOpenState(true)
      return () => setModalOpenState(false)
    }
  }, [isOpen])

  // Calculate historical spending suggestions for this category
  const historicalSuggestions = useMemo(() => {
    if (!category || !category.id || !transactions || transactions.length === 0) return []

    const catTxs = transactions.filter(tx => {
      if (!tx || !tx.date || tx.excluded) return false
      if (formData.categoryType === 'income') {
        if (tx.type === 'internal transfer' || tx.type === 'savings outflow' || tx.type === 'savings_outflow') return false
        return (
          tx.type === 'income' ||
          tx.categoryId === category.id ||
          (tx.categoryId !== undefined && tx.categoryId !== null && String(tx.categoryId) === String(category.id)) ||
          (tx.category && category.name && tx.category.trim().toLowerCase() === category.name.trim().toLowerCase())
        )
      } else if (formData.categoryType === 'goal') {
        return (
          tx.categoryId === category.id ||
          (tx.categoryId !== undefined && tx.categoryId !== null && String(tx.categoryId) === String(category.id)) ||
          (tx.category && category.name && tx.category.trim().toLowerCase() === category.name.trim().toLowerCase())
        )
      } else {
        if (tx.type === 'income' || tx.type === 'internal transfer' || tx.type === 'savings outflow' || tx.type === 'savings_outflow') return false
        return (
          tx.categoryId === category.id ||
          (tx.categoryId !== undefined && tx.categoryId !== null && String(tx.categoryId) === String(category.id)) ||
          (tx.category && category.name && tx.category.trim().toLowerCase() === category.name.trim().toLowerCase())
        )
      }
    })

    if (catTxs.length === 0) return []

    // Group net spending by YYYY-MM using getMonthYear (avoids timezone issues)
    const monthlyNetTotals = {}
    catTxs.forEach(tx => {
      const { month: txMonth, year: txYear } = getMonthYear(tx.date)
      const monthKey = `${txYear}-${String(txMonth + 1).padStart(2, '0')}`
      const amt = Number(tx.amount)
      if (isNaN(amt)) return

      // In Sheikah, expense amounts are negative (e.g. -93.02), so net spending is -amt.
      // Income transactions are positive (e.g. +4000).
      const netVal = formData.categoryType === 'income' ? amt : -amt
      monthlyNetTotals[monthKey] = (monthlyNetTotals[monthKey] || 0) + netVal
    })

    const getPastMonthKey = (baseYear, baseMonth, monthsBack) => {
      const d = new Date(baseYear, baseMonth - monthsBack, 1)
      const y = d.getFullYear()
      const m = String(d.getMonth() + 1).padStart(2, '0')
      return `${y}-${m}`
    }

    const now = new Date()
    const baseYear = now.getFullYear()
    const baseMonth = now.getMonth()

    const getMonthValue = (key) => Math.max(0, monthlyNetTotals[key] || 0)

    const suggestions = []

    // 1. Last Month (1 calendar month prior to current in-progress month)
    const lastMoKey = getPastMonthKey(baseYear, baseMonth, 1)
    const lastMoVal = getMonthValue(lastMoKey)
    suggestions.push({ label: 'Last Mo', value: lastMoVal })

    // 2. 3-Month Average (3 prior completed calendar months)
    const keys3 = [1, 2, 3].map(i => getPastMonthKey(baseYear, baseMonth, i))
    const sum3 = keys3.reduce((acc, k) => acc + getMonthValue(k), 0)
    const avg3 = sum3 / 3
    suggestions.push({ label: '3-Mo Avg', value: avg3 })

    // 3. 6-Month Average (6 prior completed calendar months)
    const keys6 = [1, 2, 3, 4, 5, 6].map(i => getPastMonthKey(baseYear, baseMonth, i))
    const sum6 = keys6.reduce((acc, k) => acc + getMonthValue(k), 0)
    const avg6 = sum6 / 6
    suggestions.push({ label: '6-Mo Avg', value: avg6 })

    return suggestions
  }, [category, transactions, formData.categoryType])

  if (!isOpen) return null

  // Helper to calculate remaining months to target date
  const getRemainingMonths = (goalDateStr) => {
    if (!goalDateStr) return 0
    const now = new Date()
    const currentYear = now.getFullYear()
    const currentMonth = now.getMonth()

    const targetDateObj = new Date(goalDateStr)
    if (isNaN(targetDateObj.getTime())) return 0

    const targetYear = targetDateObj.getFullYear()
    const targetMonth = targetDateObj.getMonth()

    const monthDiff = (targetYear - currentYear) * 12 + (targetMonth - currentMonth)
    return Math.max(1, monthDiff + 1)
  }

  // Helper to calculate auto monthly contribution
  const calculateAutoMonthlyContribution = (goalAmountStr, goalDateStr) => {
    const goalAmt = parseFormattedNumber(goalAmountStr)
    if (!goalAmt || !goalDateStr) return null

    const totalMonths = getRemainingMonths(goalDateStr)
    if (totalMonths <= 0) return null

    const monthlyAmount = goalAmt / totalMonths
    return formatNumberWithCommas(monthlyAmount.toFixed(2))
  }

  const handleCurrencyChange = (fieldName, rawVal) => {
    // Allow digits and a single decimal point
    const clean = rawVal.replace(/[^0-9.]/g, '')
    const parts = clean.split('.')
    if (parts.length > 2) return // Prevent multiple decimals
    const formatted = formatNumberWithCommas(clean)

    setFormData(prev => {
      let updated = { ...prev, [fieldName]: formatted }

      // Auto-recalculate monthly contribution if targetGoalAmount changes and targetGoalDate exists
      if (fieldName === 'targetGoalAmount' && prev.categoryType === 'goal' && prev.targetGoalDate) {
        const autoContrib = calculateAutoMonthlyContribution(formatted, prev.targetGoalDate)
        if (autoContrib !== null) {
          updated.budget = autoContrib
        }
      }

      return updated
    })
  }

  const handleTargetDateChange = (val) => {
    setFormData(prev => {
      let updated = { ...prev, targetGoalDate: val }
      const autoContrib = calculateAutoMonthlyContribution(prev.targetGoalAmount, val)
      if (autoContrib !== null) {
        updated.budget = autoContrib
      }
      return updated
    })
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!formData.name.trim()) return

    onClose()
    const payload = {
      name: formData.name.trim(),
      color: formData.color,
      iconId: formData.iconId,
      budget: parseFormattedNumber(formData.budget),
      categoryType: formData.categoryType,
      targetGoalAmount: parseFormattedNumber(formData.targetGoalAmount),
      targetGoalDate: formData.targetGoalDate || null
    }

    if (isEditing) {
      onUpdateCategory?.({
        id: category.id,
        ...payload
      }).catch(err => {
        console.error('Failed to save category edit:', err)
      })
    } else {
      onAddCategory?.(payload).catch(err => {
        console.error('Failed to create category:', err)
      })
    }
  }

  const handleDelete = () => {
    if (!category?.id) return
    if (window.confirm('Are you sure you want to delete this category? This action cannot be undone.')) {
      onClose()
      onDeleteCategory(category.id).catch(err => {
        console.error('Failed to delete category:', err)
      })
    }
  }

  return createPortal(
    <div
      className="modal-backdrop z-50"
      onClick={onClose}
    >
      <div
        className="modal-content max-w-md bg-white dark:bg-slate-900 rounded-xl border border-gray-200 dark:border-slate-800 shadow-2xl p-6 w-full relative animate-in fade-in zoom-in-95 duration-200 !overflow-visible"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-3">
            <CategoryIcon
              categoryName={formData.name}
              color={formData.color}
              iconId={formData.iconId}
              size="w-7 h-7"
            />
            <h3 className="text-lg font-bold text-gray-900 dark:text-slate-100">
              {isEditing ? 'Edit Category' : 'Create Category'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Category Name */}
          <div>
            <label htmlFor="edit-cat-name" className="block text-xs font-semibold text-gray-700 dark:text-slate-300 mb-1">
              Name
            </label>
            <input
              type="text"
              id="edit-cat-name"
              value={formData.name}
              onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary font-medium text-gray-900 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-500"
              placeholder="Enter category name"
              required
            />
          </div>

          {/* Icon, Color & Category Type Selection Row */}
          <div className="flex items-center gap-3">
            {/* Icon Picker */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-slate-300 mb-1">
                Icon
              </label>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, showIconPicker: !prev.showIconPicker, showTypeDropdown: false }))}
                  className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg hover:border-gray-400 dark:hover:border-slate-600 transition-colors text-sm font-medium text-gray-800 dark:text-slate-100 cursor-pointer h-[38px]"
                >
                  <CategoryIcon
                    categoryName={formData.name}
                    color={formData.color}
                    iconId={formData.iconId}
                    size="w-5 h-5"
                  />
                  <span className="text-xs text-gray-400 dark:text-slate-500">▼</span>
                </button>

                {formData.showIconPicker && (
                  <div className="absolute top-full left-0 mt-1 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg shadow-xl z-20 w-64 max-h-48 overflow-y-auto p-2">
                    <div className="grid grid-cols-6 gap-1.5">
                      {iconMap.map((IconComponent, index) => (
                        <button
                          key={index}
                          type="button"
                          onClick={() => {
                            setFormData(prev => ({ ...prev, iconId: index, showIconPicker: false }))
                          }}
                          className={`p-2 rounded-lg border-2 transition-all flex items-center justify-center cursor-pointer ${formData.iconId === index
                            ? 'border-primary bg-primary/10'
                            : 'border-gray-100 dark:border-slate-800 hover:border-gray-300 dark:hover:border-slate-600'
                            }`}
                        >
                          <IconComponent
                            className="w-5 h-5"
                            style={{ color: formData.color }}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Color Picker Button */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-slate-300 mb-1">
                Color
              </label>
              <div className="flex items-center h-[38px]">
                <ColorPicker
                  label=""
                  color={formData.color}
                  onChange={(c) => setFormData(prev => ({ ...prev, color: c }))}
                  variant="inline"
                />
              </div>
            </div>

            {/* Category Type Dropdown */}
            <div className="flex-1">
              <label className="block text-xs font-semibold text-gray-700 dark:text-slate-300 mb-1">
                Type
              </label>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, showTypeDropdown: !prev.showTypeDropdown, showIconPicker: false }))}
                  className="flex items-center justify-between w-full px-3 py-2 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg hover:border-gray-400 dark:hover:border-slate-600 transition-colors text-xs font-semibold text-gray-800 dark:text-slate-100 cursor-pointer h-[38px]"
                >
                  <span>
                    {formData.categoryType === 'income'
                      ? 'Income Target'
                      : formData.categoryType === 'goal'
                        ? 'Savings Goal'
                        : 'Monthly Expense'}
                  </span>
                  <span className="text-xs text-gray-400 dark:text-slate-500">▼</span>
                </button>

                {formData.showTypeDropdown && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl shadow-xl z-20 overflow-hidden py-1">
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, categoryType: 'expense', showTypeDropdown: false }))}
                      className={`w-full px-3 py-2 text-xs font-semibold text-left flex items-center justify-between hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer ${formData.categoryType === 'expense' ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400' : 'text-gray-700 dark:text-slate-300'
                        }`}
                    >
                      <span>Monthly Expense</span>
                      {formData.categoryType === 'expense' && <span>✓</span>}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, categoryType: 'income', showTypeDropdown: false, color: prev.color === '#3b82f6' ? '#10b981' : prev.color }))}
                      className={`w-full px-3 py-2 text-xs font-semibold text-left flex items-center justify-between hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer ${formData.categoryType === 'income' ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' : 'text-gray-700 dark:text-slate-300'
                        }`}
                    >
                      <span>Income Target</span>
                      {formData.categoryType === 'income' && <span>✓</span>}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, categoryType: 'goal', showTypeDropdown: false }))}
                      className={`w-full px-3 py-2 text-xs font-semibold text-left flex items-center justify-between hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer ${formData.categoryType === 'goal' ? 'bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-400' : 'text-gray-700 dark:text-slate-300'
                        }`}
                    >
                      <span>Savings Goal</span>
                      {formData.categoryType === 'goal' && <span>✓</span>}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {formData.categoryType === 'goal' ? (
            <div className="p-3 bg-purple-50/60 dark:bg-purple-500/10 rounded-xl border border-purple-100 dark:border-purple-500/30 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="target-goal-amount" className="block text-xs font-semibold text-purple-900 dark:text-purple-300 mb-1">
                    Target Savings Goal
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-purple-700 dark:text-purple-400 pointer-events-none">$</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      id="target-goal-amount"
                      value={formData.targetGoalAmount}
                      onChange={(e) => handleCurrencyChange('targetGoalAmount', e.target.value)}
                      className="w-full pl-7 pr-3 py-2 text-sm bg-white dark:bg-slate-800 border border-purple-200 dark:border-purple-500/40 rounded-lg focus:ring-2 focus:ring-purple-500/20 focus:border-purple-600 font-medium text-gray-900 dark:text-slate-100"
                      placeholder="15,000.00"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="target-goal-date" className="block text-xs font-semibold text-purple-900 dark:text-purple-300 mb-1">
                    Target Date
                  </label>
                  <WheelDatePicker
                    value={formData.targetGoalDate}
                    onChange={handleTargetDateChange}
                    inputCls="w-full px-3 py-2 text-sm font-medium text-gray-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-purple-200 dark:border-purple-500/40 hover:border-purple-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500/20 text-center transition-colors cursor-pointer"
                    popoverPlacement="top"
                    align="right"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="monthly-contribution" className="block text-xs font-semibold text-purple-900 dark:text-purple-300">
                    Monthly Contribution
                  </label>
                  {formData.targetGoalDate && (
                    <span className="text-[11px] font-semibold text-purple-700 dark:text-purple-400">
                      × {getRemainingMonths(formData.targetGoalDate)} {getRemainingMonths(formData.targetGoalDate) === 1 ? 'month' : 'months'}
                      {formData.targetGoalAmount ? ` = $${formData.targetGoalAmount}` : ''}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-purple-700 dark:text-purple-400 pointer-events-none">$</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    id="monthly-contribution"
                    value={formData.budget}
                    onChange={(e) => handleCurrencyChange('budget', e.target.value)}
                    className="w-full pl-7 pr-3 py-2 text-sm bg-white dark:bg-slate-800 border border-purple-200 dark:border-purple-500/40 rounded-lg focus:ring-2 focus:ring-purple-500/20 focus:border-purple-600 font-medium text-gray-900 dark:text-slate-100"
                    placeholder="1,000.00"
                  />
                </div>
              </div>
            </div>
          ) : formData.categoryType === 'income' ? (
            /* Expected Monthly Income */
            <div className="p-3 bg-emerald-50/60 dark:bg-emerald-500/10 rounded-xl border border-emerald-100 dark:border-emerald-500/30">
              <label htmlFor="edit-budget" className="block text-xs font-semibold text-emerald-900 dark:text-emerald-300 mb-1">
                Expected Monthly Income Target
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-emerald-700 dark:text-emerald-400 pointer-events-none">$</span>
                <input
                  type="text"
                  inputMode="decimal"
                  id="edit-budget"
                  value={formData.budget}
                  onChange={(e) => handleCurrencyChange('budget', e.target.value)}
                  className="w-full pl-7 pr-3 py-2 text-sm bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-500/40 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 font-medium text-gray-900 dark:text-slate-100"
                  placeholder="4,000.00"
                />
              </div>
              {/* Clickable Suggestions Based on History */}
              {isEditing && historicalSuggestions.length > 0 && (
                <div className="mt-2 pt-1.5">
                  <div className="flex items-center gap-1 mb-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Based on history:</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {historicalSuggestions.map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => handleCurrencyChange('budget', opt.value.toFixed(2))}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white dark:bg-slate-800 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 hover:border-emerald-300 dark:hover:border-emerald-500/50 border border-emerald-200 dark:border-emerald-500/30 rounded-lg text-emerald-900 dark:text-emerald-200 transition-all cursor-pointer shadow-2xs active:scale-95"
                        title={`Set target to ${opt.label}: $${opt.value.toFixed(2)}`}
                      >
                        <span className="text-[10px] uppercase font-bold text-emerald-600/70 dark:text-emerald-400/80">{opt.label}:</span>
                        <span className="font-semibold">${formatNumberWithCommas(opt.value.toFixed(2))}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Monthly Budget */
            <div>
              <label htmlFor="edit-budget" className="block text-xs font-semibold text-gray-700 dark:text-slate-300 mb-1">
                Monthly Budget
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-gray-500 dark:text-slate-400 pointer-events-none">$</span>
                <input
                  type="text"
                  inputMode="decimal"
                  id="edit-budget"
                  value={formData.budget}
                  onChange={(e) => handleCurrencyChange('budget', e.target.value)}
                  className="w-full pl-7 pr-3 py-2 text-sm bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary font-medium text-gray-900 dark:text-slate-100"
                  placeholder="0.00"
                />
              </div>

              {/* Clickable Suggestions Based on History */}
              {isEditing && historicalSuggestions.length > 0 && (
                <div className="mt-2.5 pt-2 border-t border-gray-100 dark:border-slate-800">
                  <div className="flex items-center gap-1 mb-1.5 text-[11px] font-semibold text-gray-500 dark:text-slate-400">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                    <span>Suggest based on history:</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {historicalSuggestions.map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => handleCurrencyChange('budget', opt.value.toFixed(2))}
                        className="inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium bg-gray-50 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-500/15 hover:text-blue-700 dark:hover:text-blue-300 hover:border-blue-300 dark:hover:border-blue-500/40 border border-gray-200 dark:border-slate-700 rounded-lg text-gray-700 dark:text-slate-300 transition-all cursor-pointer shadow-2xs active:scale-95"
                        title={`Set budget to ${opt.label}: $${opt.value.toFixed(2)}`}
                      >
                        <span className="text-[10px] uppercase font-bold text-gray-400 dark:text-slate-500">{opt.label}:</span>
                        <span className="font-semibold text-gray-900 dark:text-slate-100">${formatNumberWithCommas(opt.value.toFixed(2))}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}


          {/* Footer Actions */}
          <div className="flex items-center justify-between pt-3 border-t border-gray-100 dark:border-slate-800 mt-4">
            {isEditing ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={loading}
                className="p-2 text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-500/15 rounded-lg transition-colors cursor-pointer"
                title="Delete Category"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            ) : <div />}

            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
              title={isEditing ? 'Save Changes' : 'Create Category'}
            >
              <Save className="w-4 h-4" />
              <span>{isEditing ? 'Save' : 'Create'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  )
}

export default CategoryModal
