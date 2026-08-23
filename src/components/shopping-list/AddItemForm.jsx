import React, { useRef } from 'react'
import { Plus, RefreshCw } from 'lucide-react'

/**
 * Shared "Add item" form used on both ShoppingListApp and PastItemsApp.
 *
 * Props:
 *   value      – controlled input value
 *   onChange   – (e) => void
 *   onSubmit   – (e) => void
 *   loading    – disables input while fetching
 *   submitting – shows spinner on the button while saving
 *   inputRef   – optional external ref forwarded to the <input>
 */
function AddItemForm({ value, onChange, onSubmit, loading, submitting, inputRef: externalRef }) {
  const internalRef = useRef(null)
  const ref = externalRef || internalRef

  return (
    <form onSubmit={onSubmit} className="flex items-center space-x-2">
      <input
        ref={ref}
        type="text"
        value={value}
        onChange={onChange}
        placeholder="Add item (e.g. '10 lbs beef' or '2 dozen eggs')"
        disabled={loading}
        className="flex-1 bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all shadow-sm placeholder:text-slate-400 text-slate-800"
      />
      <button
        type="submit"
        disabled={loading || !value.trim()}
        className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white p-3 rounded-xl transition-all shadow-sm flex items-center justify-center"
      >
        {submitting ? (
          <RefreshCw className="h-5 w-5 animate-spin" />
        ) : (
          <Plus className="h-5 w-5" />
        )}
      </button>
    </form>
  )
}

export default AddItemForm


