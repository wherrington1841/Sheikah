import { useState, useEffect } from 'react'
import { useOutletContext } from 'react-router-dom'
import CategoryManager from '../../components/budget/CategoryManager'
import TransactionModal from '../../components/budget/TransactionModal'

function BudgetCategoriesPage() {
  const { setLoading: setHeaderLoading } = useOutletContext() || {}
  const [categories, setCategories] = useState(() => {
    const defaultCategories = [
      { id: 1, name: 'Food & Dining', type: 'expense', color: '#ef4444' },
      { id: 2, name: 'Transportation', type: 'expense', color: '#f97316' },
      { id: 3, name: 'Shopping', type: 'expense', color: '#eab308' },
      { id: 4, name: 'Entertainment', type: 'expense', color: '#84cc16' },
      { id: 5, name: 'Bills & Utilities', type: 'expense', color: '#06b6d4' },
      { id: 6, name: 'Salary', type: 'income', color: '#10b981' },
      { id: 7, name: 'Freelance', type: 'income', color: '#8b5cf6' },
    ]
    try {
      const cached = localStorage.getItem('sheikah_budget_categories')
      return cached ? JSON.parse(cached) : defaultCategories
    } catch (e) {
      return defaultCategories
    }
  })
  const [transactions, setTransactions] = useState(() => {
    try {
      const cached = localStorage.getItem('sheikah_budget_transactions')
      return cached ? JSON.parse(cached) : []
    } catch (e) {
      return []
    }
  })
  const [loading, setLoadingState] = useState(false)
  const setLoading = (val) => {
    setLoadingState(val)
    if (setHeaderLoading) setHeaderLoading(val)
  }
  const [editingTransaction, setEditingTransaction] = useState(null)

  useEffect(() => {
    loadData()
  }, [])

  const updateCache = (newTxs, newCats) => {
    try {
      if (newTxs !== undefined) localStorage.setItem('sheikah_budget_transactions', JSON.stringify(newTxs))
      if (newCats !== undefined) localStorage.setItem('sheikah_budget_categories', JSON.stringify(newCats))
    } catch (e) {
      console.error('Error caching budget data:', e)
    }
  }

  const loadData = async () => {
    setLoading(true)
    try {
      const response = await fetch('/budget-api', { method: 'GET' })
      if (response.ok) {
        const data = await response.json()
        const fetchedTxs = data.transactions || []
        const fetchedCats = data.categories || null
        setTransactions(fetchedTxs)
        if (fetchedCats) setCategories(fetchedCats)
        updateCache(fetchedTxs, fetchedCats || undefined)
      }
    } catch (error) {
      console.error('Error loading data:', error)
    } finally {
      setLoading(false)
    }
  }

  const addCategory = async (category) => {
    setLoading(true)
    try {
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'addCategory', data: category }),
      })
      if (response.ok) {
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
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'updateCategory', data: category }),
      })
      if (response.ok) {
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
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'deleteCategory', id }),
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
        body: JSON.stringify({ action: 'updateTransaction', data: transaction }),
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
        body: JSON.stringify({ action: 'deleteTransaction', id }),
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

  return (
    <>
      <CategoryManager
        categories={categories}
        onAddCategory={addCategory}
        onUpdateCategory={updateCategory}
        onDeleteCategory={deleteCategory}
        loading={loading}
        transactions={transactions}
        onEditTransaction={(tx) => setEditingTransaction(tx)}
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
