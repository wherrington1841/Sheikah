import React, { useState, useEffect, useRef } from 'react'
import { Hash, Check, X } from 'lucide-react'

/**
 * AmountBadge displays an item's amount (e.g., "1 Dozen", "2 lbs") as a clickable badge.
 * Clicking the badge opens an inline edit input to update or clear the amount.
 */
function AmountBadge({ item, onUpdateAmount }) {
  const [editing, setEditing] = useState(false)
  const [amountValue, setAmountValue] = useState(item.amount || '')
  const inputRef = useRef(null)

  useEffect(() => {
    setAmountValue(item.amount || '')
  }, [item.amount])

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [editing])

  const handleSave = () => {
    setEditing(false)
    const trimmed = amountValue.trim()
    if (trimmed !== (item.amount || '')) {
      onUpdateAmount(item.id, trimmed || null)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleSave()
    } else if (e.key === 'Escape') {
      setAmountValue(item.amount || '')
      setEditing(false)
    }
  }

  if (editing) {
    return (
      <div
        className="flex justify-end shrink-0 whitespace-nowrap"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
      >
        <div className="inline-flex items-center space-x-1 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/40 rounded-lg px-2 py-0.5 shadow-xs whitespace-nowrap">
          <input
            ref={inputRef}
            type="text"
            value={amountValue}
            onChange={(e) => setAmountValue(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={handleSave}
            placeholder="e.g. 10 lbs"
            className="w-24 sm:w-28 text-xs font-medium bg-transparent text-emerald-900 dark:text-emerald-200 focus:outline-none placeholder:text-emerald-400 dark:placeholder:text-emerald-500/60 text-right"
          />
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault()
              handleSave()
            }}
            className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-200 p-0.5 rounded"
          >
            <Check className="h-3 w-3" />
          </button>
        </div>
      </div>
    )
  }

  if (!item.amount) {
    return (
      <div
        className="flex justify-end items-center cursor-pointer min-w-[56px] h-7 py-1 shrink-0 whitespace-nowrap"
        onClick={(e) => {
          e.stopPropagation()
          setEditing(true)
        }}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        title="Click to set quantity"
      >
        <span className="inline-flex items-center space-x-1 text-[11px] text-slate-400 dark:text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 bg-slate-50 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 hover:border-emerald-200 dark:hover:border-emerald-500/30 transition-opacity duration-150 whitespace-nowrap opacity-0 group-hover:opacity-100">
          <Hash className="h-3 w-3" />
          <span>Set qty</span>
        </span>
      </div>
    )
  }

  return (
    <div
      className="flex justify-end items-center cursor-pointer min-w-[56px] h-7 py-1 shrink-0 whitespace-nowrap"
      onClick={(e) => {
        e.stopPropagation()
        setEditing(true)
      }}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      title="Click to edit quantity"
    >
      <span className="inline-flex items-center space-x-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-500/30 transition-all shadow-2xs whitespace-nowrap">
        <span>{item.amount}</span>
      </span>
    </div>
  )
}

export default AmountBadge

