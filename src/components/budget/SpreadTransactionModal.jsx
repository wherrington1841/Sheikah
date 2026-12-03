import { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { X, Calendar, Check, Layers, ChevronRight } from 'lucide-react'
import CategorySelector from './CategorySelector'
import { CategoryIcon } from '../../utils/categoryIcons'
import { setModalOpenState } from '../../App'
import { parseLocalDate } from '../../utils/dateUtils'
import { MonthWheelPicker } from '../common/DateTimePickers'
import { format, addMonths } from 'date-fns'

function formatCurrency(val) {
  const num = typeof val === 'number' ? val : parseFloat(val) || 0
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2
  }).format(num)
}

export default function SpreadTransactionModal({
  transaction,
  categories = [],
  onSaveAmortization,
  onClose
}) {
  const [monthsCount, setMonthsCount] = useState(6)
  const [appendSuffix, setAppendSuffix] = useState(true)
  const [selectedCategory, setSelectedCategory] = useState(transaction?.category || '')
  const [selectedCategoryId, setSelectedCategoryId] = useState(transaction?.categoryId || null)
  const [showCategoryPicker, setShowCategoryPicker] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const originalAmount = Math.abs(parseFloat(transaction?.amount || 0))
  const originalDescription = transaction?.description || transaction?.name || 'Transaction'
  const parentDateStr = transaction?.date ? transaction.date.substring(0, 10) : format(new Date(), 'yyyy-MM-dd')

  useEffect(() => {
    setModalOpenState(true)
    return () => setModalOpenState(false)
  }, [])

  // Calculate the installments preview based on monthsCount, appendSuffix, category
  const installments = useMemo(() => {
    const count = Math.max(2, Math.min(36, parseInt(monthsCount, 10) || 2))
    const sign = (transaction?.amount || 0) < 0 ? -1 : 1
    const baseCents = Math.floor((originalAmount * 100) / count)
    const remainderCents = Math.round(originalAmount * 100) - (baseCents * count)

    const parentDate = parseLocalDate(parentDateStr)
    const items = []

    for (let i = 0; i < count; i++) {
      // Calculate date i months ahead
      const itemDateObj = addMonths(parentDate, i)
      const itemDateStr = format(itemDateObj, 'yyyy-MM-dd')

      // Distribute penny remainder on the first installment
      const cents = i === 0 ? baseCents + remainderCents : baseCents
      const amountVal = (cents / 100) * sign

      const desc = appendSuffix ? `${originalDescription} (${i + 1}/${count})` : originalDescription

      items.push({
        index: i + 1,
        date: itemDateStr,
        description: desc,
        amount: amountVal,
        category: selectedCategory,
        categoryId: selectedCategoryId
      })
    }

    return items
  }, [originalAmount, monthsCount, parentDateStr, appendSuffix, originalDescription, selectedCategory, selectedCategoryId, transaction])

  const handleConfirm = async () => {
    if (!onSaveAmortization || isSubmitting) return
    setIsSubmitting(true)
    try {
      await onSaveAmortization(transaction.id, installments)
    } catch (err) {
      console.error('Error amortizing transaction:', err)
    } finally {
      setIsSubmitting(false)
    }
  }

  const matchedCat = categories.find(c => c.id === selectedCategoryId || c.name === selectedCategory)

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Modal Card */}
      <div
        className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-800 dark:text-slate-100 z-10 flex flex-col my-auto max-h-[90vh]"
      >
        {/* Header */}
        <div className="relative flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer flex-shrink-0 -ml-1"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>

          <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 text-center flex-1 mx-4">
            Spread Across Months
          </h2>

          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 font-mono flex-shrink-0">
            {formatCurrency(originalAmount)}
          </span>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Single Inputs Row: Category, Months, & Numbering Suffix */}
          <div className="grid grid-cols-3 gap-2.5">
            {/* Category Picker Button */}
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5 truncate">
                Category
              </label>
              <button
                type="button"
                onClick={() => setShowCategoryPicker(true)}
                className="w-full flex items-center justify-between bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600 px-2.5 py-2 rounded-xl transition-colors cursor-pointer text-left h-[38px]"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <CategoryIcon
                    categoryName={selectedCategory || 'Uncategorized'}
                    color={matchedCat?.color}
                    iconId={matchedCat?.iconId}
                    size="w-4 h-4"
                  />
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                    {selectedCategory || 'Uncategorized'}
                  </span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
              </button>
            </div>

            {/* Number of Months Field */}
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5 truncate">
                Months
              </label>
              <MonthWheelPicker
                value={monthsCount}
                onChange={(num) => setMonthsCount(num)}
                min={2}
                max={36}
              />
            </div>

            {/* Numbering Suffix Toggle */}
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5 truncate">
                Numbering
              </label>
              <button
                type="button"
                onClick={() => setAppendSuffix(prev => !prev)}
                className="w-full flex items-center justify-between bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600 px-2.5 py-2 rounded-xl transition-colors cursor-pointer h-[38px]"
                title="Append (1/N, 2/N...) to descriptions"
              >
                <span className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                  Add (1/N)
                </span>
                <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors flex-shrink-0 ml-1 ${appendSuffix ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                  }`}>
                  {appendSuffix && <Check className="w-3 h-3" />}
                </div>
              </button>
            </div>
          </div>

          {/* Monthly Preview List */}
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium px-1">
              <span>Preview Monthly Installments</span>
              <span>{formatCurrency(Math.abs(installments[0]?.amount || 0))}/mo</span>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 bg-slate-50/50 dark:bg-slate-800/40 max-h-48 overflow-y-auto">
              {installments.map(item => (
                <div key={item.index} className="p-2.5 flex items-center justify-between text-xs hover:bg-white dark:hover:bg-slate-800 transition-colors">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 text-center text-slate-400 dark:text-slate-500 font-mono text-[11px]">
                      {item.index}.
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {item.description}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {item.date}
                      </p>
                    </div>
                  </div>
                  <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono flex-shrink-0 ml-2">
                    {formatCurrency(Math.abs(item.amount))}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer -ml-1"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isSubmitting || installments.length < 2}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold transition-all shadow-md shadow-blue-600/20 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <span>Creating...</span>
            ) : (
              <span>Spread Across {monthsCount} Months</span>
            )}
          </button>
        </div>

        {/* Category Selector Modal */}
        {showCategoryPicker && (
          <CategorySelector
            categories={categories}
            selectedCategory={selectedCategory}
            onSelectCategory={(catName) => {
              const matched = categories.find(c => c.name === catName)
              setSelectedCategory(catName)
              setSelectedCategoryId(matched ? matched.id : null)
              setShowCategoryPicker(false)
            }}
            onClose={() => setShowCategoryPicker(false)}
            isNested={true}
          />
        )}
      </div>
    </div>,
    document.body
  )
}
