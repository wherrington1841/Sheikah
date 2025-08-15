import { useState, useEffect, useRef } from 'react'
import Dashboard from './components/Dashboard'
import TransactionModal from './components/TransactionModal'
import TransactionList from './components/TransactionList'
import CategoryManager from './components/CategoryManager'
import CSVImport from './components/CSVImport'
import PlaidIntegration from './components/PlaidIntegration'
import PageNavigation from './components/PageNavigation'
import { BarChart3, List, Settings, Upload, Building2 } from 'lucide-react'

// Global state for tracking modal open status
let isAnyModalOpen = false

// Function to update modal state globally
export const setModalOpenState = (isOpen) => {
  isAnyModalOpen = isOpen
}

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

  // Tab content refs and dynamic height state
  const dashboardRef = useRef(null)
  const transactionsRef = useRef(null)
  const categoriesRef = useRef(null)
  const importRef = useRef(null)
  const plaidRef = useRef(null)
  const resizeObserverRef = useRef(null)
  const [containerHeight, setContainerHeight] = useState('auto')
  const pointerActiveRef = useRef(false)

  // Load data from Google Sheets on component mount
  useEffect(() => {
    loadData()
  }, [])

  // Save activeTab to localStorage whenever it changes
  useEffect(() => {
    localStorage.setItem('budget-active-tab', activeTab)
  }, [activeTab])

  // Utility to get the DOM element for current tab
  const getActiveTabElement = () => {
    switch (activeTab) {
      case 'dashboard':
        return dashboardRef.current
      case 'transactions':
        return transactionsRef.current
      case 'categories':
        return categoriesRef.current
      case 'import':
        return importRef.current
      case 'plaid':
        return plaidRef.current
      default:
        return null
    }
  }

  // Measure and set the container height to match the active tab's content
  const updateContainerHeight = () => {
    const mainEl = scrollContainerRef.current
    const activeEl = getActiveTabElement()
    if (!mainEl || !activeEl) return

    // Account for main's vertical padding
    const styles = window.getComputedStyle(mainEl)
    const paddingTop = parseFloat(styles.paddingTop) || 0
    const paddingBottom = parseFloat(styles.paddingBottom) || 0
    
    // For the transactions tab, we want to set a fixed height to enable scrolling
    // For other tabs, we can use content height
    let desiredHeight
    if (activeTab === 'transactions') {
      // Set transactions tab to viewport height minus header to enable scrolling
      const viewportHeight = window.innerHeight
      const headerHeight = 80 // Approximate header height
      desiredHeight = viewportHeight - headerHeight
    } else {
      // For other tabs, use content height
      const contentHeight = activeEl.scrollHeight
      desiredHeight = Math.max(contentHeight + paddingTop + paddingBottom, 400) // Minimum height
    }
    
    setContainerHeight(`${desiredHeight}px`)
  }

  // Observe size changes of the active tab and window resizes
  useEffect(() => {
    const mainEl = scrollContainerRef.current
    const activeEl = getActiveTabElement()

    if (!mainEl || !activeEl) return

    // Initial measurement after paint
    const raf = requestAnimationFrame(updateContainerHeight)

    // Swap observer to the active tab
    if (resizeObserverRef.current) {
      resizeObserverRef.current.disconnect()
      resizeObserverRef.current = null
    }
    resizeObserverRef.current = new ResizeObserver(() => updateContainerHeight())
    resizeObserverRef.current.observe(activeEl)

    const onWindowResize = () => updateContainerHeight()
    window.addEventListener('resize', onWindowResize)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onWindowResize)
      if (resizeObserverRef.current) {
        resizeObserverRef.current.disconnect()
        resizeObserverRef.current = null
      }
    }
  // Re-run when tab changes or data that could affect heights changes
  }, [activeTab, transactions, categories, loading])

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
    // Disable scroll handling when any modal is open
    if (isAnyModalOpen) return
    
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
    // Disable scrolling when any modal is open
    if (isAnyModalOpen) return
    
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
    // Disable scrolling when any modal is open
    if (isAnyModalOpen) return
    
    if (scrollContainerRef.current) {
      const { scrollLeft, clientWidth } = scrollContainerRef.current
      const sectionWidth = clientWidth
      const currentSection = Math.round(scrollLeft / sectionWidth)
      const targetSection = currentSection + direction
      
      if (targetSection >= 0 && targetSection < tabs.length) {
        const scrollPosition = targetSection * sectionWidth
        scrollContainerRef.current.scrollTo({
          left: scrollPosition,
          behavior: 'smooth'
        })
      }
    }
  }

  // Touch/swipe handling for mobile
  const [touchStart, setTouchStart] = useState(null)
  const [touchEnd, setTouchEnd] = useState(null)

  const handleTouchStart = (e) => {
    // Disable touch handling when any modal is open
    if (isAnyModalOpen) return
    if (pointerActiveRef.current) return
    if (e.touches && e.touches.length > 0) {
      setTouchStart(e.touches[0].clientX)
    }
  }

  const handleTouchMove = (e) => {
    // Disable touch handling when any modal is open
    if (isAnyModalOpen) return
    if (pointerActiveRef.current) return
    if (e.touches && e.touches.length > 0) {
      setTouchEnd(e.touches[0].clientX)
    }
  }

  const handleTouchEnd = (e) => {
    // Disable touch handling when any modal is open
    if (isAnyModalOpen) return
    if (pointerActiveRef.current) return
    const endX = (e && e.changedTouches && e.changedTouches.length > 0)
      ? e.changedTouches[0].clientX
      : touchEnd
    if (touchStart === null || endX === null || endX === undefined) return
    
    const distance = touchStart - endX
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

  // Pointer Events (preferred for touch swipe anywhere in the container)
  const handlePointerDown = (e) => {
    if (isAnyModalOpen) return
    if (e.pointerType !== 'touch') return
    pointerActiveRef.current = true
    try { e.currentTarget.setPointerCapture?.(e.pointerId) } catch {}
    setTouchStart(e.clientX)
    setTouchEnd(e.clientX)
  }

  const handlePointerMove = (e) => {
    if (!pointerActiveRef.current) return
    if (e.pointerType !== 'touch') return
    setTouchEnd(e.clientX)
  }

  const handlePointerUp = (e) => {
    if (!pointerActiveRef.current) return
    if (e.pointerType !== 'touch') return
    const endX = e.clientX
    if (touchStart !== null && endX !== null && endX !== undefined) {
      const distance = touchStart - endX
      const isLeftSwipe = distance > 50
      const isRightSwipe = distance < -50
      if (isLeftSwipe) {
        scrollByTab(1)
      } else if (isRightSwipe) {
        scrollByTab(-1)
      }
    }
    try { e.currentTarget.releasePointerCapture?.(e.pointerId) } catch {}
    pointerActiveRef.current = false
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
    { id: 'dashboard', name: 'Dashboard', icon: BarChart3, empty: false },
    { id: 'transactions', name: 'Transactions', icon: List, empty: false },
    { id: 'categories', name: 'Categories', icon: Settings, empty: false },
    { id: 'import', name: 'Import CSV', icon: Upload, empty: false },
    { id: 'plaid', name: 'Bank Connect', icon: Building2, empty: false },
  ]

  

  return (
    <div className="bg-sheikah-bg sheikah-pattern min-h-screen">
      {/* Page Navigation - Fixed Header */}
      <div className="sticky top-0 z-40 bg-sheikah-bg/80 backdrop-blur-md">
        <PageNavigation
          tabs={tabs}
          activeTab={activeTab}
          onTabChange={scrollToTab}
          canScrollLeft={canScrollLeft}
          canScrollRight={canScrollRight}
          onScrollLeft={() => scrollByTab(-1)}
          onScrollRight={() => scrollByTab(1)}
        />
      </div>

      {/* Main Content */}
      <main 
        ref={scrollContainerRef}
        onScroll={handleScroll}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 relative overflow-x-auto horizontal-scroll scroll-snap-x overflow-y-hidden"
        style={{ height: containerHeight, transition: 'height 200ms ease', touchAction: 'pan-x', overscrollBehaviorX: 'contain' }}
        onKeyDown={(e) => {
          // Disable keyboard navigation when any modal is open
          if (isAnyModalOpen) return
          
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
          <div ref={dashboardRef} className="w-screen max-w-7xl flex-shrink-0 scroll-snap-start px-4 sm:px-6 lg:px-8 self-start">
            <Dashboard 
              transactions={transactions} 
              categories={categories} 
              onEditTransaction={handleEditTransaction}
              onUpdateTransactionOptimistically={updateTransactionOptimistically}
              onNavigateToTransactions={handleNavigateToTransactions}
            />
          </div>
          
          {/* Transactions Tab */}
          <div ref={transactionsRef} className="w-screen max-w-7xl flex-shrink-0 scroll-snap-start px-4 sm:px-6 lg:px-8 self-start">
            <TransactionList
              key={`transactions-${activeTab === 'transactions' ? 'active' : 'inactive'}`}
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
          <div ref={categoriesRef} className="w-screen max-w-7xl flex-shrink-0 scroll-snap-start px-4 sm:px-6 lg:px-8 self-start">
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
          <div ref={importRef} className="w-screen max-w-7xl flex-shrink-0 scroll-snap-start px-4 sm:px-6 lg:px-8 self-start">
            <CSVImport
              onImport={importCSV}
              onDeleteAllTransactions={deleteAllTransactions}
              loading={loading}
            />
          </div>
          
          {/* Plaid Tab */}
          <div ref={plaidRef} className="w-screen max-w-7xl flex-shrink-0 scroll-snap-start px-4 sm:px-6 lg:px-8 self-start">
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