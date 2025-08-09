import { useState, useEffect } from 'react'
import { format } from 'date-fns'
import { X, Save, Trash2, Search, DollarSign, Calendar, FileText, Tag, Hash, ToggleLeft, Repeat, CreditCard, Building2, Plus } from 'lucide-react'

function TransactionModal({ 
  transaction = null, // null for create mode, object for edit mode
  categories, 
  onAddTransaction, 
  onUpdateTransaction, 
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
    parentCategory: '',
    status: 'posted',
    tags: '',
    excluded: false,
    recurring: false,
    account: '',
    accountMask: '',
    note: '',
  })

  const [categorySearch, setCategorySearch] = useState('')
  const [showCategoryPicker, setShowCategoryPicker] = useState(false)
  const [errors, setErrors] = useState({})

  // Initialize form with transaction data in edit mode
  useEffect(() => {
    if (isEditMode && transaction) {
      setFormData({
        date: transaction.date || '',
        type: transaction.type || 'regular',
        amount: transaction.amount ? transaction.amount.toString() : '',
        description: transaction.description || '',
        category: transaction.category || '',
        parentCategory: transaction.parentCategory || '',
        status: transaction.status || 'posted',
        tags: transaction.tags || '',
        excluded: transaction.excluded || false,
        recurring: transaction.recurring || false,
        account: transaction.account || '',
        accountMask: transaction.accountMask || '',
        note: transaction.note || '',
      })
    }
  }, [transaction, isEditMode])

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }))
    
    // Clear error when user starts typing
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }))
    }
  }

  const validate = () => {
    const newErrors = {}

    if (!formData.amount || parseFloat(formData.amount) <= 0) {
      newErrors.amount = 'Please enter a valid amount'
    }

    if (!formData.description.trim()) {
      newErrors.description = 'Please enter a description'
    }

    if (!formData.category.trim()) {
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

    if (isEditMode) {
      // Update existing transaction
      const updatedTransaction = {
        ...transaction,
        date: formData.date,
        type: formData.type,
        amount: parseFloat(formData.amount),
        description: formData.description,
        category: formData.category,
        parentCategory: formData.parentCategory,
        status: formData.status,
        tags: formData.tags,
        excluded: formData.excluded,
        recurring: formData.recurring,
        account: formData.account,
        accountMask: formData.accountMask,
        note: formData.note,
      }

      await onUpdateTransaction(updatedTransaction)
    } else {
      // Create new transaction
      const newTransaction = {
        id: Date.now().toString(),
        ...formData,
        amount: parseFloat(formData.amount),
        createdAt: new Date().toISOString(),
      }

      await onAddTransaction(newTransaction)

      // Reset form after successful add
      setFormData({
        type: 'regular',
        amount: '',
        description: '',
        category: '',
        parentCategory: '',
        date: format(new Date(), 'yyyy-MM-dd'),
        status: 'posted',
        tags: '',
        excluded: false,
        recurring: false,
        account: '',
        accountMask: '',
        note: '',
      })
      setErrors({})
    }
  }

  const handleDelete = async () => {
    if (window.confirm('Are you sure you want to delete this transaction? This action cannot be undone.')) {
      await onDeleteTransaction(transaction.id)
    }
  }

  const filteredCategories = categories.filter(cat =>
    cat.name.toLowerCase().includes(categorySearch.toLowerCase())
  )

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

  const content = (
    <>
      {/* Header */}
      <div className="flex items-center justify-between p-6 border-b border-sheikah-border/30">
        <h2 className="text-xl font-semibold text-sheikah-text text-glow">
          {isEditMode ? 'Edit Transaction' : 'Add New Transaction'}
        </h2>
        <div className="flex items-center space-x-2">
          {isEditMode && (
            <button
              onClick={handleDelete}
              disabled={loading}
              className="p-2 text-red-400 hover:bg-red-500/20 hover:border hover:border-red-400/30 rounded-md transition-all disabled:opacity-50 glow-button"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          )}
          {isModalMode && (
            <button
              onClick={onClose}
              disabled={loading}
              className="p-2 text-sheikah-text/70 hover:bg-sheikah-border/20 hover:border hover:border-sheikah-border/50 rounded-md transition-all disabled:opacity-50"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="p-6 space-y-6">
        
        <div>
          <label className="block text-sm font-medium text-sheikah-text/80 mb-2">
            <FileText className="w-4 h-4 inline mr-2 text-sheikah-accent" />
            Description *
          </label>
          <input
            type="text"
            name="description"
            value={formData.description}
            onChange={handleChange}
            className={`w-full px-3 py-2 border rounded-md bg-sheikah-card/50 text-sheikah-text placeholder-sheikah-text/40 glow-input transition-all ${
              errors.description ? 'border-red-400 focus:border-red-400 focus:ring-red-400/50' : 'border-sheikah-border/50 focus:border-sheikah-accent focus:ring-sheikah-accent/50'
            }`}
            placeholder="Enter transaction description"
            required
          />
          {errors.description && (
            <p className="mt-1 text-sm text-red-400">{errors.description}</p>
          )}
        </div>

        {/* Date and Amount Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-sheikah-text/80 mb-2">
              <Calendar className="w-4 h-4 inline mr-2 text-sheikah-accent" />
              Date *
            </label>
            <div className="relative">
              <input
                type="date"
                name="date"
                value={formData.date}
                onChange={handleChange}
                className={`w-full px-3 py-2 pl-10 border rounded-md bg-sheikah-card/50 text-sheikah-text glow-input transition-all [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:right-3 [&::-webkit-calendar-picker-indicator]:w-5 [&::-webkit-calendar-picker-indicator]:h-5 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-60 hover:[&::-webkit-calendar-picker-indicator]:opacity-100 [&::-webkit-calendar-picker-indicator]:filter [&::-webkit-calendar-picker-indicator]:invert ${
                  errors.date ? 'border-red-400 focus:border-red-400 focus:ring-red-400/50' : 'border-sheikah-border/50 focus:border-sheikah-accent focus:ring-sheikah-accent/50'
                }`}
                required
              />
              <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-sheikah-accent pointer-events-none" />
            </div>
            {errors.date && (
              <p className="mt-1 text-sm text-red-400">{errors.date}</p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-sheikah-text/80 mb-2">
              <DollarSign className="w-4 h-4 inline mr-2 text-sheikah-accent" />
              Amount *
            </label>
            <input
              type="number"
              name="amount"
              step="0.01"
              value={formData.amount}
              onChange={handleChange}
              className={`w-full px-3 py-2 border rounded-md bg-sheikah-card/50 text-sheikah-text placeholder-sheikah-text/40 glow-input transition-all ${
                errors.amount ? 'border-red-400 focus:border-red-400 focus:ring-red-400/50' : 'border-sheikah-border/50 focus:border-sheikah-accent focus:ring-sheikah-accent/50'
              }`}
              placeholder="0.00"
              required
            />
            {errors.amount && (
              <p className="mt-1 text-sm text-red-400">{errors.amount}</p>
            )}
          </div>
        </div>

        {/* Category Selection */}
        <div>
          <label className="block text-sm font-medium text-sheikah-text/80 mb-2">
            <Tag className="w-4 h-4 inline mr-2 text-sheikah-accent" />
            Category *
          </label>
          
          {/* Current Category or Picker Button */}
          {formData.category && !showCategoryPicker ? (
            <div
              onClick={() => setShowCategoryPicker(true)}
              className="inline-flex items-center px-3 py-2 rounded-full text-sm font-medium text-white cursor-pointer hover:opacity-80 transition-all hover:scale-105 shadow-sm"
              style={{ backgroundColor: getCategoryColor(formData.category) }}
            >
              {formData.category}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowCategoryPicker(true)}
              className={`w-full px-3 py-2 border-2 border-dashed rounded-md bg-sheikah-card/30 text-sheikah-text/70 hover:border-sheikah-accent/50 hover:bg-sheikah-card/50 transition-all ${
                errors.category ? 'border-red-400' : 'border-sheikah-border/50'
              }`}
            >
              Select Category
            </button>
          )}

          {/* Category Picker Modal */}
          {showCategoryPicker && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
              <div className="bg-sheikah-card/95 backdrop-blur-sm border border-sheikah-border/50 rounded-lg shadow-sheikah-lg max-w-md w-full max-h-96 flex flex-col">
                <div className="p-4 border-b border-sheikah-border/30">
                  <h3 className="text-lg font-semibold text-sheikah-text">Select Category</h3>
                </div>
                
                <div className="p-4 flex-1 overflow-hidden">
                  {/* Search */}
                  <div className="relative mb-4">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-sheikah-accent" />
                    <input
                      type="text"
                      placeholder="Search categories..."
                      value={categorySearch}
                      onChange={(e) => setCategorySearch(e.target.value)}
                      className="w-full pl-10 pr-3 py-2 border border-sheikah-border/50 rounded-md bg-sheikah-card/50 text-sheikah-text placeholder-sheikah-text/40 glow-input focus:border-sheikah-accent focus:ring-sheikah-accent/50"
                    />
                  </div>

                  {/* Category Tags */}
                  <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto scrollbar-hide">
                    {filteredCategories.map((category) => (
                      <button
                        key={category.id || category.name}
                        type="button"
                        onClick={() => {
                          setFormData(prev => ({ ...prev, category: category.name }))
                          setShowCategoryPicker(false)
                          setCategorySearch('')
                          if (errors.category) {
                            setErrors(prev => ({ ...prev, category: '' }))
                          }
                        }}
                        className={`inline-flex items-center px-3 py-2 rounded-full text-sm font-medium text-white transition-all hover:scale-105 shadow-sm ${
                          formData.category === category.name ? 'ring-2 ring-sheikah-accent ring-offset-2 ring-offset-sheikah-card' : ''
                        }`}
                        style={{ backgroundColor: getCategoryColor(category.name) }}
                      >
                        {category.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end p-4 border-t border-sheikah-border/30">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCategoryPicker(false)
                      setCategorySearch('')
                    }}
                    className="px-4 py-2 text-sheikah-text/70 hover:text-sheikah-text transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}
          {errors.category && (
            <p className="mt-1 text-sm text-red-400">{errors.category}</p>
          )}
        </div>

        {/* Tags and Notes Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-sheikah-text/80 mb-2">
              <Hash className="w-4 h-4 inline mr-2 text-sheikah-accent" />
              Tags
            </label>
            <input
              type="text"
              name="tags"
              value={formData.tags}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-sheikah-border/50 rounded-md bg-sheikah-card/50 text-sheikah-text placeholder-sheikah-text/40 glow-input focus:border-sheikah-accent focus:ring-sheikah-accent/50"
              placeholder="tag1, tag2, tag3"
            />
            <p className="mt-1 text-xs text-sheikah-text/50">Separate multiple tags with commas</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-sheikah-text/80 mb-2">
              <FileText className="w-4 h-4 inline mr-2 text-sheikah-accent" />
              Notes
            </label>
            <textarea
              name="note"
              value={formData.note}
              onChange={handleChange}
              rows={2}
              className="w-full px-3 py-2 border border-sheikah-border/50 rounded-md bg-sheikah-card/50 text-sheikah-text placeholder-sheikah-text/40 glow-input focus:border-sheikah-accent focus:ring-sheikah-accent/50"
              placeholder="Add any additional notes..."
            />
          </div>
        </div>

        {/* Type and Status Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-sheikah-text/80 mb-2">Type</label>
            <select
              name="type"
              value={formData.type}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-sheikah-border/50 rounded-md bg-sheikah-card/50 text-sheikah-text glow-input focus:border-sheikah-accent focus:ring-sheikah-accent/50"
            >
              {transactionTypes.map(type => (
                <option key={type.value} value={type.value} className="bg-sheikah-card text-sheikah-text">{type.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-sheikah-text/80 mb-2">Status</label>
            <select
              name="status"
              value={formData.status}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-sheikah-border/50 rounded-md bg-sheikah-card/50 text-sheikah-text glow-input focus:border-sheikah-accent focus:ring-sheikah-accent/50"
            >
              {statusOptions.map(status => (
                <option key={status.value} value={status.value} className="bg-sheikah-card text-sheikah-text">{status.label}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Account Details Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-sheikah-text/80 mb-2">
              <Building2 className="w-4 h-4 inline mr-2 text-sheikah-accent" />
              Account
            </label>
            <input
              type="text"
              name="account"
              value={formData.account}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-sheikah-border/50 rounded-md bg-sheikah-card/50 text-sheikah-text placeholder-sheikah-text/40 glow-input focus:border-sheikah-accent focus:ring-sheikah-accent/50"
              placeholder="Account name"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-sheikah-text/80 mb-2">
              <CreditCard className="w-4 h-4 inline mr-2 text-sheikah-accent" />
              Account Mask
            </label>
            <input
              type="text"
              name="accountMask"
              value={formData.accountMask}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-sheikah-border/50 rounded-md bg-sheikah-card/50 text-sheikah-text placeholder-sheikah-text/40 glow-input focus:border-sheikah-accent focus:ring-sheikah-accent/50"
              placeholder="Last 4 digits"
            />
          </div>
        </div>

        {/* Flags Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <label className="flex items-center text-sheikah-text/80 hover:text-sheikah-text transition-colors cursor-pointer">
            <input
              type="checkbox"
              name="excluded"
              checked={formData.excluded}
              onChange={handleChange}
              className="mr-2 rounded text-sheikah-accent focus:ring-sheikah-accent/50 bg-sheikah-card/50 border-sheikah-border/50"
            />
            <ToggleLeft className="w-4 h-4 mr-1 text-sheikah-accent" />
            Excluded
          </label>
          <label className="flex items-center text-sheikah-text/80 hover:text-sheikah-text transition-colors cursor-pointer">
            <input
              type="checkbox"
              name="recurring"
              checked={formData.recurring}
              onChange={handleChange}
              className="mr-2 rounded text-sheikah-accent focus:ring-sheikah-accent/50 bg-sheikah-card/50 border-sheikah-border/50"
            />
            <Repeat className="w-4 h-4 mr-1 text-sheikah-accent" />
            Recurring
          </label>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end space-x-3 pt-6 border-t border-sheikah-border/30">
          {isModalMode && (
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-sheikah-text/70 hover:text-sheikah-text transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={loading}
            className="flex items-center px-4 py-2 bg-sheikah-accent/80 hover:bg-sheikah-accent text-white rounded-md transition-all disabled:opacity-50 glow-button shadow-sheikah"
          >
            {isEditMode ? <Save className="w-4 h-4 mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
            {loading ? 'Saving...' : isEditMode ? 'Update Transaction' : 'Add Transaction'}
          </button>
        </div>
      </form>
    </>
  )

  // Render as modal or full page
  if (isModalMode) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
        <div 
          className="bg-sheikah-card/95 backdrop-blur-sm border border-sheikah-border/50 rounded-lg shadow-sheikah-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto scrollbar-hide"
          style={{
            transform: 'translateZ(0)',
            willChange: 'box-shadow',
            animation: 'modalGlow 3s ease-in-out infinite',
            boxShadow: '0 0 20px rgba(6, 182, 212, 0.4)'
          }}
        >
          {content}
        </div>
      </div>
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
