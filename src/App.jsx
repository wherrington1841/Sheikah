import { useState, useEffect, useRef } from 'react'
import Dashboard from './components/Dashboard'
import TransactionModal from './components/TransactionModal'
import TransactionList from './components/TransactionList'
import CategoryManager from './components/CategoryManager'
import CSVImport from './components/CSVImport'
import PlaidIntegration from './components/PlaidIntegration'
import { PlusCircle, BarChart3, List, Settings, Upload, Building2, ChevronLeft, ChevronRight } from 'lucide-react'

function App() {
  // Initialize activeTab from localStorage or default to 'dashboard'
  const [activeTab, setActiveTab] = useState(() => {
    const savedTab = localStorage.getItem('budget-active-tab')
    const validTabs = ['dashboard', 'transactions', 'categories', 'import', 'plaid']
    return validTabs.includes(savedTab) ? savedTab : 'dashboard'
  })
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
  
  // Add refs for scroll navigation
  const scrollContainerRef = useRef(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(true)

  // Load data from Google Sheets on component mount
  useEffect(() => {
    loadData()
  }, [])

  // Save activeTab to localStorage whenever it changes
  useEffect(() => {
    localStorage.setItem('budget-active-tab', activeTab)
  }, [activeTab])

  // Scroll to active tab when component mounts or activeTab changes
  useEffect(() => {
    if (scrollContainerRef.current) {
      // Small delay to ensure the container is properly rendered
      const timer = setTimeout(() => {
        scrollToTab(activeTab)
      }, 100)
      return () => clearTimeout(timer)
    }
  }, [activeTab])

  // Check scroll position and update scroll indicators
  useEffect(() => {
    const checkScrollPosition = () => {
      if (scrollContainerRef.current) {
        const { scrollLeft, scrollWidth, clientWidth } = scrollContainerRef.current
        setCanScrollLeft(scrollLeft > 0)
        setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 1)
      }
    }

    checkScrollPosition()
    window.addEventListener('resize', checkScrollPosition)
    return () => window.removeEventListener('resize', checkScrollPosition)
  }, [])

  // Handle scroll events to update active tab
  const handleScroll = () => {
    if (scrollContainerRef.current) {
      const { scrollLeft, clientWidth } = scrollContainerRef.current
      // Calculate which section is most visible
      const sectionWidth = clientWidth
      const currentSection = Math.round(scrollLeft / sectionWidth)
      const newTab = tabs[currentSection]?.id
      
      if (newTab && newTab !== activeTab) {
        setActiveTab(newTab)
        setEditingTransaction(null)
      }
    }
  }

  // Scroll to specific tab
  const scrollToTab = (tabId) => {
    const tabIndex = tabs.findIndex(tab => tab.id === tabId)
    if (tabIndex !== -1 && scrollContainerRef.current) {
      const scrollPosition = tabIndex * scrollContainerRef.current.clientWidth
      scrollContainerRef.current.scrollTo({
        left: scrollPosition,
        behavior: 'smooth'
      })
    }
  }

  // Scroll left/right by one tab
  const scrollByTab = (direction) => {
    if (scrollContainerRef.current) {
      const currentIndex = tabs.findIndex(tab => tab.id === activeTab)
      const newIndex = Math.max(0, Math.min(tabs.length - 1, currentIndex + direction))
      const newTab = tabs[newIndex]
      
      if (newTab) {
        scrollToTab(newTab.id)
      }
    }
  }

  // Touch/swipe handling for mobile
  const [touchStart, setTouchStart] = useState(null)
  const [touchEnd, setTouchEnd] = useState(null)

  const handleTouchStart = (e) => {
    setTouchStart(e.targetTouches[0].clientX)
  }

  const handleTouchMove = (e) => {
    setTouchEnd(e.targetTouches[0].clientX)
  }

  const handleTouchEnd = () => {
    if (!touchStart || !touchEnd) return
    
    const distance = touchStart - touchEnd
    const isLeftSwipe = distance > 50
    const isRightSwipe = distance < -50
    
    if (isLeftSwipe) {
      scrollByTab(1) // Next tab
    } else if (isRightSwipe) {
      scrollByTab(-1) // Previous tab
    }
    
    setTouchStart(null)
    setTouchEnd(null)
  }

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
      <nav className="relative py-4">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Desktop Navigation */}
          <div className="hidden sm:flex sm:justify-center sm:items-center">
            <div className="flex items-center space-x-4">
              {/* Left scroll button */}
              <button
                onClick={() => scrollByTab(-1)}
                disabled={!canScrollLeft}
                className={`p-2 rounded-full transition-all duration-200 backdrop-blur-sm ${
                  canScrollLeft 
                    ? 'text-sheikah-accent hover:bg-sheikah-accent/20 hover:text-sheikah-text shadow-glow' 
                    : 'text-sheikah-text/30 cursor-not-allowed'
                }`}
                title="Previous tab (←)"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              
              {/* Tab indicators */}
              <div className="flex space-x-2 ml-auto mr-auto">
                {tabs.map((tab) => {
                  const Icon = tab.icon
                  return (
                    <div
                      key={tab.id}
                      className={`flex items-center px-4 py-2 text-sm font-medium rounded-full transition-all duration-300 backdrop-blur-sm ${
                        activeTab === tab.id
                          ? 'bg-gradient-to-r from-sheikah-accent/20 to-sheikah-glow/20 text-sheikah-accent text-glow shadow-glow border border-sheikah-accent/30'
                          : 'bg-sheikah-card/30 text-sheikah-text/70 border border-transparent'
                      }`}
                    >
                      <Icon className={`w-4 h-4 mr-2 ${activeTab === tab.id ? 'animate-pulse-cyan' : ''}`} />
                      {tab.name}
                    </div>
                  )
                })}
              </div>
              
              {/* Right scroll button */}
              <button
                onClick={() => scrollByTab(1)}
                disabled={!canScrollRight}
                className={`p-2 rounded-full transition-all duration-200 backdrop-blur-sm ${
                  canScrollRight 
                    ? 'text-sheikah-accent hover:bg-sheikah-accent/20 hover:text-sheikah-text shadow-glow' 
                    : 'text-sheikah-text/30 cursor-not-allowed'
                }`}
                title="Next tab (→)"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
            
            {/* Syncing Indicator */}
            {loading && (
              <div className="absolute right-4 top-4 flex items-center text-sm text-sheikah-accent py-2 px-4 rounded-full bg-sheikah-accent/10 backdrop-blur-sm border border-sheikah-accent/30 text-glow shadow-glow">
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-sheikah-accent mr-2"></div>
                Syncing...
              </div>
            )}
          </div>
          
          {/* Mobile Navigation */}
          <div className="flex sm:hidden overflow-x-auto scrollbar-hide">
            <div className="flex space-x-2 min-w-max px-2">
              {tabs.map((tab) => {
                const Icon = tab.icon
                return (
                  <div
                    key={tab.id}
                    className={`flex flex-col items-center px-3 py-2 text-xs font-medium rounded-full transition-all duration-300 backdrop ${
                      activeTab === tab.id
                        ? 'from-sheikah-accent/20 to-sheikah-glow/20 text-sheikah-accent text-glow'
                        : 'text-sheikah-text/70'
                    }`}
                  >
                    <Icon className={`w-5 h-5 mb-1 ${activeTab === tab.id ? 'animate-pulse-cyan' : ''}`}
                    />
                    <span className="text-xs leading-none">{tab.name}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main 
        ref={scrollContainerRef}
        onScroll={handleScroll}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 relative overflow-x-auto horizontal-scroll scroll-snap-x"
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault()
            scrollByTab(-1)
          } else if (e.key === 'ArrowRight') {
            e.preventDefault()
            scrollByTab(1)
          }
        }}
        tabIndex={0}
      >
        <div className="flex w-max">
          {/* Dashboard Tab */}
          <div className="w-screen max-w-7xl flex-shrink-0 scroll-snap-start px-4 sm:px-6 lg:px-8">
            <Dashboard 
              transactions={transactions} 
              categories={categories} 
              onEditTransaction={handleEditTransaction}
              onUpdateTransactionOptimistically={updateTransactionOptimistically}
              onNavigateToTransactions={handleNavigateToTransactions}
            />
          </div>
          
          {/* Transactions Tab */}
          <div className="w-screen max-w-7xl flex-shrink-0 scroll-snap-start px-4 sm:px-6 lg:px-8">
            <TransactionList
              transactions={transactions}
              categories={categories}
              onEditTransaction={handleEditTransaction}
              onAddTransaction={addTransaction}
              onUpdateTransactionOptimistically={updateTransactionOptimistically}
              loading={loading}
              initialFilters={initialFilters}
            />
          </div>
          
          {/* Categories Tab */}
          <div className="w-screen max-w-7xl flex-shrink-0 scroll-snap-start px-4 sm:px-6 lg:px-8">
            <CategoryManager
              categories={categories}
              onAddCategory={addCategory}
              onUpdateCategory={updateCategory}
              onDeleteCategory={deleteCategory}
              loading={loading}
              transactions={transactions}
              onEditTransaction={handleEditTransaction}
            />
          </div>
          
          {/* Import Tab */}
          <div className="w-screen max-w-7xl flex-shrink-0 scroll-snap-start px-4 sm:px-6 lg:px-8">
            <CSVImport
              onImport={importCSV}
              onDeleteAllTransactions={deleteAllTransactions}
              loading={loading}
            />
          </div>
          
          {/* Plaid Tab */}
          <div className="w-screen max-w-7xl flex-shrink-0 scroll-snap-start px-4 sm:px-6 lg:px-8">
            <PlaidIntegration
              onTransactionsImported={() => {
                loadData(); // Refresh data after import
              }}
            />
          </div>
        </div>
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