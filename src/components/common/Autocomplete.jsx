import React, { useState, useEffect, useRef } from 'react'

function Autocomplete({
  options = [], // [{ value: '...', label: '...' }]
  value = '',
  onChange,
  placeholder = 'Search...',
  inputCls = '',
  dropdownCls = '',
  optionCls = '',
  ...props
}) {
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef(null)

  // Find label for currently selected value
  const selectedOption = options.find(opt => opt.value === value)

  useEffect(() => {
    // If value changes or is cleared, update the query string to reflect the label
    if (selectedOption) {
      setQuery(selectedOption.label)
    } else {
      setQuery('')
    }
  }, [value, selectedOption])

  useEffect(() => {
    // Close dropdown when clicking outside
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false)
        // Reset query text to selected option label if not selecting
        setQuery(selectedOption ? selectedOption.label : '')
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [selectedOption])

  const filteredOptions = options.filter(opt =>
    opt.label.toLowerCase().includes(query.toLowerCase())
  )

  const handleSelect = (option) => {
    onChange(option.value)
    setQuery(option.label)
    setIsOpen(false)
  }

  const handleInputChange = (e) => {
    setQuery(e.target.value)
    setIsOpen(true)
  }

  return (
    <div ref={containerRef} className="relative w-full">
      <input
        type="text"
        value={query}
        onChange={handleInputChange}
        onFocus={() => setIsOpen(true)}
        placeholder={placeholder}
        className={inputCls || "w-full p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"}
        {...props}
      />
      {isOpen && (
        <div 
          className={dropdownCls || "absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg z-50"}
          style={{ zIndex: 1050 }}
        >
          {filteredOptions.length > 0 ? (
            filteredOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleSelect(opt)}
                className={optionCls || "w-full text-left px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium transition-colors border-b border-slate-100 dark:border-slate-800 last:border-0"}
              >
                {opt.label}
              </button>
            ))
          ) : (
            <div className="px-3 py-2 text-xs text-slate-400 dark:text-slate-500 italic">No matches found</div>
          )}
        </div>
      )}
    </div>
  )
}

export default Autocomplete
