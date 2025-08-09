import { useState, useEffect } from 'react'
import Dashboard from './components/Dashboard'
import TransactionForm from './components/TransactionForm'
import TransactionList from './components/TransactionList'
import TransactionEdit from './components/TransactionEdit'
import CategoryManager from './components/CategoryManager'
import CSVImport from './components/CSVImport'
import { PlusCircle, BarChart3, List, Settings, Upload } from 'lucide-react'

function App() {
  const [activeTab, setActiveTab] = useState('dashboard')
  const [transactions, setTransactions] = useState([])
  const [categories, setCategories] = useState([
    { id: 1, name: 'Food & Dining', type: 'expense', color: '#ef4444' },
    { id: 2, name: 'Transportation', type: 'expense', color: '#f97316' },
    { id: 3, name: 'Shopping', type: 'expense', color: '#eab308' },
    { id: 4, name: 'Entertainment', type: 'expense', color: '#84cc16' },
    { id: 5, name: 'Bills & Utilities', type: 'expense', color: '#06b6d4' },
    { id: 6, name: 'Salary', type: 'income', color: '#10b981' },
    { id: 7, name: 'Freelance', type: 'income', color: '#8b5cf6' },
  ])
  const [loading, setLoading] = useState(false)
  const [editingTransaction, setEditingTransaction] = useState(null)

  // Load data from Google Sheets on component mount
  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    setLoading(true)
    try {
      // This will call our Netlify function to fetch data from Google Sheets
      const response = await fetch('/.netlify/functions/sheets-api', {
        method: 'GET',
      })
      
      if (response.ok) {
        const data = await response.json()
        setTransactions(data.transactions || [])
        setCategories(prev => data.categories || prev)
      }
    } catch (error) {
      console.error('Error loading data:', error)
    } finally {
      setLoading(false)
    }
  }

  const addTransaction = async (transaction) => {
    setLoading(true)
    try {
      // Add to Google Sheets via Netlify function
      const response = await fetch('/.netlify/functions/sheets-api', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'addTransaction', data: transaction }),
      })

      if (response.ok) {
        // Reload all data to ensure everything is in sync
        await loadData()
      }
    } catch (error) {
      console.error('Error adding transaction:', error)
    } finally {
      setLoading(false)
    }
  }

  const updateTransaction = async (transaction) => {
    setLoading(true)
    try {
      const response = await fetch('/.netlify/functions/sheets-api', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'updateTransaction', data: transaction }),
      })

      if (response.ok) {
        // Reload all data to ensure everything is in sync
        await loadData()
        setEditingTransaction(null)
        setActiveTab('transactions')
      }
    } catch (error) {
      console.error('Error updating transaction:', error)
    } finally {
      setLoading(false)
    }
  }

  const deleteTransaction = async (id) => {
    setLoading(true)
    try {
      const response = await fetch('/.netlify/functions/sheets-api', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'deleteTransaction', id }),
      })

      if (response.ok) {
        // Reload all data to ensure everything is in sync
        await loadData()
        setEditingTransaction(null)
        setActiveTab('transactions')
      }
    } catch (error) {
      console.error('Error deleting transaction:', error)
    } finally {
      setLoading(false)
    }
  }

  const addCategory = async (category) => {
    setLoading(true)
    try {
      const response = await fetch('/.netlify/functions/sheets-api', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'addCategory', data: category }),
      })

      if (response.ok) {
        // Reload all data to ensure everything is in sync
        await loadData()
      }
    } catch (error) {
      console.error('Error adding category:', error)
    } finally {
      setLoading(false)
    }
  }

  const updateCategory = async (category) => {
    setLoading(true)
    try {
      const response = await fetch('/.netlify/functions/sheets-api', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'updateCategory', data: category }),
      })

      if (response.ok) {
        // Reload all data to ensure everything is in sync
        await loadData()
      }
    } catch (error) {
      console.error('Error updating category:', error)
    } finally {
      setLoading(false)
    }
  }

  const deleteCategory = async (id) => {
    setLoading(true)
    try {
      const response = await fetch('/.netlify/functions/sheets-api', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'deleteCategory', id }),
      })

      if (response.ok) {
        // Reload all data to ensure everything is in sync
        await loadData()
      }
    } catch (error) {
      console.error('Error deleting category:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleEditTransaction = (transaction) => {
    setEditingTransaction(transaction)
    setActiveTab('edit')
  }

  const handleCancelEdit = () => {
    setEditingTransaction(null)
    setActiveTab('transactions')
  }

  const importCSV = async (csvData) => {
    setLoading(true)
    try {
      const response = await fetch('/.netlify/functions/sheets-api', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'importCSV', data: csvData }),
      })

      if (response.ok) {
        const result = await response.json()
        // Reload all data to ensure everything is in sync
        await loadData()
        return result
      }
      throw new Error('Import failed')
    } catch (error) {
      console.error('Error importing CSV:', error)
      throw error
    } finally {
      setLoading(false)
    }
  }

  const deleteAllData = async () => {
    if (!window.confirm('⚠️ DANGER: This will permanently delete ALL transactions and categories. Are you absolutely sure?')) {
      return
    }

    setLoading(true)
    try {
      const response = await fetch('/.netlify/functions/sheets-api', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'deleteAllData' }),
      })

      if (response.ok) {
        const result = await response.json()
        // Reload all data to ensure everything is in sync
        await loadData()
        return result
      }
      throw new Error('Delete all data failed')
    } catch (error) {
      console.error('Error deleting all data:', error)
      alert('❌ Failed to delete all data')
      throw error
    } finally {
      setLoading(false)
    }
  }

  const tabs = [
    { id: 'dashboard', name: 'Dashboard', icon: BarChart3 },
    { id: 'add', name: 'Add Transaction', icon: PlusCircle },
    { id: 'transactions', name: 'Transactions', icon: List },
    { id: 'categories', name: 'Categories', icon: Settings },
    { id: 'import', name: 'Import CSV', icon: Upload },
  ]

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <h1 className="text-2xl font-bold text-gray-900">Budget Tracker</h1>
            </div>
            <div className="flex items-center space-x-4">
              {loading && (
                <div className="flex items-center text-sm text-gray-500">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary-500 mr-2"></div>
                  Syncing...
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Navigation */}
      <nav className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Desktop Navigation */}
          <div className="hidden sm:flex sm:space-x-8">
            {tabs.map((tab) => {
              const Icon = tab.icon
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id)
                    setEditingTransaction(null) // Clear edit state when navigating
                  }}
                  className={`flex items-center px-3 py-4 text-sm font-medium border-b-2 transition-colors ${
                    activeTab === tab.id
                      ? 'border-primary-500 text-primary-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <Icon className="w-4 h-4 mr-2" />
                  {tab.name}
                </button>
              )
            })}
          </div>
          
          {/* Mobile Navigation */}
          <div className="flex sm:hidden overflow-x-auto scrollbar-hide">
            <div className="flex space-x-1 min-w-max px-2">
              {tabs.map((tab) => {
                const Icon = tab.icon
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setActiveTab(tab.id)
                      setEditingTransaction(null) // Clear edit state when navigating
                    }}
                    className={`flex flex-col items-center px-3 py-3 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                      activeTab === tab.id
                        ? 'border-primary-500 text-primary-600'
                        : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    }`}
                  >
                    <Icon className="w-5 h-5 mb-1" />
                    <span className="text-xs leading-none">{tab.name}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeTab === 'dashboard' && (
          <Dashboard transactions={transactions} categories={categories} />
        )}
        {activeTab === 'add' && (
          <TransactionForm
            categories={categories}
            onAddTransaction={addTransaction}
            loading={loading}
          />
        )}
        {activeTab === 'transactions' && (
          <TransactionList
            transactions={transactions}
            categories={categories}
            onEditTransaction={handleEditTransaction}
            loading={loading}
          />
        )}
        {activeTab === 'edit' && editingTransaction && (
          <TransactionEdit
            transaction={editingTransaction}
            categories={categories}
            onUpdateTransaction={updateTransaction}
            onDeleteTransaction={deleteTransaction}
            onCancel={handleCancelEdit}
            loading={loading}
          />
        )}
        {activeTab === 'categories' && (
          <CategoryManager
            categories={categories}
            onAddCategory={addCategory}
            onUpdateCategory={updateCategory}
            onDeleteCategory={deleteCategory}
            loading={loading}
          />
        )}
        {activeTab === 'import' && (
          <CSVImport
            onImport={importCSV}
            onDeleteAllData={deleteAllData}
            loading={loading}
          />
        )}
      </main>
    </div>
  )
}

export default App