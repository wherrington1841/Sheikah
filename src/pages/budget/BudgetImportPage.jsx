import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import CSVImport from '../../components/budget/CSVImport'

function BudgetImportPage() {
  const { setLoading: setHeaderLoading } = useOutletContext() || {}
  const [loading, setLoadingState] = useState(false)
  const setLoading = (val) => {
    setLoadingState(val)
    if (setHeaderLoading) setHeaderLoading(val)
  }

  const importCSV = async (csvData) => {
    setLoading(true)
    try {
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'importCSV', data: csvData }),
      })
      if (response.ok) {
        const result = await response.json()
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

  const deleteAllTransactions = async () => {
    if (!window.confirm('⚠️ DANGER: This will permanently delete ALL transactions. Categories will be preserved. Are you absolutely sure?')) {
      return
    }
    setLoading(true)
    try {
      const response = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'deleteAllTransactions' }),
      })
      if (response.ok) {
        return await response.json()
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

  return (
    <CSVImport
      onImport={importCSV}
      onDeleteAllTransactions={deleteAllTransactions}
      loading={loading}
    />
  )
}

export default BudgetImportPage
