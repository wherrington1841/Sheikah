import { useState, useEffect } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import Dashboard from '../../components/budget/Dashboard'
import TransactionModal from '../../components/budget/TransactionModal'

function BudgetDashboardPage() {
  const navigate = useNavigate()
  const { setLoading: setHeaderLoading } = useOutletContext() || {}
  const [transactions, setTransactions] = useState(() => {
    try {
      const cached = localStorage.getItem('sheikah_budget_transactions')
      return cached ? JSON.parse(cached) : []
    } catch (e) {
      return []
    }
  })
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
  const [loading, setLoadingState] = useState(false)
  const setLoading = (val) => {
    setLoadingState(val)
    if (setHeaderLoading) setHeaderLoading(val)
  }
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [editingTransaction, setEditingTransaction] = useState(null)

  const PAGE_SIZE = 50

  useEffect(() => {
    loadData(0)
  }, [])

  const updateCache = (newTxs, newCats) => {
    try {
      if (newTxs !== undefined) localStorage.setItem('sheikah_budget_transactions', JSON.stringify(newTxs))
      if (newCats !== undefined) localStorage.setItem('sheikah_budget_categories', JSON.stringify(newCats))
    } catch (e) {
      console.error('Error caching budget data:', e)
    }
  }

  const loadData = async (offsetVal = 0) => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.set('limit', String(PAGE_SIZE))
      params.set('offset', String(offsetVal))
      const response = await fetch(`/budget-api?${params.toString()}`, { method: 'GET' })
      if (response.ok) {
        const data = await response.json()
        const fetchedTxs = data.transactions || []
        const fetchedCats = data.categories || null
        const total = data.total ?? fetchedTxs.length
        setTransactions(fetchedTxs)
        if (fetchedCats) setCategories(fetchedCats)
        setTotalCount(total)
        setHasMore(data.hasMore ?? (fetchedTxs.length < total))
        updateCache(fetchedTxs, fetchedCats || undefined)
      }
    } catch (error) {
      console.error('Error loading data:', error)
    } finally {
      setLoading(false)
    }
  }

  const loadMoreData = async () => {
    if (loadingMore || !hasMore) return
    setLoadingMore(true)
    try {
      const currentOffset = transactions.length
      const params = new URLSearchParams()
      params.set('limit', String(PAGE_SIZE))
      params.set('offset', String(currentOffset))
      const response = await fetch(`/budget-api?action=getTransactions&${params.toString()}`, { method: 'GET' })
      if (response.ok) {
        const data = await response.json()
        const newTxs = data.transactions || []
        const total = data.total ?? totalCount
        if (newTxs.length > 0) {
          setTransactions(prev => {
            const existingIds = new Set(prev.map(t => t.id))
            const filteredNew = newTxs.filter(t => !existingIds.has(t.id))
            const updated = [...prev, ...filteredNew]
            setHasMore(data.hasMore ?? (updated.length < total))
            updateCache(updated)
            return updated
          })
        } else {
          setHasMore(false)
        }
        setTotalCount(total)
      }
    } catch (error) {
      console.error('Error loading more transactions:', error)
    } finally {
      setLoadingMore(false)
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

  const optimisticUpdateTransaction = (transaction) => {
    setTransactions(prevTransactions => {
      const updated = prevTransactions.map(tx => (tx.id === transaction.id ? transaction : tx))
      updateCache(updated)
      return updated
    })
  }

  const updateTransactionOptimistically = async (transaction) => {
    optimisticUpdateTransaction(transaction)
    try {
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'updateTransaction', data: transaction }),
      })
      if (!response.ok) {
        console.error('Failed to update transaction, reverting optimistic update')
      }
    } catch (error) {
      console.error('Error updating transaction:', error)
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

  const handleNavigateToTransactions = (filters = {}) => {
    navigate('/budget/transactions', { state: { filters } })
  }

  return (
    <>
      <Dashboard
        transactions={transactions}
        categories={categories}
        onEditTransaction={(tx) => setEditingTransaction(tx)}
        onUpdateTransactionOptimistically={updateTransactionOptimistically}
        onNavigateToTransactions={handleNavigateToTransactions}
        onLoadMore={loadMoreData}
        hasMoreServer={hasMore}
        loadingMoreServer={loadingMore}
      />

      {editingTransaction && (
        <TransactionModal
          transaction={editingTransaction}
          categories={categories}
          onUpdateTransaction={updateTransaction}
          onUpdateTransactionOptimistically={updateTransactionOptimistically}
          onDeleteTransaction={deleteTransaction}
          onClose={() => setEditingTransaction(null)}
          loading={loading}
        />
      )}
    </>
  )
}

export default BudgetDashboardPage
