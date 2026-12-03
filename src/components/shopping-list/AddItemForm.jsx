import React, { useState, useRef, useEffect, useMemo } from 'react'
import { Plus, RefreshCw, Check } from 'lucide-react'
import { ShoppingCategoryIcon } from '../../utils/shoppingCategoryIcons'

/**
 * Shared "Add item" form with autocomplete from historical items.
 *
 * Props:
 *   value           – controlled input value
 *   onChange        – (e) => void
 *   onSubmit        – (e, selectedItemName?) => void
 *   loading         – disables input while fetching
 *   submitting      – shows spinner on the button while saving
 *   inputRef        – optional external ref forwarded to the <input>
 *   historicalItems – array of historical/past shopping items [{ name, category, active, ... }, ...] or strings
 *   categories      – array of category objects ({ id, name, icon, color })
 */
function AddItemForm({
  value,
  onChange,
  onSubmit,
  loading,
  submitting,
  inputRef: externalRef,
  historicalItems = [],
  categories = []
}) {
  const internalRef = useRef(null)
  const inputRef = externalRef || internalRef
  const containerRef = useRef(null)

  const [isOpen, setIsOpen] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(-1)

  // Extract deduplicated unique historical items matching query
  const suggestions = useMemo(() => {
    const query = (value || '').trim().toLowerCase()
    if (!query) return []

    const matchesMap = new Map()

    for (const item of historicalItems) {
      const name = typeof item === 'string' ? item : item?.name
      if (!name) continue

      const lowerName = name.toLowerCase()
      const category = typeof item === 'object' ? item.category : null
      const active = typeof item === 'object' ? item.active : false

      if (lowerName.includes(query)) {
        const existing = matchesMap.get(lowerName)
        if (!existing) {
          matchesMap.set(lowerName, {
            name,
            category: category && category !== 'Other' ? category : null,
            active: Boolean(active),
            startsWith: lowerName.startsWith(query)
          })
        } else if (active) {
          existing.active = true
          if (category && category !== 'Other') existing.category = category
        }
      }
    }

    const matches = Array.from(matchesMap.values())

    // Sort: startsWith matches first, then alphabetically
    matches.sort((a, b) => {
      if (a.startsWith && !b.startsWith) return -1
      if (!a.startsWith && b.startsWith) return 1
      return a.name.localeCompare(b.name)
    })

    return matches.slice(0, 7)
  }, [value, historicalItems])

  // Reset highlighted index when suggestions change
  useEffect(() => {
    setHighlightedIndex(-1)
  }, [suggestions])

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleSelectSuggestion = (suggestionName) => {
    setIsOpen(false)
    setHighlightedIndex(-1)

    const syntheticEvent = {
      preventDefault: () => {}
    }

    onChange({ target: { value: suggestionName } })

    if (onSubmit) {
      onSubmit(syntheticEvent, suggestionName)
    }
  }

  const handleKeyDown = (e) => {
    if (!isOpen || suggestions.length === 0) {
      if (e.key === 'ArrowDown' && suggestions.length > 0) {
        setIsOpen(true)
        setHighlightedIndex(0)
        e.preventDefault()
      }
      return
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightedIndex((prev) => (prev + 1) % suggestions.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightedIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length)
    } else if (e.key === 'Enter') {
      if (highlightedIndex >= 0 && highlightedIndex < suggestions.length) {
        e.preventDefault()
        handleSelectSuggestion(suggestions[highlightedIndex].name)
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false)
      setHighlightedIndex(-1)
    }
  }

  return (
    <div ref={containerRef} className="relative flex-1">
      <form onSubmit={(e) => { setIsOpen(false); onSubmit(e); }} className="flex items-center space-x-2">
        <div className="relative flex-1">
          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => {
              onChange(e)
              setIsOpen(true)
            }}
            onFocus={() => {
              if (suggestions.length > 0) setIsOpen(true)
            }}
            onKeyDown={handleKeyDown}
            placeholder="Add item (e.g. '10 lbs beef' or '2 dozen eggs')"
            disabled={loading}
            autoComplete="off"
            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all shadow-sm placeholder:text-slate-400 dark:placeholder:text-slate-500 text-slate-800 dark:text-slate-100"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !value.trim()}
          className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white p-3 rounded-xl transition-all shadow-sm flex items-center justify-center flex-shrink-0"
        >
          {submitting ? (
            <RefreshCw className="h-5 w-5 animate-spin" />
          ) : (
            <Plus className="h-5 w-5" />
          )}
        </button>
      </form>

      {/* Autocomplete Dropdown */}
      {isOpen && suggestions.length > 0 && (
        <div className="absolute top-full left-0 right-14 mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
          {suggestions.map((item, idx) => {
            const isHighlighted = idx === highlightedIndex
            const catObj = categories.find((c) => c.name === item.category)

            return (
              <button
                key={item.name}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSelectSuggestion(item.name)}
                className={`w-full px-4 py-2.5 text-left text-sm flex items-center justify-between transition-colors ${
                  isHighlighted ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-300 font-medium' : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <div className="flex items-center space-x-2 min-w-0">
                  {item.active && (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                  )}
                  <span className="truncate">{item.name}</span>
                </div>

                {item.category && (
                  <div
                    className="p-1 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 flex items-center justify-center flex-shrink-0"
                    title={item.category}
                  >
                    <ShoppingCategoryIcon
                      name={catObj?.icon || 'Tag'}
                      className="h-3.5 w-3.5"
                      style={{ color: catObj?.color || '#10B981' }}
                    />
                  </div>
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default AddItemForm



