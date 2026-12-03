import { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { X, Plus, Trash2, ChevronDown } from 'lucide-react'
import CategorySelector from './CategorySelector'
import { CategoryIcon } from '../../utils/categoryIcons'
import { setModalOpenState } from '../../App'

function parseMathAmount(val) {
  if (typeof val === 'number') return val
  if (!val || typeof val !== 'string') return 0
  
  let expr = val.split('=')[0].trim()
  expr = expr.replace(/[^0-9+*/.-]/g, '')
  if (!expr) return 0
  
  try {
    const tokens = expr.match(/[+-]?\s*\d+(?:\.\d+)?/g)
    if (tokens) {
      const sum = tokens.reduce((acc, token) => acc + parseFloat(token.replace(/\s+/g, '')), 0)
      return isNaN(sum) ? 0 : Math.round(sum * 100) / 100
    }
  } catch (e) {
    console.error('Error parsing math expression:', e)
  }
  const num = parseFloat(expr)
  return isNaN(num) ? 0 : num
}

export default function SplitTransactionModal({
  transaction,
  categories = [],
  onSaveSplit,
  onClose
}) {
  const originalAmount = useMemo(() => {
    return Math.abs(parseFloat(transaction?.amount) || 0)
  }, [transaction])

  const isExpense = (parseFloat(transaction?.amount) || 0) <= 0

  const [splits, setSplits] = useState([
    {
      id: '1',
      description: transaction?.description || transaction?.name || '',
      category: transaction?.category || '',
      categoryId: transaction?.categoryId || null,
      rawAmount: '',
      amount: 0,
      note: ''
    },
    {
      id: '2',
      description: transaction?.description || transaction?.name || '',
      category: '',
      categoryId: null,
      rawAmount: '',
      amount: 0,
      note: ''
    }
  ])

  const [activeCategoryIndex, setActiveCategoryIndex] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    setModalOpenState(true)
    return () => setModalOpenState(false)
  }, [])

  const totalAllocated = useMemo(() => {
    const sum = splits.reduce((acc, item) => {
      const parsed = parseMathAmount(item.rawAmount)
      return acc + parsed
    }, 0)
    return Math.round(sum * 100) / 100
  }, [splits])

  const remainingUnallocated = useMemo(() => {
    return Math.round((originalAmount - totalAllocated) * 100) / 100
  }, [originalAmount, totalAllocated])

  const handleUpdateSplit = (index, field, value) => {
    setSplits(prev => {
      const next = [...prev]
      const current = { ...next[index] }
      
      if (field === 'rawAmount') {
        current.rawAmount = value
        current.amount = parseMathAmount(value)
      } else {
        current[field] = value
      }
      
      next[index] = current
      return next
    })
  }

  const handleAddSplitRow = (withRemainder = false) => {
    const defaultAmt = withRemainder && remainingUnallocated > 0 ? remainingUnallocated.toFixed(2) : ''
    setSplits(prev => [
      ...prev,
      {
        id: Math.random().toString(36).substr(2, 9),
        description: transaction?.description || transaction?.name || '',
        category: '',
        categoryId: null,
        rawAmount: defaultAmt,
        amount: parseMathAmount(defaultAmt),
        note: ''
      }
    ])
  }

  const handleRemoveSplitRow = (index) => {
    if (splits.length <= 2) return
    setSplits(prev => prev.filter((_, i) => i !== index))
  }

  const handleSave = async () => {
    if (isSubmitting) return
    
    const formattedSplits = splits.map(s => {
      const calcAmt = parseMathAmount(s.rawAmount)
      const finalAmt = isExpense ? -Math.abs(calcAmt) : Math.abs(calcAmt)
      
      return {
        description: s.description || transaction?.description || transaction?.name || 'Split Item',
        category: s.category || '',
        categoryId: s.categoryId || null,
        amount: finalAmt,
        note: s.note || '',
        tags: transaction?.tags || ''
      }
    })

    setIsSubmitting(true)
    try {
      await onSaveSplit(transaction.id, formattedSplits)
      if (onClose) onClose()
    } catch (err) {
      console.error('Error submitting split transactions:', err)
    } finally {
      setIsSubmitting(false)
    }
  }

  const formatCurrency = (amt) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amt)
  }

  const getCategoryColor = (catName, catId) => {
    const cat = categories.find(c => c.id === catId || c.name === catName)
    return cat?.color || '#6b7280'
  }

  return createPortal(
    <div className="modal-backdrop z-50 flex items-center justify-center p-4 bg-black/40 dark:bg-black/60 backdrop-blur-sm fixed inset-0 overflow-y-auto" onClick={onClose}>
      <div 
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl shadow-xl overflow-hidden flex flex-col my-auto max-h-[90vh] text-slate-800 dark:text-slate-100"
        onClick={e => e.stopPropagation()}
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
            Split Transaction
          </h2>

          <div className="w-8 flex-shrink-0"></div>
        </div>

        {/* Main Split Rows Body */}
        <div className="px-4 py-4 overflow-y-auto space-y-4 flex-1">
          <div className="space-y-2.5">
            {splits.map((split, index) => {
              const matchedCat = categories.find(c => c.id === split.categoryId || c.name === split.category)
              const categoryColor = matchedCat?.color || getCategoryColor(split.category, split.categoryId)

              return (
                <div 
                  key={split.id}
                  className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100/80 dark:hover:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors"
                >
                  {/* Category Selector Field (Icon Only) */}
                  <div className="flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveCategoryIndex(index)}
                      title={split.category ? `Category: ${split.category}` : 'Select Category'}
                      className="w-9 h-9 flex items-center justify-center bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500 rounded-lg transition-colors shadow-sm cursor-pointer"
                    >
                      <CategoryIcon 
                        categoryName={split.category || 'Uncategorized'}
                        color={categoryColor}
                        iconId={matchedCat?.iconId}
                        size="w-5 h-5"
                      />
                    </button>
                  </div>

                  {/* Description Input */}
                  <div className="flex-1 min-w-0">
                    <input
                      type="text"
                      value={split.description}
                      onChange={e => handleUpdateSplit(index, 'description', e.target.value)}
                      placeholder="Line item description"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                  </div>

                  {/* Amount Input */}
                  <div className="w-24 sm:w-28 flex-shrink-0 relative">
                    <input
                      type="text"
                      value={split.rawAmount}
                      onChange={e => handleUpdateSplit(index, 'rawAmount', e.target.value)}
                      placeholder="0.00"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 text-right font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                  </div>

                  {/* Actions (Remove) */}
                  <div className="flex-shrink-0 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemoveSplitRow(index)}
                      disabled={splits.length <= 2}
                      className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 disabled:opacity-30 disabled:hover:text-slate-400 disabled:hover:bg-transparent rounded-md transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleAddSplitRow(false)}
              className="flex-1 py-2.5 border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-500/10 rounded-xl text-xs font-medium text-blue-600 dark:text-blue-400 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Split Line</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddSplitRow(true)}
              disabled={remainingUnallocated <= 0}
              className="flex-1 py-2.5 border border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 hover:bg-emerald-50/50 dark:hover:bg-emerald-500/10 disabled:opacity-40 disabled:hover:border-slate-300 dark:disabled:hover:border-slate-700 disabled:hover:bg-transparent rounded-xl text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Remainder</span>
            </button>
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
            onClick={handleSave}
            disabled={isSubmitting || remainingUnallocated !== 0 || splits.length < 2 || splits.some(s => parseMathAmount(s.rawAmount) <= 0)}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/20 disabled:opacity-50 rounded-xl text-xs font-semibold font-mono transition-all flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <span>Splitting...</span>
            ) : remainingUnallocated === 0 ? (
              <span>Save</span>
            ) : (
              <span>{formatCurrency(totalAllocated)} / {formatCurrency(originalAmount)}</span>
            )}
          </button>
        </div>

        {/* Nested Category Selector Modal */}
        {activeCategoryIndex !== null && (
          <CategorySelector
            categories={categories}
            selectedCategory={splits[activeCategoryIndex]?.category}
            onSelectCategory={(catName) => {
              const matchedCat = categories.find(c => c.name === catName)
              handleUpdateSplit(activeCategoryIndex, 'category', catName)
              handleUpdateSplit(activeCategoryIndex, 'categoryId', matchedCat ? matchedCat.id : null)
              setActiveCategoryIndex(null)
            }}
            onClose={() => setActiveCategoryIndex(null)}
            isNested={true}
          />
        )}
      </div>
    </div>,
    document.body
  )
}
