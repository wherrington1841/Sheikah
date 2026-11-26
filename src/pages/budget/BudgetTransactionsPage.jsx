import { useState, useEffect } from 'react'
import { useLocation, useOutletContext } from 'react-router-dom'
import TransactionList from '../../components/budget/TransactionList'
import TransactionModal from '../../components/budget/TransactionModal'

function BudgetTransactionsPage() {
  const location = useLocation()
  const {
    userId,
    setLoading: setHeaderLoading,
    lastSyncResult,
    transactions,
    setTransactions,
    categories,
    setCategories,
    plaidConnections,
    setPlaidConnections
  } = useOutletContext() || {}

  useEffect(() => {
    if (lastSyncResult && lastSyncResult.imported > 0) {
      loadData()
    }
  }, [lastSyncResult])

  const initialFilters = location.state?.filters || { categoryId: '', type: '', accountId: '', monthStr: '' }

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
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [editingTransaction, setEditingTransaction] = useState(null)
  const [search, setSearch] = useState(initialFilters?.search || '')
  const [selectedCategory, setSelectedCategory] = useState(initialFilters?.categoryId || '')
  const [selectedType, setSelectedType] = useState(initialFilters?.type || '')
  const [selectedAccount, setSelectedAccount] = useState(initialFilters?.accountId || '')
  const [selectedMonthStr, setSelectedMonthStr] = useState(initialFilters?.monthStr || '')

  const PAGE_SIZE = 50

  const buildFilterQuery = (offsetVal = 0, currentSearch = search, currentCat = selectedCategory, currentType = selectedType, currentAccount = selectedAccount, currentMonthStr = selectedMonthStr) => {
    const params = new URLSearchParams()
    params.set('limit', String(PAGE_SIZE))
    params.set('offset', String(offsetVal))
    if (userId) params.set('userId', userId)
    if (currentSearch) params.set('search', currentSearch)
    if (currentCat) params.set('categoryId', currentCat)
    if (currentType) params.set('type', currentType)
    if (currentAccount) params.set('accountId', currentAccount)
    if (currentMonthStr) params.set('monthStr', currentMonthStr)
    return params.toString()
  }

  useEffect(() => {
    // Show loading indicator when searching or switching account/category/type filters or switching user
    loadData(0, search, selectedCategory, selectedType, selectedAccount, selectedMonthStr, false)
  }, [search, selectedCategory, selectedType, selectedAccount, selectedMonthStr, userId])

  const [totalCount, setTotalCount] = useState(0)

  const loadData = async (offsetVal = 0, currentSearch = search, currentCat = selectedCategory, currentType = selectedType, currentAccount = selectedAccount, currentMonthStr = selectedMonthStr, silent = false) => {
    if (!silent) {
      setLoading(true)
    }
    try {
      const queryString = buildFilterQuery(offsetVal, currentSearch, currentCat, currentType, currentAccount, currentMonthStr)
      const response = await fetch(`/budget-api?${queryString}`, { method: 'GET' })
      if (response.ok) {
        const data = await response.json()
        const fetchedTxs = data.transactions || []
        const fetchedCats = data.categories || null
        const fetchedConns = data.plaidConnections || []
        const total = data.total ?? fetchedTxs.length
        if (setTransactions) {
          if (offsetVal === 0) {
            setTransactions(fetchedTxs)
          } else {
            setTransactions(prev => [...prev, ...fetchedTxs])
          }
        }
        if (fetchedCats && setCategories) setCategories(fetchedCats)
        if (fetchedConns && setPlaidConnections) setPlaidConnections(fetchedConns)
        setTotalCount(total)
        setHasMore(data.hasMore ?? (fetchedTxs.length < total && fetchedTxs.length >= PAGE_SIZE))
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
      const queryString = buildFilterQuery(currentOffset, search, selectedCategory, selectedType, selectedAccount, selectedMonthStr)
      const response = await fetch(`/budget-api?action=getTransactions&${queryString}`, { method: 'GET' })
      if (response.ok) {
        const data = await response.json()
        const newTxs = data.transactions || []
        const total = data.total ?? totalCount
        if (newTxs.length > 0) {
          setTransactions(prev => {
            const existingIds = new Set(prev.map(t => t.id))
            const filteredNew = newTxs.filter(t => !existingIds.has(t.id))
            return [...prev, ...filteredNew]
          })
          setHasMore(data.hasMore ?? (currentOffset + newTxs.length < total && newTxs.length >= PAGE_SIZE))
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
    try {
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'addTransaction', userId, data: transaction }),
      })
      if (response.ok) {
        await loadData(0, search, selectedCategory, selectedType, selectedAccount, selectedMonthStr, true)
      }
    } catch (error) {
      console.error('Error adding transaction:', error)
    }
  }

  const updateTransaction = async (transaction, shouldReloadData = true) => {
    try {
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'updateTransaction', userId, data: transaction }),
      })
      if (response.ok) {
        const result = await response.json()
        const updatedTx = result.transaction || transaction
        setTransactions(prev => prev.map(t => (t.id === updatedTx.id ? updatedTx : t)))
        setEditingTransaction(null)
      }
    } catch (error) {
      console.error('Error updating transaction:', error)
    }
  }

  const optimisticUpdateTransaction = (transaction) => {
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
    try {
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'deleteTransaction', userId, id }),
      })
      if (response.ok) {
        setTransactions(prev => prev.filter(t => t.id !== id))
        setTotalCount(prev => Math.max(0, prev - 1))
        setEditingTransaction(null)
      }
    } catch (error) {
      console.error('Error deleting transaction:', error)
    }
  }

  const splitTransaction = async (originalTransactionId, splits) => {
    try {
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'splitTransaction',
          userId,
          originalTransactionId,
          splits
        }),
      })
      if (response.ok) {
        const result = await response.json()
        const createdTxs = result.createdTransactions || []
        const deletedId = result.deletedId || originalTransactionId

        setTransactions(prev => {
          const filtered = prev.filter(t => t.id !== deletedId)
          return [...createdTxs, ...filtered]
        })
        setTotalCount(prev => Math.max(0, prev - 1 + createdTxs.length))
        setEditingTransaction(null)
        loadData(0, search, selectedCategory, selectedType, selectedAccount, selectedMonthStr, true)
      }
    } catch (error) {
      console.error('Error splitting transaction:', error)
    }
  }

  const amortizeTransaction = async (originalTransactionId, installments) => {
    try {
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'amortizeTransaction',
          userId,
          originalTransactionId,
          installments
        }),
      })
      if (response.ok) {
        const result = await response.json()
        const createdTxs = result.createdTransactions || []
        const deletedId = result.deletedId || originalTransactionId

        setTransactions(prev => {
          const filtered = prev.filter(t => t.id !== deletedId)
          return [...createdTxs, ...filtered]
        })
        setTotalCount(prev => Math.max(0, prev - 1 + createdTxs.length))
        setEditingTransaction(null)
        loadData(0, search, selectedCategory, selectedType, selectedAccount, selectedMonthStr, true)
      }
    } catch (error) {
      console.error('Error amortizing transaction:', error)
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
        onSplitTransaction={splitTransaction}
        onAmortizeTransaction={amortizeTransaction}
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
        selectedAccount={selectedAccount}
        onAccountChange={setSelectedAccount}
        selectedMonthStr={selectedMonthStr}
        onMonthStrChange={setSelectedMonthStr}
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
          onSplitTransaction={splitTransaction}
          onAmortizeTransaction={amortizeTransaction}
          onClose={() => setEditingTransaction(null)}
          loading={loading}
        />
      )}
    </>
  )
}

export default BudgetTransactionsPage
