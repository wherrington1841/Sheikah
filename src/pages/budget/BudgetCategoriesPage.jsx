import { useState, useEffect } from 'react'
import { useOutletContext } from 'react-router-dom'
import CategoryManager from '../../components/budget/CategoryManager'
import TransactionModal from '../../components/budget/TransactionModal'

function BudgetCategoriesPage() {
  const {
    setLoading: setHeaderLoading,
    transactions,
    setTransactions,
    categories,
    setCategories
  } = useOutletContext() || {}

  const [loading, setLoadingState] = useState(false)
  const setLoading = (val) => {
    setLoadingState(val)
    if (setHeaderLoading) setHeaderLoading(val)
  }
  const [editingTransaction, setEditingTransaction] = useState(null)
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })

  useEffect(() => {
    // Show non-silent loading on initial load or month switch if categories spending isn't ready
    loadData(selectedMonth.year, selectedMonth.month, false)
  }, [selectedMonth])

  const loadData = async (year, month, silent = false) => {
    if (!silent) {
      setLoading(true)
    }
    try {
      const qYear = year !== undefined ? year : selectedMonth.year
      const qMonth = month !== undefined ? month : selectedMonth.month
      const [catRes, txRes] = await Promise.all([
        fetch(`/budget-api?action=getCategories&year=${qYear}&month=${qMonth}`, { method: 'GET' }),
        fetch(`/budget-api?action=getTransactions&limit=1000`, { method: 'GET' })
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
          setTransactions(txData.transactions)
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
        selectedMonth={selectedMonth}
        onMonthChange={setSelectedMonth}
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
