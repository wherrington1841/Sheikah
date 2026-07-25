import { useState, useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import TransactionList from '../../components/budget/TransactionList'
import TransactionModal from '../../components/budget/TransactionModal'

function BudgetTransactionsPage() {
  const location = useLocation()
  const initialFilters = location.state?.filters || { categoryId: '', type: '' }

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

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    setLoading(true)
    try {
      const response = await fetch('/sheets-api', { method: 'GET' })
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
      const response = await fetch('/sheets-api', {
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
      const response = await fetch('/sheets-api', {
        method: 'PUT',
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
    setTransactions(prevTransactions =>
      prevTransactions.map(tx => (tx.id === transaction.id ? transaction : tx))
    )
  }

  const updateTransactionOptimistically = async (transaction) => {
    optimisticUpdateTransaction(transaction)
    try {
      const response = await fetch('/sheets-api', {
        method: 'PUT',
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
      const response = await fetch('/sheets-api', {
        method: 'DELETE',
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
      <TransactionList
        transactions={transactions}
        categories={categories}
        onEditTransaction={(tx) => setEditingTransaction(tx)}
        onAddTransaction={addTransaction}
        onUpdateTransactionOptimistically={updateTransactionOptimistically}
        loading={loading}
        initialFilters={initialFilters}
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

export default BudgetTransactionsPage
