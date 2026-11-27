import { useState, useEffect, useCallback } from 'react'
import { useLocation, useOutletContext } from 'react-router-dom'
import { Plus } from 'lucide-react'
import CategoryManager from '../../components/budget/CategoryManager'
import TransactionModal from '../../components/budget/TransactionModal'

function BudgetCategoriesPage() {
  const location = useLocation()
  const navState = location.state || {}
  const {
    userId,
    setLoading: setHeaderLoading,
    transactions,
    setTransactions,
    categories,
    setCategories,
    setHeaderExtra,
  } = useOutletContext() || {}

  const [isAddingCategory, setIsAddingCategory] = useState(false)
  const [loading, setLoadingState] = useState(false)
  const setLoading = (val) => {
    setLoadingState(val)
    if (setHeaderLoading) setHeaderLoading(val)
  }

  useEffect(() => {
    return () => {
      if (setHeaderLoading) setHeaderLoading(false)
    }
  }, [setHeaderLoading])
  const [editingTransaction, setEditingTransaction] = useState(null)
  const [selectedMonth, setSelectedMonth] = useState(() => {
    if (navState.monthStr && /^\d{4}-\d{2}$/.test(navState.monthStr)) {
      const [y, m] = navState.monthStr.split('-').map(Number)
      if (!isNaN(y) && !isNaN(m) && m >= 1 && m <= 12) {
        return { year: y, month: m - 1 }
      }
    }
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })

  useEffect(() => {
    setHeaderExtra?.(
      <button
        onClick={() => setIsAddingCategory(true)}
        className="p-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center cursor-pointer transition-colors shadow-xs"
        title="Add Category"
        aria-label="Add Category"
      >
        <Plus className="w-4 h-4 text-white" />
      </button>
    )
    return () => {
      setHeaderExtra?.(null)
    }
  }, [setHeaderExtra])

  const initialMountRef = useState({ current: true })[0]
  useEffect(() => {
    // If it's a month switch or user switch (not initial mount with cached categories), show loading state
    const isInitial = initialMountRef.current
    initialMountRef.current = false
    const shouldBeSilent = isInitial && categories && categories.length > 0
    loadData(selectedMonth.year, selectedMonth.month, shouldBeSilent)
  }, [selectedMonth, userId])

  const loadData = async (year, month, silent = false) => {
    if (!silent) {
      setLoading(true)
    }
    try {
      const qYear = year !== undefined ? year : selectedMonth.year
      const qMonth = month !== undefined ? month : selectedMonth.month
      const uParam = userId ? `&userId=${encodeURIComponent(userId)}` : ''
      const [catRes, txRes] = await Promise.all([
        fetch(`/budget-api?action=getCategories&year=${qYear}&month=${qMonth}${uParam}`, { method: 'GET' }),
        fetch(`/budget-api?year=${qYear}&month=${qMonth}&limit=1000${uParam}`, { method: 'GET' })
      ])

      if (catRes.ok) {
        const data = await catRes.json()
        if (data.categories && setCategories) {
          setCategories(data.categories)
        }
      }

      if (txRes.ok) {
        const txData = await txRes.json()
        if (txData.transactions && setTransactions) {
          setTransactions(prev => {
            const incomingIds = new Set(txData.transactions.map(t => t.id))
            const kept = (prev || []).filter(t => !incomingIds.has(t.id))
            return [...txData.transactions, ...kept]
          })
        }
      }
    } catch (error) {
      console.error('Error loading categories data:', error)
    } finally {
      if (!silent) {
        setLoading(false)
      }
    }
  }

  const fetchCategoryTransactions = useCallback(async (categoryId, categoryType) => {
    try {
      const uParam = userId ? `&userId=${encodeURIComponent(userId)}` : ''
      const url = categoryType === 'income'
        ? `/budget-api?action=getTransactions&type=income&limit=1000${uParam}`
        : `/budget-api?action=getTransactions&categoryId=${categoryId}&limit=1000${uParam}`
      const res = await fetch(url, { method: 'GET' })
      if (res.ok) {
        const data = await res.json()
        if (data.transactions && setTransactions) {
          setTransactions(prev => {
            const existingIds = new Set(data.transactions.map(t => t.id))
            const remaining = (prev || []).filter(t => !existingIds.has(t.id))
            return [...remaining, ...data.transactions]
          })
        }
      }
    } catch (err) {
      console.error('Error fetching category transactions:', err)
    }
  }, [setTransactions, userId])

  const addCategory = async (category) => {
    try {
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'addCategory', userId, data: category }),
      })
      if (response.ok) {
        await loadData(selectedMonth.year, selectedMonth.month, true)
      }
    } catch (error) {
      console.error('Error adding category:', error)
    }
  }

  const updateCategory = async (category) => {
    // Optimistically update local categories state immediately
    if (setCategories) {
      setCategories(prevCategories =>
        prevCategories.map(cat => (cat.id === category.id ? { ...cat, ...category } : cat))
      )
    }

    try {
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'updateCategory', userId, data: category }),
      })
      if (response.ok) {
        // Background fetch to sync exact calculated totals/spending silently
        loadData(selectedMonth.year, selectedMonth.month, true)
      } else {
        // Revert or re-fetch on failure
        loadData(selectedMonth.year, selectedMonth.month, true)
      }
    } catch (error) {
      console.error('Error updating category:', error)
      loadData(selectedMonth.year, selectedMonth.month, true)
    }
  }

  const deleteCategory = async (id) => {
    setLoading(true)
    try {
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'deleteCategory', userId, id }),
      })
      if (response.ok) {
        await loadData()
      }
    } catch (error) {
      console.error('Error deleting category:', error)
    } finally {
      setLoading(false)
    }
  }

  const updateTransaction = async (transaction, shouldReloadData = true) => {
    setLoading(true)
    try {
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'updateTransaction', userId, data: transaction }),
      })
      if (response.ok && shouldReloadData) {
        await loadData()
        setEditingTransaction(null)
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
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'deleteTransaction', userId, id }),
      })
      if (response.ok) {
        await loadData()
        setEditingTransaction(null)
      }
    } catch (error) {
      console.error('Error deleting transaction:', error)
    } finally {
      setLoading(false)
    }
  }

  const batchUpdateCategories = async (categoriesArray) => {
    if (setCategories && Array.isArray(categoriesArray)) {
      setCategories(prevCategories => {
        const updateMap = new Map(categoriesArray.map(c => [c.id, c]))
        return (prevCategories || []).map(cat => updateMap.has(cat.id) ? { ...cat, ...updateMap.get(cat.id) } : cat)
      })
    }

    try {
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'batchUpdateCategories', userId, categories: categoriesArray }),
      })
      if (response.ok) {
        loadData(selectedMonth.year, selectedMonth.month, true)
      } else {
        loadData(selectedMonth.year, selectedMonth.month, true)
      }
    } catch (error) {
      console.error('Error batch updating categories:', error)
      loadData(selectedMonth.year, selectedMonth.month, true)
    }
  }

  return (
    <>
      <CategoryManager
        categories={categories}
        onAddCategory={addCategory}
        onUpdateCategory={updateCategory}
        onBatchUpdateCategories={batchUpdateCategories}
        onDeleteCategory={deleteCategory}
        loading={loading}
        transactions={transactions}
        onEditTransaction={(tx) => setEditingTransaction(tx)}
        selectedMonth={selectedMonth}
        onMonthChange={setSelectedMonth}
        isAdding={isAddingCategory}
        setIsAdding={setIsAddingCategory}
        onFetchCategoryTransactions={fetchCategoryTransactions}
        initialCategoryId={navState.categoryId}
        initialCategoryName={navState.categoryName}
      />

      {editingTransaction && (
        <TransactionModal
          transaction={editingTransaction}
          categories={categories}
          onUpdateTransaction={updateTransaction}
          onDeleteTransaction={deleteTransaction}
          onClose={() => setEditingTransaction(null)}
          loading={loading}
        />
      )}
    </>
  )
}

export default BudgetCategoriesPage
