import { useState, useCallback } from 'react'
import { Upload, FileText, AlertTriangle, CheckCircle } from 'lucide-react'

function CSVImport({ 
  onImport, 
  onDeleteAllTransactions, 
  loading,
  tabs,
  activeTab,
  onTabChange,
  canScrollLeft,
  canScrollRight,
  onScrollLeft,
  onScrollRight
}) {
  const [dragActive, setDragActive] = useState(false)
  const [csvData, setCsvData] = useState(null)
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState(null)

  const handleDrag = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true)
    } else if (e.type === 'dragleave') {
      setDragActive(false)
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)

    const files = e.dataTransfer.files
    if (files?.[0]) {
      handleFile(files[0])
    }
  }

  const handleFileSelect = (e) => {
    const files = e.target.files
    if (files?.[0]) {
      handleFile(files[0])
    }
  }

  const handleFile = (file) => {
    if (file.type !== 'text/csv' && !file.name.endsWith('.csv')) {
      alert('Please select a CSV file')
      return
    }

    const reader = new FileReader()
    reader.onload = (e) => {
      const text = e.target.result
      parseCSV(text)
    }
    reader.readAsText(file)
  }

  const parseCSV = async (text) => {
    const lines = text.split('\n').filter(line => line.trim())
    if (lines.length < 2) {
      alert('CSV file must have at least a header row and one data row')
      return
    }

    const headers = parseCSVLine(lines[0])
    const data = lines.slice(1).map(line => {
      const values = parseCSVLine(line)
      const row = {}
      headers.forEach((header, index) => {
        row[header] = values[index] || ''
      })
      return row
    })

    // Import directly without preview
    setCsvData(data)
    await importData(data)
  }

  const parseCSVLine = (line) => {
    const result = []
    let current = ''
    let inQuotes = false
    
    for (let i = 0; i < line.length; i++) {
      const char = line[i]
      
      if (char === '"') {
        inQuotes = !inQuotes
      } else if (char === ',' && !inQuotes) {
        result.push(current.trim())
        current = ''
      } else {
        current += char
      }
    }
    
    result.push(current.trim())
    return result
  }

  const importData = async (data) => {
    if (!data || data.length === 0) {
      alert('No data to import')
      return
    }

    setImporting(true)
    try {
      const result = await onImport(data)
      
      // Ensure result has the expected structure
      console.log('Raw import result:', result, typeof result)
      
      if (result && typeof result === 'object' && !Array.isArray(result)) {
        const safeResult = {
          imported: Number(result.imported.imported) || 0,
          categoriesCreated: Number(result.imported.categoriesCreated) || 0
        }
        console.log('Setting import result:', safeResult)
        
        // Double-check that our values are actually numbers
        if (typeof safeResult.imported !== 'number' || typeof safeResult.categoriesCreated !== 'number') {
          console.error('Failed to convert to numbers:', safeResult)
          setImportResult({ imported: 0, categoriesCreated: 0 })
        } else {
          setImportResult(safeResult)
        }
      } else {
        console.error('Unexpected result format:', result)
        setImportResult({ imported: 0, categoriesCreated: 0 })
      }
      
      setCsvData(null)
    } catch (error) {
      console.error('Import failed:', error)
      alert('Import failed. Please try again.')
      setImportResult(null) // Clear any previous result
    } finally {
      setImporting(false)
    }
  }

  const reset = () => {
    setCsvData(null)
    setImportResult(null)
  }

  if (importResult && 
      typeof importResult === 'object' && 
      !Array.isArray(importResult) &&
      typeof importResult.imported === 'number' && 
      typeof importResult.categoriesCreated === 'number') {
    return (
      <div className="max-w-4xl mx-auto">
        <div className="bg-white dark:bg-slate-900 border border-transparent dark:border-slate-800 rounded-lg shadow">
          <div className="p-6 border-b border-gray-200 dark:border-slate-800">
            <div className="flex items-center">
              <CheckCircle className="w-5 h-5 text-green-600 dark:text-green-400 mr-2" />
              <h2 className="text-xl font-semibold text-gray-900 dark:text-slate-100">Import Complete</h2>
            </div>
          </div>
          <div className="p-6">
            <div className="bg-green-50 dark:bg-green-500/10 border border-green-200 dark:border-green-500/30 rounded-md p-4">
              <div className="flex">
                <CheckCircle className="w-5 h-5 text-green-400 mt-0.5 mr-3" />
                <div>
                  <h3 className="text-sm font-medium text-green-800 dark:text-green-300">
                    Successfully imported {importResult.imported} transactions
                  </h3>
                  <p className="mt-1 text-sm text-green-700 dark:text-green-400">
                    All transactions have been added to your budget tracker.
                    {importResult.categoriesCreated > 0 && (
                      <span className="block mt-1">
                        Created {importResult.categoriesCreated} new categories.
                      </span>
                    )}
                  </p>
                </div>
              </div>
            </div>
            <div className="mt-6">
              <button
                onClick={reset}
                className="px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700 transition-colors"
              >
                Import More Data
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white dark:bg-slate-900 border border-transparent dark:border-slate-800 rounded-lg shadow">
          <div className="p-6 border-b border-gray-200 dark:border-slate-800">
            <div className="flex items-center">
              <Upload className="w-5 h-5 text-gray-600 dark:text-slate-400 mr-2" />
              <h2 className="text-xl font-semibold text-gray-900 dark:text-slate-100">Import CSV Data</h2>
            </div>
            <p className="text-gray-600 dark:text-slate-400 mt-1">
              Upload your transaction CSV file to import all data at once
            </p>
          </div>

        {/* Danger Zone */}
        <div className="border-t border-gray-200 dark:border-slate-800 bg-red-50 dark:bg-red-500/10">
          <div className="p-6">
            <div className="flex items-start">
              <button
                onClick={onDeleteAllTransactions}
                disabled={loading || importing}
                className="ml-4 px-4 py-2 bg-red-600 text-white text-sm rounded-md hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium"
              >
                🗑️ Delete All Transactions
              </button>
            </div>
          </div>
        </div>

        <div className="p-6">
          {importing ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
              <h3 className="text-lg font-medium text-gray-900 dark:text-slate-100 mb-2">Importing CSV Data</h3>
              <p className="text-gray-500 dark:text-slate-400">
                Processing transactions and creating categories...
              </p>
            </div>
          ) : (
            <div
              className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
                dragActive
                  ? 'border-primary-500 bg-primary-50 dark:bg-blue-500/10'
                  : 'border-gray-300 dark:border-slate-700 hover:border-gray-400 dark:hover:border-slate-600'
              }`}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
            >
              <FileText className="w-12 h-12 text-gray-400 dark:text-slate-500 mx-auto mb-4" />
              <div className="text-lg font-medium text-gray-900 dark:text-slate-100 mb-2">
                Drop your CSV file here, or click to browse
              </div>
              <p className="text-gray-500 dark:text-slate-400 mb-4">
                Expected columns: date, name, amount, status, category, excluded, tags, type, account, account mask, note, recurring
              </p>
              <p className="text-sm text-gray-400 dark:text-slate-500 mb-4">
                Import will begin automatically after file selection
              </p>
              <input
                type="file"
                accept=".csv"
                onChange={handleFileSelect}
                className="hidden"
                id="csv-upload"
                disabled={loading || importing}
              />
              <label
                htmlFor="csv-upload"
                className={`inline-flex items-center px-4 py-2 rounded-md cursor-pointer transition-colors ${
                  loading || importing
                    ? 'bg-gray-300 dark:bg-slate-700 text-gray-500 dark:text-slate-400 cursor-not-allowed'
                    : 'bg-primary-600 text-white hover:bg-primary-700'
                }`}
              >
                <Upload className="w-4 h-4 mr-2" />
                Select CSV File
              </label>
            </div>
          )}
        </div>
      </div>
    </div>
    </div>
  )
}

export default CSVImport
