import { useState, useEffect } from 'react'
import { format } from 'date-fns'
import { ArrowLeft, Save, Trash2 } from 'lucide-react'

function TransactionEdit({ transaction, categories, onUpdateTransaction, onDeleteTransaction, onCancel, loading }) {
  const [formData, setFormData] = useState({
    date: '',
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

  // Initialize form with transaction data
  useEffect(() => {
    if (transaction) {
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
  }, [transaction])

  const handleSubmit = async (e) => {
    e.preventDefault()
    
    if (!formData.date || !formData.amount || !formData.description) {
      alert('Please fill in all required fields')
      return
    }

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
  }

  const handleDelete = async () => {
    if (window.confirm('Are you sure you want to delete this transaction? This action cannot be undone.')) {
      await onDeleteTransaction(transaction.id)
    }
  }

  // Create a simple handler for the change events
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }))
  }

  const filteredCategories = categories || []

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center">
          <button
            onClick={onCancel}
            disabled={loading}
            className="mr-4 p-2 text-gray-600 hover:text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-3xl font-bold text-gray-900">Edit Transaction</h2>
            <p className="text-gray-600 mt-1">
              Modify transaction details
            </p>
          </div>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={handleDelete}
            disabled={loading}
            className="flex items-center px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-4 h-4 mr-2" />
            Delete
          </button>
        </div>
      </div>

      {/* Edit Form */}
      <div className="bg-white rounded-lg shadow p-6">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Transaction Type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Transaction Type
            </label>
            <select
              name="type"
              value={formData.type}
              onChange={handleChange}
              disabled={loading}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-primary-500 focus:border-primary-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
            >
              <option value="regular">Regular</option>
              <option value="income">Income</option>
              <option value="internal transfer">Internal Transfer</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Date */}
            <div>
              <label htmlFor="date" className="block text-sm font-medium text-gray-700 mb-2">
                Date
              </label>
              <input
                type="date"
                id="date"
                name="date"
                value={formData.date}
                onChange={handleChange}
                disabled={loading}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-primary-500 focus:border-primary-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                required
              />
            </div>

            {/* Amount */}
            <div>
              <label htmlFor="amount" className="block text-sm font-medium text-gray-700 mb-2">
                Amount ($)
              </label>
              <input
                type="number"
                id="amount"
                name="amount"
                step="0.01"
                value={formData.amount}
                onChange={handleChange}
                disabled={loading}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-primary-500 focus:border-primary-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                placeholder="0.00"
                required
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-2">
              Description
            </label>
            <input
              type="text"
              id="description"
              name="description"
              value={formData.description}
              onChange={handleChange}
              disabled={loading}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-primary-500 focus:border-primary-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
              placeholder="Enter transaction description"
              required
            />
          </div>

          {/* Category */}
          <div>
            <label htmlFor="category" className="block text-sm font-medium text-gray-700 mb-2">
              Category
            </label>
            <select
              id="category"
              name="category"
              value={formData.category}
              onChange={handleChange}
              disabled={loading}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-primary-500 focus:border-primary-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
            >
              <option value="">Select a category</option>
              {filteredCategories.map((category) => (
                <option key={category.id || category.name} value={category.name}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-between pt-4">
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="px-6 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex items-center px-6 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Save className="w-4 h-4 mr-2" />
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>

      {/* Transaction Info */}
      <div className="bg-gray-50 rounded-lg p-4">
        <h3 className="text-sm font-medium text-gray-900 mb-2">Original Transaction</h3>
        <div className="text-sm text-gray-600">
          <p><strong>Created:</strong> {transaction?.createdAt ? format(new Date(transaction.createdAt), 'MMM d, yyyy h:mm a') : 'Unknown'}</p>
          <p><strong>ID:</strong> {transaction?.id}</p>
        </div>
      </div>
    </div>
  )
}

export default TransactionEdit
