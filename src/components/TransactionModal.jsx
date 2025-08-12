import { useState, useEffect } from 'react'
import { format } from 'date-fns'
import { X, Save, Trash2, Search, DollarSign, Calendar, FileText, Tag, Hash, ToggleLeft, Repeat, CreditCard, Building2, Plus, Edit2, Check } from 'lucide-react'
import CategorySelector from './CategorySelector'
import QuestIcon from './QuestIcon'
import { parseLocalDate } from '../utils/dateUtils'
import { setModalOpenState } from '../App'

function TransactionModal({ 
  transaction = null, // null for create mode, object for edit mode
  categories, 
  onAddTransaction, 
  onUpdateTransaction, 
  onUpdateTransactionOptimistically,
  onDeleteTransaction, 
  onClose = null, // null for full page mode, function for modal mode
  loading 
}) {
  const isEditMode = !!transaction
  const isModalMode = !!onClose

  const [formData, setFormData] = useState({
    date: format(new Date(), 'yyyy-MM-dd'),
    type: 'regular',
    amount: '',
    description: '',
    category: '',
    status: 'posted',
    tags: '',
    excluded: false,
    recurring: false,
    account: '',
    accountMask: '',
    note: '',
    reviewed: true, // Default to true for manual additions
  })

  const [showCategoryPicker, setShowCategoryPicker] = useState(false)
  const [errors, setErrors] = useState({})
  const [editingField, setEditingField] = useState(null)
  const [hasChanges, setHasChanges] = useState(false)
  const [originalData, setOriginalData] = useState({})
  const [isLoading, setIsLoading] = useState(false)

  // Initialize form with transaction data in edit mode
  useEffect(() => {
    if (isEditMode && transaction) {
      const initialData = {
        date: transaction.date || '',
        type: transaction.type || 'regular',
        amount: transaction.amount ? transaction.amount.toString() : '',
        description: transaction.description || '',
        category: transaction.category || '',
        status: transaction.status || 'posted',
        tags: transaction.tags || '',
        excluded: transaction.type === 'internal transfer' || transaction.type === 'income' ? true : (transaction.excluded || false),
        recurring: transaction.recurring || false,
        account: transaction.account || '',
        accountMask: transaction.accountMask || '',
        note: transaction.note || '',
        reviewed: transaction.reviewed !== undefined ? transaction.reviewed : true,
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
        category: '',
        status: 'posted',
        tags: '',
        excluded: false,
        recurring: false,
        account: '',
        accountMask: '',
        note: '',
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
      
      // Auto-set excluded to true for internal transfer and income transactions
      if (name === 'type') {
        if (newValue === 'internal transfer' || newValue === 'income') {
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
      
      // Auto-set excluded to true for internal transfer and income transactions
      if (fieldName === 'type') {
        if (value === 'internal transfer' || value === 'income') {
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

    if (!formData.amount || parseFloat(formData.amount) <= 0) {
      newErrors.amount = 'Please enter a valid amount'
    }

    if (!formData.description.trim()) {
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
        // Find the category ID for the selected category (only for regular transactions)
        const selectedCategory = formData.type === 'regular' ? categories.find(cat => cat.name === formData.category) : null
        
        // Update existing transaction
        const updatedTransaction = {
          ...transaction,
          date: formData.date,
          type: formData.type,
          amount: parseFloat(formData.amount),
          description: formData.description,
          category: formData.type === 'regular' ? formData.category : '',
          categoryId: selectedCategory?.id || null,
          status: formData.status,
          tags: formData.tags,
          excluded: formData.excluded, // Always use form's excluded value
          recurring: formData.recurring,
          account: formData.account,
          accountMask: formData.accountMask,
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
        // Find the category ID for the selected category (only for regular transactions)
        const selectedCategory = formData.type === 'regular' ? categories.find(cat => cat.name === formData.category) : null
        
        // Create new transaction
        const newTransaction = {
          id: Date.now().toString(),
          ...formData,
          categoryId: selectedCategory?.id || null,
          category: formData.type === 'regular' ? formData.category : '',
          excluded: formData.excluded, // Always use form's excluded value
          amount: parseFloat(formData.amount),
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
            account: '',
            accountMask: '',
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
      // Find the category ID for the selected category (only for regular transactions)
      const selectedCategory = formData.type === 'regular' ? categories.find(cat => cat.name === formData.category) : null
      
      // Update existing transaction
      const updatedTransaction = {
        ...transaction,
        date: formData.date,
        type: formData.type,
        amount: parseFloat(formData.amount) || 0,
        description: formData.description,
        category: formData.type === 'regular' ? formData.category : '',
        categoryId: selectedCategory?.id || null,
        status: formData.status,
        tags: formData.tags,
        excluded: formData.excluded, // Always use form's excluded value
        recurring: formData.recurring,
        account: formData.account,
        accountMask: formData.accountMask,
        note: formData.note,
        reviewed: formData.reviewed, // Preserve reviewed status
      }

      if (onUpdateTransactionOptimistically) {
        onUpdateTransactionOptimistically(updatedTransaction)
      } else {
        await onUpdateTransaction(updatedTransaction)
      }
    } catch (error) {
      console.error('Error saving transaction changes:', error)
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
    { value: 'internal transfer', label: 'Internal Transfer' },
  ]

  const statusOptions = [
    { value: 'posted', label: 'Posted' },
    { value: 'pending', label: 'Pending' },
    { value: 'cleared', label: 'Cleared' },
  ]

  // Helper function for editing fields
  const startEditing = (field) => {
    setEditingField(field)
  }

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount || 0)
  }

  const formatDate = (dateString) => {
    // Parse the date string as local time to avoid timezone issues
    const localDate = parseLocalDate(dateString)
    return format(localDate, 'MMM d, yyyy')
  }

  const content = (
    <>


      {/* Compact Centered Form */}
      <div className="p-6">
        {/* Centered Main Fields */}
        <div className="text-center space-y-4 mb-8">
          {/* Description - Centered */}
          <div className="cursor-pointer" onClick={() => startEditing('description')}>
            {editingField === 'description' ? (
              <input
                type="text"
                value={formData.description}
                onChange={(e) => updateFieldValue('description', e.target.value)}
                onBlur={closeEditingField}
                className="px-3 py-2 bg-sheikah-card/50 border border-sheikah-accent/50 rounded text-sheikah-text text-center text-lg font-medium w-full max-w-md"
                placeholder="Enter description"
                autoFocus
              />
            ) : (
              <div className="text-xl font-medium text-sheikah-text hover:text-sheikah-accent transition-colors">
                {formData.description || 'Tap to add description'}
              </div>
            )}
          </div>

          {/* Amount - Large and Centered */}
          <div className="cursor-pointer" onClick={() => startEditing('amount')}>
            {editingField === 'amount' ? (
              <input
                type="number"
                step="0.01"
                value={formData.amount}
                onChange={(e) => updateFieldValue('amount', e.target.value)}
                onBlur={closeEditingField}
                className="px-3 py-2 bg-sheikah-card/50 border border-sheikah-accent/50 rounded text-sheikah-text text-center text-3xl font-bold w-full max-w-xs"
                placeholder="0.00"
                autoFocus
              />
            ) : (
              <div className="text-4xl font-bold text-sheikah-text hover:text-sheikah-accent transition-colors">
                {formatCurrency(formData.amount)}
              </div>
            )}
          </div>

          {/* Date - Centered */}
          <div className="cursor-pointer" onClick={() => startEditing('date')}>
            {editingField === 'date' ? (
              <input
                type="date"
                value={formData.date}
                onChange={(e) => updateFieldValue('date', e.target.value)}
                onBlur={closeEditingField}
                className="px-3 py-2 bg-sheikah-card/50 border border-sheikah-accent/50 rounded text-sheikah-text text-center"
                autoFocus
              />
            ) : (
              <div className="text-sheikah-text/70 hover:text-sheikah-accent transition-colors">
                {formData.date ? formatDate(formData.date) : 'Tap to set date'}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Section */}
        <div className="space-y-4">
          {/* Category - Only show for regular transactions */}
          {formData.type === 'regular' && (
            <div className="flex items-center justify-between p-3 bg-sheikah-card/20 rounded-lg hover:bg-sheikah-card/30 transition-all">
              <div className="flex items-center">
                <Tag className="w-4 h-4 mr-2 text-sheikah-accent" />
                <span className="text-sheikah-text/60 text-sm">Category:</span>
              </div>
              <div className="flex items-center gap-2">
                {formData.category ? (
                  <button
                    onClick={() => setShowCategoryPicker(true)}
                    className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium text-white cursor-pointer hover:opacity-80 transition-opacity"
                    style={{ backgroundColor: getCategoryColor(formData.category) }}
                  >
                    {formData.category}
                  </button>
                ) : (
                  <button
                    onClick={() => setShowCategoryPicker(true)}
                    className="px-3 py-1 text-sm text-sheikah-accent hover:text-sheikah-accent/80 transition-colors border border-sheikah-accent/50 rounded-full hover:border-sheikah-accent"
                  >
                    Set Category
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Excluded Checkbox - Only show for regular transactions */}
          {formData.type === 'regular' && (
            <div className="flex items-center justify-between p-3 bg-sheikah-card/20 rounded-lg hover:bg-sheikah-card/30 transition-all">
              <div className="flex items-center">
                <ToggleLeft className="w-4 h-4 mr-2 text-sheikah-accent" />
                <span className="text-sheikah-text/60 text-sm">Excluded:</span>
              </div>
              <label className="flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  name="excluded"
                  checked={formData.excluded}
                  onChange={handleChange}
                  className="sr-only"
                />
                <div className={`relative w-10 h-6 rounded-full transition-all ${formData.excluded ? 'bg-sheikah-accent' : 'bg-sheikah-border/50'}`}>
                  <div className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${formData.excluded ? 'translate-x-4' : 'translate-x-0'}`}></div>
                </div>
              </label>
            </div>
          )}

          {/* Additional Details */}
          {(formData.tags || formData.note || formData.account) && (
            <div className="space-y-2 text-sm mb-6">
              {formData.tags && (
                <div className="flex justify-between">
                  <span className="text-sheikah-text/60">Tags:</span>
                  <span className="text-sheikah-text">{formData.tags}</span>
                </div>
              )}
              {formData.note && (
                <div className="flex justify-between">
                  <span className="text-sheikah-text/60">Note:</span>
                  <span className="text-sheikah-text">{formData.note}</span>
                </div>
              )}
              {formData.account && (
                <div className="flex justify-between">
                  <span className="text-sheikah-text/60">Account:</span>
                  <span className="text-sheikah-text">{formData.account}</span>
                </div>
              )}
            </div>
          )}
        </div>



        {/* Action Buttons */}
        <div className="flex items-center justify-center gap-3 pt-6">
          {!isEditMode && (
            <button
              onClick={handleSubmit}
              disabled={isLoading}
              className="flex items-center px-4 py-2 bg-sheikah-accent/80 hover:bg-sheikah-accent text-white rounded-md transition-all disabled:opacity-50 glow-button shadow-sheikah text-sm font-medium"
            >
              <Plus className="w-3 h-3 mr-1" />
              {isLoading ? 'Creating...' : 'Create'}
            </button>
          )}
          {isEditMode && !transaction.reviewed && (
            <button
              onClick={() => {
                if (!validate()) return
                
                // Find the category ID for the selected category (only for regular transactions)
                const selectedCategory = formData.type === 'regular' ? categories.find(cat => cat.name === formData.category) : null
                
                // Update existing transaction with reviewed = true
                const updatedTransaction = {
                  ...transaction,
                  date: formData.date,
                  type: formData.type,
                  amount: parseFloat(formData.amount),
                  description: formData.description,
                  category: formData.type === 'regular' ? formData.category : '',
                  categoryId: selectedCategory?.id || null,
                  status: formData.status,
                  tags: formData.tags,
                  excluded: formData.excluded, // Always use form's excluded value
                  recurring: formData.recurring,
                  account: formData.account,
                  accountMask: formData.accountMask,
                  note: formData.note,
                  reviewed: true, // Mark as reviewed
                }



                // Fire off save in background and close immediately
                if (onUpdateTransactionOptimistically) {
                  onUpdateTransactionOptimistically(updatedTransaction)
                } else {
                  onUpdateTransaction(updatedTransaction)
                }
                
                // Close modal immediately
                if (onClose) {
                  onClose()
                }
              }}
              className="flex items-center px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-md transition-all text-sm font-medium border border-slate-600"
            >
              <QuestIcon className="w-4 h-4 mr-2" />
              Review
            </button>
          )}
        </div>
      </div>
    </>
  )

  // Render as modal or full page
  if (isModalMode) {
    return (
      <>
        <div 
          className="modal-backdrop"
          onClick={handleModalClose}
        >
          <div 
            className="modal-content max-w-2xl bg-sheikah-card/95 backdrop-blur-sm border border-sheikah-border/50 rounded-lg shadow-sheikah-lg w-full max-h-[90vh] overflow-y-auto scrollbar-hide"
            style={{
              transform: 'translateZ(0)',
              willChange: 'box-shadow',
              animation: 'modalGlow 3s ease-in-out infinite',
              boxShadow: '0 0 20px rgba(6, 182, 212, 0.4)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {content}
          </div>
        </div>

        {/* Category Selector Modal - Rendered outside main modal to avoid layout conflicts */}
        {showCategoryPicker && (
          <div className="modal-backdrop nested">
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
          </div>
        )}
      </>
    )
  }

  // Render as full page
  return (
    <div className="max-w-2xl mx-auto">
      <div className="bg-sheikah-card/80 backdrop-blur-sm border border-sheikah-border/50 rounded-lg shadow-sheikah">
        {content}
      </div>
    </div>
  )
}

export default TransactionModal
