import { useState, useEffect } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import Dashboard from '../../components/budget/Dashboard'
import TransactionModal from '../../components/budget/TransactionModal'

function BudgetDashboardPage() {
  const navigate = useNavigate()
  const {
    userId,
    setLoading: setHeaderLoading,
    lastSyncResult,
    transactions,
    setTransactions,
    categories,
    setCategories
  } = useOutletContext() || {}

  useEffect(() => {
    if (lastSyncResult && lastSyncResult.imported > 0) {
      loadData(0)
    }
  }, [lastSyncResult])

  const [loading, setLoadingState] = useState(false)
  const setLoading = (val) => {
    setLoadingState(val)
    if (setHeaderLoading) setHeaderLoading(val)
  }
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [totalUnreviewedCount, setTotalUnreviewedCount] = useState(0)
  const [editingTransaction, setEditingTransaction] = useState(null)

  const PAGE_SIZE = 50

  useEffect(() => {
    loadData(0, (transactions && transactions.length > 0))
  }, [userId])

  const loadData = async (offsetVal = 0, silent = false) => {
    if (!silent) {
      setLoading(true)
    }
    try {
      const params = new URLSearchParams()
      params.set('limit', String(PAGE_SIZE))
      params.set('offset', String(offsetVal))
      params.set('reviewed', 'false')
      if (userId) params.set('userId', userId)
      const response = await fetch(`/budget-api?${params.toString()}`, { method: 'GET' })
      if (response.ok) {
        const data = await response.json()
        const fetchedTxs = data.transactions || []
        const fetchedCats = data.categories || null
        const total = data.total ?? fetchedTxs.length
        const unreviewedCount = data.unreviewedCount ?? total
        if (setTransactions) setTransactions(fetchedTxs)
        if (fetchedCats && setCategories) setCategories(fetchedCats)
        setTotalCount(total)
        setTotalUnreviewedCount(unreviewedCount)
        setHasMore(data.hasMore ?? (fetchedTxs.length < total))
      }
    } catch (error) {
      console.error('Error loading data:', error)
    } finally {
      if (!silent) {
        setLoading(false)
      }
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
      params.set('reviewed', 'false')
      if (userId) params.set('userId', userId)
      const response = await fetch(`/budget-api?${params.toString()}`, { method: 'GET' })
      if (response.ok) {
        const data = await response.json()
        const newTxs = data.transactions || []
        const total = data.total ?? totalCount
        if (data.unreviewedCount !== undefined) {
          setTotalUnreviewedCount(data.unreviewedCount)
        }
        if (newTxs.length > 0) {
          setTransactions(prev => {
            const existingIds = new Set(prev.map(t => t.id))
            const filteredNew = newTxs.filter(t => !existingIds.has(t.id))
            return [...prev, ...filteredNew]
          })
          setHasMore(data.hasMore ?? (currentOffset + newTxs.length < total))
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

  const optimisticUpdateTransaction = (transaction) => {
    const existing = transactions.find(t => t.id === transaction.id)
    if (existing) {
      const wasUnreviewed = existing.reviewed === false || existing.reviewed === 'false' || existing.reviewed === 0 || existing.reviewed === '0'
      const isNowReviewed = !(transaction.reviewed === false || transaction.reviewed === 'false' || transaction.reviewed === 0 || transaction.reviewed === '0')
      if (wasUnreviewed && isNowReviewed) {
        setTotalUnreviewedCount(prev => Math.max(0, prev - 1))
      } else if (!wasUnreviewed && !isNowReviewed) {
        setTotalUnreviewedCount(prev => prev + 1)
      }
    }
    setTransactions(prevTransactions => prevTransactions.map(tx => (tx.id === transaction.id ? transaction : tx)))
  }

  const updateTransactionOptimistically = async (transaction) => {
    optimisticUpdateTransaction(transaction)
    try {
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'updateTransaction', userId, data: transaction }),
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

  const handleNavigateToTransactions = (filters = {}) => {
    navigate('/budget/transactions', { state: { filters } })
  }

  const handleNavigateToCategory = ({ categoryId, name, monthStr } = {}) => {
    navigate('/budget/categories', { state: { categoryId, categoryName: name, monthStr } })
  }

  return (
    <>
      <Dashboard
        transactions={transactions}
        categories={categories}
        totalUnreviewedCount={totalUnreviewedCount}
        onEditTransaction={(tx) => setEditingTransaction(tx)}
        onUpdateTransactionOptimistically={updateTransactionOptimistically}
        onNavigateToTransactions={handleNavigateToTransactions}
        onNavigateToCategory={handleNavigateToCategory}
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
