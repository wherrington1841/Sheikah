import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { format } from 'date-fns'
import { Trash2, Tag, Hash, ToggleLeft, Plus, Check, X, Landmark, GitFork, Layers } from 'lucide-react'
import CategorySelector from './CategorySelector'
import SplitTransactionModal from './SplitTransactionModal'
import SpreadTransactionModal from './SpreadTransactionModal'
import Dropdown from '../common/Dropdown'
import { setModalOpenState } from '../../App'
import { DatePicker, TimePicker } from '../common/DateTimePickers'
import { parseLocalDate } from '../../utils/dateUtils'

function TransactionModal({
  transaction = null, // null for create mode, object for edit mode
  categories,
  plaidConnections = [],
  onAddTransaction,
  onUpdateTransaction,
  onUpdateTransactionOptimistically,
  onDeleteTransaction,
  onSplitTransaction,
  onAmortizeTransaction,
  onClose = null, // null for full page mode, function for modal mode
}) {
  const isEditMode = !!transaction
  const isModalMode = !!onClose
  const isReviewed = isEditMode && transaction ? (transaction.reviewed === true || transaction.reviewed === 'true' || transaction.reviewed === 1 || transaction.reviewed === '1') : true
  const [showSplitModal, setShowSplitModal] = useState(false)

  const [formData, setFormData] = useState({
    date: format(new Date(), 'yyyy-MM-dd'),
    type: 'regular',
    amount: '',
    description: '',
    originalDescription: '',
    category: '',
    status: 'posted',
    tags: '',
    excluded: false,
    note: '',
    costBasis: '',
    netGain: '',
    reviewed: true, // Default to true for manual additions
  })

  const [showCategoryPicker, setShowCategoryPicker] = useState(false)
  const [showSpreadModal, setShowSpreadModal] = useState(false)
  const [errors, setErrors] = useState({})
  const [editingField, setEditingField] = useState(null)
  const [hasChanges, setHasChanges] = useState(false)
  const [originalData, setOriginalData] = useState({})
  const [isLoading, setIsLoading] = useState(false)

  // Initialize form with transaction data in edit mode
  useEffect(() => {
    if (isEditMode && transaction) {
      const isReviewedValue = transaction.reviewed !== undefined
        ? (transaction.reviewed === true || transaction.reviewed === 'true' || transaction.reviewed === 1 || transaction.reviewed === '1')
        : true

      const initialData = {
        date: transaction.date || '',
        type: transaction.type || 'regular',
        amount: transaction.amount ? transaction.amount.toString() : '',
        description: transaction.description || '',
        originalDescription: transaction.originalDescription || transaction.description || '',
        category: transaction.category || '',
        status: transaction.status || 'posted',
        tags: transaction.tags || '',
        excluded: transaction.type === 'internal transfer' ? true : (transaction.excluded || false),
        recurring: transaction.recurring || false,
        institutionName: transaction.institutionName || transaction.institution || '',
        accountId: transaction.accountId || '',
        note: transaction.note || '',
        costBasis: transaction.costBasis !== undefined && transaction.costBasis !== null ? transaction.costBasis.toString() : '',
        netGain: transaction.netGain !== undefined && transaction.netGain !== null ? transaction.netGain.toString() : '',
        reviewed: isReviewedValue,
      }

      setFormData(initialData)
      setOriginalData(initialData)
      setHasChanges(false)
    } else {
      // Reset to default for new transactions  
      const defaultData = {
        date: format(new Date(), 'yyyy-MM-dd'),
        type: 'regular',
        amount: '',
        description: '',
        originalDescription: '',
        category: '',
        status: 'posted',
        tags: '',
        excluded: false,
        recurring: false,
        institutionName: '',
        accountId: '',
        note: '',
        costBasis: '',
        netGain: '',
        reviewed: true, // Default to true for manual additions
      }
      setFormData(defaultData)
      setOriginalData(defaultData)
      setHasChanges(!isEditMode) // New transactions always have changes
    }
  }, [transaction, isEditMode])

  // Track modal open state for global scroll control
  useEffect(() => {
    if (isModalMode) {
      setModalOpenState(true)
      return () => setModalOpenState(false)
    }
  }, [isModalMode])


  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    const newValue = type === 'checkbox' ? checked : value

    setFormData(prev => {
      let updated = { ...prev, [name]: newValue }

      // Auto-set excluded to true for internal transfer transactions
      if (name === 'type') {
        if (newValue === 'internal transfer') {
          updated = { ...updated, excluded: true }
        }
      }

      // Check if data has changed from original
      setHasChanges(JSON.stringify(updated) !== JSON.stringify(originalData))
      return updated
    })

    // Clear error when user starts typing
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }))
    }
  }

  // Helper to update individual field and track changes (without closing edit mode)
  const updateFieldValue = (fieldName, value) => {
    setFormData(prev => {
      let updated = { ...prev, [fieldName]: value }

      // Auto-set excluded to true for internal transfer transactions
      if (fieldName === 'type') {
        if (value === 'internal transfer') {
          updated = { ...updated, excluded: true }
        }
      }

      // Check if data has changed from original
      setHasChanges(JSON.stringify(updated) !== JSON.stringify(originalData))
      return updated
    })
  }

  // Helper to close editing field
  const closeEditingField = () => {
    setEditingField(null)
  }

  const validate = () => {
    const newErrors = {}

    if (formData.amount === '' || formData.amount === null || formData.amount === undefined || isNaN(parseFloat(formData.amount)) || parseFloat(formData.amount) === 0) {
      newErrors.amount = 'Please enter a valid amount'
    }

    const hasDescription = formData.description.trim() || formData.originalDescription || (transaction && (transaction.originalDescription || transaction.description))
    if (!hasDescription) {
      newErrors.description = 'Please enter a description'
    }

    // Only require category for regular transactions
    if (formData.type === 'regular' && !formData.category.trim()) {
      newErrors.category = 'Please enter a category'
    }

    if (!formData.date) {
      newErrors.date = 'Please select a date'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!validate()) {
      return
    }

    try {
      setIsLoading(true)

      if (isEditMode) {
        // Find the category ID for the selected category (for regular and savings outflow transactions)
        const isCategorizable = formData.type === 'regular' || formData.type === 'income' || formData.type === 'savings outflow' || formData.type === 'savings_outflow'
        const selectedCategory = isCategorizable ? categories.find(cat => cat.name === formData.category) : null

        // Update existing transaction
        const finalDescription = formData.description.trim() || formData.originalDescription || transaction.originalDescription || transaction.description || ''
        const updatedTransaction = {
          ...transaction,
          date: formData.date,
          type: formData.type,
          amount: parseFloat(formData.amount),
          description: finalDescription,
          originalDescription: formData.originalDescription || transaction.originalDescription || finalDescription,
          category: isCategorizable ? formData.category : '',
          categoryId: selectedCategory?.id || null,
          status: formData.status,
          tags: formData.tags,
          excluded: formData.excluded, // Always use form's excluded value
          recurring: formData.recurring,
          accountId: formData.accountId,
          note: formData.note,
          reviewed: formData.reviewed, // Preserve reviewed status
        }

        if (onUpdateTransactionOptimistically) {
          onUpdateTransactionOptimistically(updatedTransaction)
        } else {
          await onUpdateTransaction(updatedTransaction)
        }

        // Close modal after successful update
        if (onClose) {
          handleModalClose()
        }
      } else {
        // Find the category ID for the selected category (for regular and savings outflow transactions)
        const isCategorizable = formData.type === 'regular' || formData.type === 'income' || formData.type === 'savings outflow' || formData.type === 'savings_outflow'
        const selectedCategory = isCategorizable ? categories.find(cat => cat.name === formData.category) : null

        // Create new transaction
        const finalDescription = formData.description.trim() || formData.originalDescription || ''
        const parsedCostBasis = formData.costBasis !== '' && formData.costBasis !== null && !isNaN(parseFloat(formData.costBasis)) ? parseFloat(formData.costBasis) : null
        const parsedAmount = parseFloat(formData.amount) || 0
        const calculatedNetGain = parsedCostBasis !== null ? (parsedAmount - parsedCostBasis) : (formData.type === 'income' ? parsedAmount : null)

        const newTransaction = {
          id: Date.now().toString(),
          ...formData,
          description: finalDescription,
          originalDescription: formData.originalDescription || finalDescription,
          categoryId: selectedCategory?.id || null,
          category: isCategorizable ? formData.category : '',
          excluded: formData.excluded, // Always use form's excluded value
          amount: parsedAmount,
          costBasis: parsedCostBasis,
          netGain: calculatedNetGain,
          reviewed: formData.reviewed, // Include reviewed status
          createdAt: new Date().toISOString(),
        }

        await onAddTransaction(newTransaction)

        // Reset form after successful add (for modal mode, close instead)
        if (isModalMode && onClose) {
          handleModalClose()
        } else {
          setFormData({
            type: 'regular',
            amount: '',
            description: '',
            category: '',
            date: format(new Date(), 'yyyy-MM-dd'),
            status: 'posted',
            tags: '',
            excluded: false,
            recurring: false,
            accountId: '',
            note: '',
            reviewed: true, // Reset to true for new transactions
          })
          setErrors({})
          setHasChanges(false)
        }
      }
    } catch (error) {
      console.error('Error saving transaction:', error)
      // Could add error state/notification here
    } finally {
      setIsLoading(false)
    }
  }

  const handleDelete = async () => {
    if (window.confirm('Are you sure you want to delete this transaction? This action cannot be undone.')) {
      await onDeleteTransaction(transaction.id)
    }
  }

  // Save changes when modal is closed
  const saveChangesOnClose = async () => {
    if (!isEditMode || !transaction || !hasChanges) return

    try {
      // Find the category ID for the selected category (for regular and savings outflow transactions)
      const isCategorizable = formData.type === 'regular' || formData.type === 'income' || formData.type === 'savings outflow' || formData.type === 'savings_outflow'
      const selectedCategory = isCategorizable ? categories.find(cat => cat.name === formData.category) : null

      const parsedCostBasis = formData.costBasis !== '' && formData.costBasis !== null && !isNaN(parseFloat(formData.costBasis)) ? parseFloat(formData.costBasis) : null
      const parsedAmount = parseFloat(formData.amount) || 0
      const calculatedNetGain = parsedCostBasis !== null ? (parsedAmount - parsedCostBasis) : (formData.type === 'income' ? parsedAmount : null)

      // Update existing transaction
      const finalDescription = formData.description.trim() || formData.originalDescription || transaction.originalDescription || transaction.description || ''
      const updatedTransaction = {
        ...transaction,
        date: formData.date,
        type: formData.type,
        amount: parsedAmount,
        costBasis: parsedCostBasis,
        netGain: calculatedNetGain,
        description: finalDescription,
        originalDescription: formData.originalDescription || transaction.originalDescription || finalDescription,
        category: isCategorizable ? formData.category : '',
        categoryId: selectedCategory?.id || null,
        status: formData.status,
        tags: formData.tags,
        excluded: formData.excluded, // Always use form's excluded value
        recurring: formData.recurring,
        accountId: formData.accountId,
        note: formData.note,
        reviewed: formData.reviewed, // Preserve reviewed status
      }

      if (onUpdateTransactionOptimistically) {
        onUpdateTransactionOptimistically(updatedTransaction)
      } else {
        await onUpdateTransaction(updatedTransaction)
      }
    } catch (error) {
      console.error('Error saving transaction on close:', error)
    }
  }

  // Helper function for editing fields
  const startEditing = (field) => {
    setEditingField(field)
  }

  const handleReview = async () => {
    if (!validate()) return

    try {
      setIsLoading(true)
      const isCategorizable = formData.type === 'regular' || formData.type === 'income' || formData.type === 'savings outflow' || formData.type === 'savings_outflow'
      const selectedCategory = isCategorizable ? categories.find(cat => cat.name === formData.category) : null

      const parsedCostBasis = formData.costBasis !== '' && formData.costBasis !== null && !isNaN(parseFloat(formData.costBasis)) ? parseFloat(formData.costBasis) : null
      const parsedAmount = parseFloat(formData.amount) || 0
      const calculatedNetGain = parsedCostBasis !== null ? (parsedAmount - parsedCostBasis) : (formData.type === 'income' ? parsedAmount : null)

      const finalDescription = formData.description.trim() || formData.originalDescription || transaction?.originalDescription || transaction?.description || ''
      const updatedTransaction = {
        ...transaction,
        date: formData.date,
        type: formData.type,
        amount: parsedAmount,
        costBasis: parsedCostBasis,
        netGain: calculatedNetGain,
        description: finalDescription,
        originalDescription: formData.originalDescription || transaction?.originalDescription || finalDescription,
        category: isCategorizable ? formData.category : '',
        categoryId: selectedCategory?.id || null,
        status: formData.status,
        tags: formData.tags,
        excluded: formData.excluded,
        recurring: formData.recurring,
        accountId: formData.accountId,
        note: formData.note,
        reviewed: true,
      }

      setHasChanges(false)

      if (onUpdateTransactionOptimistically) {
        onUpdateTransactionOptimistically(updatedTransaction)
      } else if (onUpdateTransaction) {
        await onUpdateTransaction(updatedTransaction)
      }

      if (onClose) {
        onClose()
      }
    } catch (error) {
      console.error('Error reviewing transaction:', error)
    } finally {
      setIsLoading(false)
    }
  }

  // Handle modal close with save
  const handleModalClose = () => {
    if (isEditMode && hasChanges) {
      // Fire off save in background - don't wait for it
      saveChangesOnClose()
    }
    if (onClose) {
      onClose()
    }
  }

  const getCategoryColor = (categoryName) => {
    const category = categories.find(cat => cat.name === categoryName)
    return category?.color || '#6b7280'
  }

  const transactionTypes = [
    { value: 'regular', label: 'Regular' },
    { value: 'income', label: 'Income' },
    { value: 'savings outflow', label: 'Savings Outflow' },
    { value: 'internal transfer', label: 'Internal Transfer' },
    { value: 'investment_trade', label: 'Investment Trade' },
  ]

  const statusOptions = [
    { value: 'posted', label: 'Posted' },
    { value: 'pending', label: 'Pending' },
    { value: 'cleared', label: 'Cleared' },
  ]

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
    { value: '', label: 'Unassigned / Default', color: '#94A3B8', accountId: '' }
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
          accountId: accId,
          color: accountColor
        })
      }
    })
  })

  if (formData.accountId && !seenAccountValues.has(formData.accountId)) {
    accountOptions.push({
      value: formData.accountId,
      label: 'Account (' + formData.accountId.slice(0, 8) + ')',
      accountId: formData.accountId,
      color: getAccountOptionColor(formData.accountId, formData.accountId, effectivePlaidConnections)
    })
  }

  const handleAccountSelect = (val) => {
    setFormData(prev => {
      const updated = {
        ...prev,
        accountId: val
      }
      setHasChanges(JSON.stringify(updated) !== JSON.stringify(originalData))
      return updated
    })
  }

  // Handle Enter key to trigger review / submit when not actively editing an input field or picking category
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (showCategoryPicker) {
        return
      }

      if (e.key === 'Enter' && !editingField) {
        // Ensure active element isn't an input/textarea/select
        const activeTag = document.activeElement?.tagName?.toLowerCase()
        if (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select') {
          return
        }
        e.preventDefault()
        if (isEditMode && !isReviewed) {
          handleReview()
        } else if (!isEditMode) {
          handleSubmit(e)
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [editingField, showCategoryPicker, isEditMode, isReviewed, handleReview, handleSubmit])

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount || 0)
  }

  const isValid = (() => {
    const hasValidAmount = formData.amount !== '' && formData.amount !== null && formData.amount !== undefined && !isNaN(parseFloat(formData.amount)) && parseFloat(formData.amount) !== 0
    const hasDescription = !!(formData.description.trim() || formData.originalDescription || (transaction && (transaction.originalDescription || transaction.description)))
    const hasValidCategory = formData.type !== 'regular' || !!formData.category.trim()
    const hasDate = !!formData.date
    return hasValidAmount && hasDescription && hasValidCategory && hasDate
  })()

  const content = (
    <>
      {/* Compact Centered Form */}
      <div className="p-4 sm:p-5 relative" onClick={() => closeEditingField()}>
        {onClose && (
          <button
            type="button"
            onClick={handleModalClose}
            className="absolute top-3.5 left-3.5 p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer z-10"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        )}
        {/* Centered Main Fields */}
        <div className="flex flex-col items-center text-center space-y-2.5 mb-4 px-8 sm:px-10">
          {/* Description - Centered */}
          <div className="flex flex-col items-center max-w-md w-full min-h-[36px] cursor-pointer" onClick={(e) => { e.stopPropagation(); startEditing('description'); }}>
            {editingField === 'description' ? (
              <textarea
                value={formData.description}
                onChange={(e) => updateFieldValue('description', e.target.value)}
                onFocus={(e) => {
                  const len = e.target.value.length
                  e.target.setSelectionRange(len, len)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    e.target.blur()
                  } else if (e.key === 'Tab' && !e.shiftKey) {
                    e.preventDefault()
                    setEditingField('amount')
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                onBlur={closeEditingField}
                rows={1}
                onInput={(e) => {
                  e.target.style.height = 'auto'
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 60)}px`
                }}
                ref={(el) => {
                  if (el) {
                    el.style.height = 'auto'
                    el.style.height = `${Math.min(el.scrollHeight, 60)}px`
                  }
                }}
                className="w-full px-3 py-1 bg-white dark:bg-slate-800 border border-blue-500 rounded-lg text-slate-800 dark:text-slate-100 text-center text-lg font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/50 shadow-sm resize-none break-words leading-tight max-h-[60px] overflow-y-auto scrollbar-hide"
                placeholder={formData.originalDescription || 'Enter description'}
                tabIndex={1}
                autoFocus
              />
            ) : (
              <div
                className="w-full min-h-[36px] px-3 py-0.5 text-lg sm:text-xl font-medium text-slate-800 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 transition-colors rounded-lg hover:bg-slate-100/60 dark:hover:bg-slate-800/60 text-center break-words [overflow-wrap:anywhere] whitespace-normal leading-tight flex items-center justify-center"
                title={formData.description || formData.originalDescription || ''}
              >
                {formData.description || formData.originalDescription || 'Tap to add description'}
              </div>
            )}
            {errors.description && (
              <div className="text-red-500 dark:text-red-400 text-xs text-center mt-0.5 font-medium">{errors.description}</div>
            )}
          </div>

          {/* Amount - Large and Centered */}
          <div className="inline-flex flex-col items-center min-h-[44px] cursor-pointer" onClick={(e) => { e.stopPropagation(); startEditing('amount'); }}>
            {editingField === 'amount' ? (
              <input
                type="number"
                step="0.01"
                value={formData.amount}
                onChange={(e) => updateFieldValue('amount', e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    e.target.blur()
                  } else if (e.key === 'Tab' && !e.shiftKey) {
                    e.preventDefault()
                    closeEditingField()
                    setTimeout(() => {
                      const dateBtn = document.querySelector('[aria-label="Select date"]') || document.querySelector('.date-picker-button') || document.querySelector('[tabindex="3"]')
                      dateBtn?.focus()
                    }, 0)
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                onBlur={closeEditingField}
                className="h-[44px] px-3 bg-white dark:bg-slate-800 border border-blue-500 rounded text-slate-900 dark:text-slate-100 text-center text-3xl font-bold w-full max-w-xs focus:outline-none focus:ring-2 focus:ring-blue-500/50 shadow-sm"
                placeholder="0.00"
                tabIndex={2}
                autoFocus
              />
            ) : (
              <div className="inline-flex items-center justify-center h-[44px] px-3 text-3xl sm:text-4xl font-bold text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 transition-colors rounded-lg hover:bg-slate-100/60 dark:hover:bg-slate-800/60">
                {formatCurrency(formData.amount)}
              </div>
            )}
            {errors.amount && (
              <div className="text-red-500 dark:text-red-400 text-xs text-center mt-0.5 font-medium">{errors.amount}</div>
            )}
          </div>

          {/* Date & Time Inputs - Side by Side */}
          <div className="flex flex-col items-center min-h-[36px] space-y-1 w-full">
            <div className="flex items-center justify-center gap-2 w-full max-w-[240px] sm:max-w-[260px] mx-auto">
              <DatePicker
                value={formData.date ? format(parseLocalDate(formData.date), 'yyyy-MM-dd') : ''}
                tabIndex={3}
                onChange={(newDate) => {
                  let timePart = ''
                  if (formData.date && formData.date.includes('T')) {
                    timePart = formData.date.split('T')[1]
                  } else if (formData.date && formData.date.includes(' ')) {
                    timePart = formData.date.split(' ')[1]
                  }
                  if (timePart) {
                    updateFieldValue('date', `${newDate}T${timePart}`)
                  } else {
                    updateFieldValue('date', newDate)
                  }
                }}
                containerCls="flex-1 min-w-0"
                inputCls="w-full h-[34px] sm:h-[36px] pl-2.5 pr-6 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-500 rounded-lg text-slate-800 dark:text-slate-100 text-center text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/50 shadow-sm transition-colors"
                required={true}
              />
              <TimePicker
                value={(() => {
                  if (!formData.date) return ''
                  let timeStr = ''
                  if (formData.date.includes('T')) {
                    timeStr = formData.date.split('T')[1]
                  } else if (formData.date.includes(' ')) {
                    timeStr = formData.date.split(' ')[1]
                  }
                  if (!timeStr) return ''
                  const parts = timeStr.split(':')
                  if (parts.length >= 2) {
                    return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`
                  }
                  return ''
                })()}
                tabIndex={4}
                onChange={(newTime) => {
                  const datePart = formData.date ? format(parseLocalDate(formData.date), 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd')
                  if (!newTime) {
                    // Clear time portion, keeping only YYYY-MM-DD date
                    updateFieldValue('date', datePart)
                    return
                  }
                  let secondPart = '00'
                  if (formData.date) {
                    let timeStr = ''
                    if (formData.date.includes('T')) timeStr = formData.date.split('T')[1]
                    else if (formData.date.includes(' ')) timeStr = formData.date.split(' ')[1]
                    if (timeStr) {
                      const parts = timeStr.split(':')
                      if (parts.length >= 3) {
                        secondPart = parts[2].substring(0, 2)
                      }
                    }
                  }
                  updateFieldValue('date', `${datePart}T${newTime}:${secondPart}`)
                }}
                align="right"
                containerCls="flex-1 min-w-0"
                inputCls="w-full h-[34px] sm:h-[36px] pl-2.5 pr-6 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-500 rounded-lg text-slate-800 dark:text-slate-100 text-center text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/50 shadow-sm transition-colors"
              />
            </div>
            {errors.date && (
              <div className="text-red-500 dark:text-red-400 text-xs text-center mt-0.5 font-medium">{errors.date}</div>
            )}
          </div>
        </div>

        {/* Bottom Section */}
        <div className="space-y-2">
          {/* Transaction Type */}
          <div className="flex items-center justify-between p-2 px-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-all">
            <div className="flex items-center">
              <Hash className="w-4 h-4 mr-2 text-blue-600 dark:text-blue-400" />
              <span className="text-slate-600 dark:text-slate-300 text-sm font-medium">Type:</span>
            </div>
            <div className="flex items-center gap-2">
              <Dropdown
                value={formData.type}
                onChange={(val) => updateFieldValue('type', val)}
                options={transactionTypes}
                triggerCls="inline-flex items-center justify-between gap-1.5 px-3 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-500/50 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-sm font-medium text-slate-800 dark:text-slate-100 transition-all shadow-2xs cursor-pointer min-w-[130px]"
                listCls="absolute right-0 z-50 mt-1 w-44 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl overflow-hidden animate-fade-in"
                itemCls="w-full flex items-center justify-between px-3.5 py-2 text-xs font-medium text-left transition-colors"
              />
            </div>
          </div>

          {/* Category Row */}
          <div className={`flex flex-col transition-all duration-200 ${(formData.type !== 'regular' && formData.type !== 'income' && formData.type !== 'savings outflow') ? 'opacity-40 pointer-events-none' : ''}`}>
            <div className="flex items-center justify-between p-2 px-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-all">
              <div className="flex items-center">
                <Tag className="w-4 h-4 mr-2 text-blue-600 dark:text-blue-400" />
                <span className="text-slate-600 dark:text-slate-300 text-sm font-medium">Category:</span>
              </div>
              <div className="flex items-center gap-2">
                {(formData.type !== 'regular' && formData.type !== 'income' && formData.type !== 'savings outflow') ? (
                  <button
                    disabled
                    className="px-3 py-1 text-sm text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full cursor-not-allowed italic"
                  >
                    Not Applicable
                  </button>
                ) : formData.category ? (
                  <button
                    onClick={() => setShowCategoryPicker(true)}
                    className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium text-white cursor-pointer hover:opacity-80 transition-opacity shadow-sm"
                    style={{ backgroundColor: getCategoryColor(formData.category) }}
                  >
                    {formData.category}
                  </button>
                ) : (
                  <button
                    onClick={() => setShowCategoryPicker(true)}
                    className="px-3 py-1 text-sm text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-500/15 transition-colors border border-blue-300 dark:border-blue-500/40 rounded-full"
                  >
                    Set Category
                  </button>
                )}
              </div>
            </div>
          {errors.category && (
            <div className="text-red-500 dark:text-red-400 text-xs text-right mt-1 px-1 font-medium">{errors.category}</div>
          )}
        </div>

        {/* Cost Basis & Net Realized Gain Row (for Income / Investment Sales) */}
        {(formData.type === 'income' || formData.type === 'investment_trade' || formData.category === 'Investment Income') && (
          <div className="flex flex-col p-2.5 px-3 bg-gradient-to-r from-emerald-50/60 to-blue-50/60 dark:from-emerald-500/10 dark:to-blue-500/10 border border-emerald-200/80 dark:border-emerald-500/30 rounded-lg space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <Landmark className="w-4 h-4 mr-2 text-emerald-600 dark:text-emerald-400" />
                <span className="text-slate-700 dark:text-slate-200 text-sm font-medium">Cost Basis (Purchase Cost):</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="text-slate-500 dark:text-slate-400 text-sm">$</span>
                <input
                  type="number"
                  step="0.01"
                  value={formData.costBasis || ''}
                  onChange={(e) => updateFieldValue('costBasis', e.target.value)}
                  placeholder={formData.amount || '0.00'}
                  className="w-28 h-7 px-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 text-right text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                />
              </div>
            </div>
            {(() => {
              const proceeds = parseFloat(formData.amount || 0);
              const basis = formData.costBasis !== '' && formData.costBasis !== null && !isNaN(parseFloat(formData.costBasis))
                ? parseFloat(formData.costBasis)
                : null;
              if (basis === null) return null;
              const net = proceeds - basis;
              const pct = basis > 0 ? ((net / basis) * 100).toFixed(1) : '0.0';
              const isProfitable = net >= 0;
              return (
                <div className="flex items-center justify-between text-xs font-semibold pt-1 border-t border-emerald-200/60 dark:border-emerald-500/30">
                  <span className="text-slate-600 dark:text-slate-300">Net Realized Income:</span>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full ${isProfitable ? 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300' : 'bg-red-100 dark:bg-red-500/15 text-red-800 dark:text-red-300'}`}>
                    {isProfitable ? '+' : ''}{formatCurrency(net)} ({isProfitable ? '+' : ''}{pct}%)
                  </span>
                </div>
              );
            })()}
          </div>
        )}

          {/* Excluded Row */}
          <div className={`flex items-center justify-between p-2 px-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg transition-all duration-200 ${formData.type !== 'regular' ? 'opacity-50' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}>
            <div className="flex items-center">
              <ToggleLeft className="w-4 h-4 mr-2 text-blue-600 dark:text-blue-400" />
              <span className="text-slate-600 dark:text-slate-300 text-sm font-medium">Excluded:</span>
            </div>
            <label className={`flex items-center ${formData.type !== 'regular' ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
              <input
                type="checkbox"
                name="excluded"
                checked={formData.excluded}
                onChange={handleChange}
                disabled={formData.type !== 'regular'}
                className="sr-only"
              />
              <div className={`relative w-10 h-6 rounded-full transition-all ${formData.excluded ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600'}`}>
                <div className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${formData.excluded ? 'translate-x-4' : 'translate-x-0'}`}></div>
              </div>
            </label>
          </div>

          {/* Account Row - Positioned at bottom of form & locked in edit mode */}
          <div className={`flex items-center justify-between p-2 px-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg transition-all ${isEditMode ? 'opacity-75' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
            <div className="flex items-center">
              <Landmark className="w-4 h-4 mr-2 text-blue-600 dark:text-blue-400" />
              <span className="text-slate-600 dark:text-slate-300 text-sm font-medium">Account:</span>
            </div>
            <div className="flex items-center gap-2">
              <Dropdown
                value={formData.accountId}
                onChange={handleAccountSelect}
                options={accountOptions}
                disabled={isEditMode}
                triggerCls={`inline-flex items-center justify-between gap-1.5 px-3 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-500/50 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-sm font-medium text-slate-800 dark:text-slate-100 transition-all shadow-2xs ${isEditMode ? 'cursor-not-allowed opacity-75 bg-slate-100 dark:bg-slate-800' : 'cursor-pointer'} min-w-[160px]`}
                listCls="absolute right-0 z-[100] mt-1 w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl overflow-hidden animate-fade-in"
                itemCls="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-left transition-colors"
              />
            </div>
          </div>

          {/* Additional Details & Status */}
          {(() => {
            if (formData.status !== 'pending' && !formData.tags && !formData.note) return null

            return (
              <div className="space-y-1.5 text-sm bg-slate-50 dark:bg-slate-800/60 p-2.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700">
                {formData.status === 'pending' && (
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">Posting Status:</span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30">
                      Pending
                    </span>
                  </div>
                )}
                {formData.tags && (
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Tags:</span>
                    <span className="text-slate-800 dark:text-slate-200 font-medium">{formData.tags}</span>
                  </div>
                )}
                {formData.note && (
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Note:</span>
                    <span className="text-slate-800 dark:text-slate-200 font-medium">{formData.note}</span>
                  </div>
                )}
              </div>
            )
          })()}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-between pt-2 mt-2">
          <div className="flex items-center space-x-2">
            {isEditMode && onDeleteTransaction && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={isLoading}
                className="p-2 text-red-500 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-500/15 rounded-lg transition-colors cursor-pointer"
                title="Delete transaction"
                aria-label="Delete transaction"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            )}
            {isEditMode && (onSplitTransaction || onAmortizeTransaction) && (
              <button
                type="button"
                onClick={() => setShowSplitModal(true)}
                disabled={isLoading}
                className="px-3 py-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                title="Split this transaction into multiple charges"
              >
                <GitFork className="w-3.5 h-3.5" />
                <span>Split</span>
              </button>
            )}
            {isEditMode && (onAmortizeTransaction || onSplitTransaction) && (
              <button
                type="button"
                onClick={() => setShowSpreadModal(true)}
                disabled={isLoading}
                className="px-3 py-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                title="Spread/amortize this charge evenly across multiple months"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Spread</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            {!isEditMode && (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={isLoading}
                className={`flex items-center justify-center px-5 py-2 rounded-lg transition-all text-sm font-medium shadow-sm cursor-pointer ${isValid
                    ? 'bg-blue-600 hover:bg-blue-700 text-white'
                    : 'bg-blue-300 dark:bg-blue-600/40 text-white hover:bg-blue-400 dark:hover:bg-blue-600/60'
                  } disabled:opacity-50`}
              >
                {isLoading ? 'Creating...' : 'Create'}
              </button>
            )}
            {isEditMode && !isReviewed && (
              <button
                type="button"
                onClick={handleReview}
                disabled={isLoading}
                className="flex items-center px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-all disabled:opacity-50 text-sm font-medium shadow-sm"
              >
                <Check className="w-4 h-4 mr-1.5" />
                {isLoading ? 'Reviewing...' : 'Review'}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  )

  // Render as modal or full page
  if (isModalMode) {
    return createPortal(
      <>
        <div
          className="modal-backdrop"
          onClick={handleModalClose}
        >
          <div
            className="modal-content max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl w-full text-slate-800 dark:text-slate-100 relative z-[90] overflow-visible"
            onClick={(e) => e.stopPropagation()}
          >
            {content}
          </div>
        </div>

        {/* Category Selector Modal - Rendered outside main modal to avoid layout conflicts */}
        {showCategoryPicker && (
          <CategorySelector
            categories={categories}
            selectedCategory={formData.category}
            onSelectCategory={(category) => {
              updateFieldValue('category', category)
              setShowCategoryPicker(false)
            }}
            onClose={() => setShowCategoryPicker(false)}
            isNested={true}
          />
        )}

        {showSplitModal && (
          <SplitTransactionModal
            transaction={transaction}
            categories={categories}
            onSaveSplit={async (txId, splits) => {
              setShowSplitModal(false)
              if (onSplitTransaction) {
                await onSplitTransaction(txId, splits)
              }
              if (onClose) {
                onClose()
              }
            }}
            onClose={() => setShowSplitModal(false)}
          />
        )}

        {showSpreadModal && (
          <SpreadTransactionModal
            transaction={transaction}
            categories={categories}
            onSaveAmortization={async (txId, installments) => {
              setShowSpreadModal(false)
              if (onAmortizeTransaction) {
                await onAmortizeTransaction(txId, installments)
              } else if (onSplitTransaction) {
                await onSplitTransaction(txId, installments)
              }
              if (onClose) {
                onClose()
              }
            }}
            onClose={() => setShowSpreadModal(false)}
          />
        )}
      </>,
      document.body
    )
  }

  // Render as full page
  return (
    <div className="max-w-2xl mx-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-md text-slate-800 dark:text-slate-100">
        {content}
      </div>

      {showSplitModal && (
        <SplitTransactionModal
          transaction={transaction}
          categories={categories}
          onSaveSplit={async (txId, splits) => {
            setShowSplitModal(false)
            if (onSplitTransaction) {
              await onSplitTransaction(txId, splits)
            }
            if (onClose) {
              onClose()
            }
          }}
          onClose={() => setShowSplitModal(false)}
        />
      )}

      {showSpreadModal && (
        <SpreadTransactionModal
          transaction={transaction}
          categories={categories}
          onSaveAmortization={async (txId, installments) => {
            setShowSpreadModal(false)
            if (onAmortizeTransaction) {
              await onAmortizeTransaction(txId, installments)
            } else if (onSplitTransaction) {
              await onSplitTransaction(txId, installments)
            }
            if (onClose) {
              onClose()
            }
          }}
          onClose={() => setShowSpreadModal(false)}
        />
      )}
    </div>
  )
}

export default TransactionModal
