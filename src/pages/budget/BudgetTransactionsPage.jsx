import { useState, useEffect } from 'react'
import { useLocation, useOutletContext } from 'react-router-dom'
import TransactionList from '../../components/budget/TransactionList'
import TransactionModal from '../../components/budget/TransactionModal'

function BudgetTransactionsPage() {
  const location = useLocation()
  const { setLoading: setHeaderLoading, lastSyncResult } = useOutletContext() || {}

  useEffect(() => {
    if (lastSyncResult && lastSyncResult.imported > 0) {
      loadData()
    }
  }, [lastSyncResult])

  const initialFilters = location.state?.filters || { categoryId: '', type: '' }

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
  const [editingTransaction, setEditingTransaction] = useState(null)
  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState(initialFilters?.categoryId || '')
  const [selectedType, setSelectedType] = useState(initialFilters?.type || '')

  const PAGE_SIZE = 50

  const buildFilterQuery = (offsetVal = 0, currentSearch = search, currentCat = selectedCategory, currentType = selectedType) => {
    const params = new URLSearchParams()
    params.set('limit', String(PAGE_SIZE))
    params.set('offset', String(offsetVal))
    if (currentSearch) params.set('search', currentSearch)
    if (currentCat) params.set('categoryId', currentCat)
    if (currentType) params.set('type', currentType)
    return params.toString()
  }

  useEffect(() => {
    loadData(0, search, selectedCategory, selectedType)
  }, [search, selectedCategory, selectedType])

  const updateCache = (newTxs, newCats, newConns) => {
    try {
      if (newTxs !== undefined) localStorage.setItem('sheikah_budget_transactions', JSON.stringify(newTxs))
      if (newCats !== undefined) localStorage.setItem('sheikah_budget_categories', JSON.stringify(newCats))
      if (newConns !== undefined) localStorage.setItem('sheikah_budget_plaid_connections', JSON.stringify(newConns))
    } catch (e) {
      console.error('Error caching budget data:', e)
    }
  }

  const [totalCount, setTotalCount] = useState(0)

  const [plaidConnections, setPlaidConnections] = useState(() => {
    try {
      const cached = localStorage.getItem('sheikah_budget_plaid_connections')
      return cached ? JSON.parse(cached) : []
    } catch (e) {
      return []
    }
  })

  const loadData = async (offsetVal = 0, currentSearch = search, currentCat = selectedCategory, currentType = selectedType) => {
    setLoading(true)
    try {
      const queryString = buildFilterQuery(offsetVal, currentSearch, currentCat, currentType)
      const response = await fetch(`/budget-api?${queryString}`, { method: 'GET' })
      if (response.ok) {
        const data = await response.json()
        const fetchedTxs = data.transactions || []
        const fetchedCats = data.categories || null
        const fetchedConns = data.plaidConnections || []
        const total = data.total ?? fetchedTxs.length
        setTransactions(fetchedTxs)
        if (fetchedCats) setCategories(fetchedCats)
        setPlaidConnections(fetchedConns)
        setTotalCount(total)
        setHasMore(data.hasMore ?? (fetchedTxs.length < total))
        updateCache(fetchedTxs, fetchedCats || undefined, fetchedConns)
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
      const queryString = buildFilterQuery(currentOffset, search, selectedCategory, selectedType)
      const response = await fetch(`/budget-api?action=getTransactions&${queryString}`, { method: 'GET' })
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

  const addTransaction = async (transaction) => {
    setLoading(true)
    try {
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'addTransaction', data: transaction }),
      })
      if (response.ok) {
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
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'updateTransaction', data: transaction }),
      })
      if (response.ok) {
        const result = await response.json()
        const updatedTx = result.transaction || transaction
        setTransactions(prev => {
          const updated = prev.map(t => (t.id === updatedTx.id ? updatedTx : t))
          updateCache(updated)
          return updated
        })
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
      if (response.ok) {
        const result = await response.json()
        if (result.transaction) {
          optimisticUpdateTransaction(result.transaction)
        }
      } else {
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
        setTransactions(prev => {
          const updated = prev.filter(t => t.id !== id)
          updateCache(updated)
          return updated
        })
        setTotalCount(prev => Math.max(0, prev - 1))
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
      <TransactionList
        transactions={transactions}
        categories={categories}
        plaidConnections={plaidConnections}
        onEditTransaction={(tx) => setEditingTransaction(tx)}
        onAddTransaction={addTransaction}
        onUpdateTransactionOptimistically={updateTransactionOptimistically}
        loading={loading}
        initialFilters={initialFilters}
        onLoadMore={loadMoreData}
        hasMoreServer={hasMore}
        loadingMoreServer={loadingMore}
        searchTerm={search}
        onSearchChange={setSearch}
        selectedCategory={selectedCategory}
        onCategoryChange={setSelectedCategory}
        selectedType={selectedType}
        onTypeChange={setSelectedType}
        totalCount={totalCount}
      />

      {editingTransaction && (
        <TransactionModal
          transaction={editingTransaction}
          categories={categories}
          plaidConnections={plaidConnections}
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

export default BudgetTransactionsPage
