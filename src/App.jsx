import { useState, useEffect } from 'react'
import Dashboard from './components/Dashboard'
import TransactionModal from './components/TransactionModal'
import TransactionList from './components/TransactionList'
import CategoryManager from './components/CategoryManager'
import CSVImport from './components/CSVImport'
import PlaidIntegration from './components/PlaidIntegration'
import { PlusCircle, BarChart3, List, Settings, Upload, Building2 } from 'lucide-react'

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
  const [initialFilters, setInitialFilters] = useState({ categoryId: '', type: '' })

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

  const updateTransaction = async (transaction, shouldReloadData = true) => {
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
        // Only reload data if explicitly requested (default behavior)
        if (shouldReloadData) {
          await loadData()
          setEditingTransaction(null)
        }
      }
    } catch (error) {
      console.error('Error updating transaction:', error)
    } finally {
      setLoading(false)
    }
  }

  // Optimistic update function that only updates local state without API call
  const optimisticUpdateTransaction = (transaction) => {
    setTransactions(prevTransactions => 
      prevTransactions.map(tx => 
        tx.id === transaction.id ? transaction : tx
      )
    )
  }

  // Optimistic update with background API call (no data reload)
  const updateTransactionOptimistically = async (transaction) => {
    // Immediately update local state
    optimisticUpdateTransaction(transaction)
    
    // Make API call in background without reloading data
    try {
      const response = await fetch('/.netlify/functions/sheets-api', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'updateTransaction', data: transaction }),
      })

      if (!response.ok) {
        // If API call fails, revert the optimistic update
        console.error('Failed to update transaction, reverting optimistic update')
        // We could add a toast notification here to inform the user
        // For now, we'll just log the error
      }
    } catch (error) {
      console.error('Error updating transaction:', error)
      // Could add error handling/revert logic here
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
  }

  const handleCloseEditModal = () => {
    setEditingTransaction(null)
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

  // Keep this as a backup option for deleting everything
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
        // Clear local state since sheets have been deleted
        setTransactions([])
        setCategories([])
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

  const deleteAllTransactions = async () => {
    if (!window.confirm('⚠️ DANGER: This will permanently delete ALL transactions. Categories will be preserved. Are you absolutely sure?')) {
      return
    }

    setLoading(true)
    try {
      const response = await fetch('/.netlify/functions/sheets-api', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'deleteAllTransactions' }),
      })

      if (response.ok) {
        const result = await response.json()
        // Clear only transactions from local state, preserve categories
        setTransactions([])
        return result
      }
      throw new Error('Delete all transactions failed')
    } catch (error) {
      console.error('Error deleting all transactions:', error)
      alert('❌ Failed to delete all transactions')
      throw error
    } finally {
      setLoading(false)
    }
  }

  const handleNavigateToTransactions = (filters = {}) => {
    setInitialFilters(filters)
    setActiveTab('transactions')
    setEditingTransaction(null)
  }

  const clearInitialFilters = () => {
    setInitialFilters({ categoryId: '', type: '' })
  }

  const tabs = [
    { id: 'dashboard', name: 'Dashboard', icon: BarChart3 },
    { id: 'transactions', name: 'Transactions', icon: List },
    { id: 'categories', name: 'Categories', icon: Settings },
    { id: 'import', name: 'Import CSV', icon: Upload },
    { id: 'plaid', name: 'Bank Connect', icon: Building2 },
  ]

  return (
    <div className="bg-sheikah-bg sheikah-pattern min-h-screen">
      {/* Navigation */}
      <nav className="bg-sheikah-card/95 backdrop-blur-sm border-b border-sheikah-border shadow-sheikah">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Desktop Navigation */}
          <div className="hidden sm:flex sm:justify-between sm:items-center">
            <div className="flex space-x-8">
            {tabs.map((tab) => {
              const Icon = tab.icon
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id)
                    setEditingTransaction(null) // Clear edit state when navigating
                  }}
                  className={`flex items-center px-3 py-4 text-sm font-medium border-b-2 transition-all duration-300 ${
                    activeTab === tab.id
                      ? 'border-sheikah-accent text-sheikah-accent text-glow'
                      : 'border-transparent text-sheikah-text/70 hover:text-sheikah-accent hover:border-sheikah-accent/50'
                  }`}
                >
                  <Icon className={`w-4 h-4 mr-2 ${activeTab === tab.id ? 'animate-pulse-cyan' : ''}`} />
                  {tab.name}
                </button>
              )
            })}
            </div>
            
            {/* Syncing Indicator */}
            {loading && (
              <div className="flex items-center text-sm text-sheikah-accent py-4 text-glow">
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-sheikah-accent mr-2 shadow-glow"></div>
                Syncing...
              </div>
            )}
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
                    className={`flex flex-col items-center px-3 py-3 text-xs font-medium border-b-2 transition-all duration-300 whitespace-nowrap ${
                      activeTab === tab.id
                        ? 'border-sheikah-accent text-sheikah-accent text-glow'
                        : 'border-transparent text-sheikah-text/70 hover:text-sheikah-accent hover:border-sheikah-accent/50'
                    }`}
                  >
                    <Icon className={`w-5 h-5 mb-1 ${activeTab === tab.id ? 'animate-pulse-cyan' : ''}`} />
                    <span className="text-xs leading-none">{tab.name}</span>
                  </button>
                )
              })}
              
              {/* Mobile Syncing Indicator */}
              {loading && (
                <div className="flex items-center justify-center text-xs text-sheikah-accent px-3 py-2 min-w-max text-glow">
                  <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-sheikah-accent mr-1 shadow-glow"></div>
                  Sync
                </div>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 relative">

        {activeTab === 'dashboard' && (
          <Dashboard 
            transactions={transactions} 
            categories={categories} 
            onEditTransaction={handleEditTransaction}
            onUpdateTransactionOptimistically={updateTransactionOptimistically}
            onNavigateToTransactions={handleNavigateToTransactions}
          />
        )}
        {activeTab === 'transactions' && (
          <TransactionList
            transactions={transactions}
            categories={categories}
            onEditTransaction={handleEditTransaction}
            onAddTransaction={addTransaction}
            onUpdateTransactionOptimistically={updateTransactionOptimistically}
            loading={loading}
            initialFilters={initialFilters}
          />
        )}

        {activeTab === 'categories' && (
          <CategoryManager
            categories={categories}
            onAddCategory={addCategory}
            onUpdateCategory={updateCategory}
            onDeleteCategory={deleteCategory}
            loading={loading}
            transactions={transactions}
            onEditTransaction={handleEditTransaction}
          />
        )}
        {activeTab === 'import' && (
          <CSVImport
            onImport={importCSV}
            onDeleteAllTransactions={deleteAllTransactions}
            loading={loading}
          />
        )}
        {activeTab === 'plaid' && (
          <PlaidIntegration
            onTransactionsImported={() => {
              loadData(); // Refresh data after import
            }}
          />
        )}
      </main>

      {/* Transaction Edit Modal */}
      {editingTransaction && (
        <TransactionModal
          transaction={editingTransaction}
          categories={categories}
          onUpdateTransaction={updateTransaction}
          onUpdateTransactionOptimistically={updateTransactionOptimistically}
          onDeleteTransaction={deleteTransaction}
          onClose={handleCloseEditModal}
          loading={loading}
        />
      )}
    </div>
  )
}

export default App