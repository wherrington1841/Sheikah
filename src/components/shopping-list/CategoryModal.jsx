import React, { useState, useEffect } from 'react'
import { X } from 'lucide-react'
import { ShoppingCategoryIcon, AVAILABLE_ICONS } from '../../utils/shoppingCategoryIcons'
import ColorPicker from '../common/ColorPicker'

function CategoryModal({ category, isOpen, onClose, onSave, submitting }) {
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('Tag')
  const [color, setColor] = useState('#10B981')
  const [showIconPicker, setShowIconPicker] = useState(false)

  useEffect(() => {
    if (category) {
      setName(category.name || '')
      setIcon(category.icon || 'Tag')
      setColor(category.color || '#10B981')
      setShowIconPicker(false)
    }
  }, [category, isOpen])

  if (!isOpen || !category) return null

  const isEdit = !!category.id
  const isOther = category.name === 'Other'

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!name.trim()) return
    onSave(category.id, { name: name.trim(), icon, color })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-slate-900/40 dark:bg-slate-950/75 backdrop-blur-sm transition-opacity" 
        onClick={onClose}
      />

      {/* Modal Content */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-sm overflow-visible z-10 border border-slate-100 dark:border-slate-800 flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-150">
        <header className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/80 rounded-t-2xl">
          <div>
            <h2 className="font-bold text-slate-800 dark:text-slate-100 text-base">{isEdit ? 'Edit Category' : 'Add Category'}</h2>
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              {isEdit ? 'Customize display name, icon and color' : 'Choose display name, icon and color'}
            </p>
          </div>
          <button 
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="p-5 flex-1 overflow-visible space-y-4">
          {/* Name Field */}
          <div className="space-y-1">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-400">Category Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isOther}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all font-medium text-slate-700 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 disabled:opacity-60"
              placeholder="e.g. Produce, Bakery..."
              required
            />
            {isOther && (
              <p className="text-[10px] text-slate-400 dark:text-slate-500 italic">The default category "Other" cannot be renamed.</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            {/* Icon Field */}
            <div className="space-y-1 relative">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-400">Icon</label>
              <button
                type="button"
                onClick={() => {
                  setShowIconPicker(!showIconPicker)
                }}
                className="w-full bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 flex items-center justify-between text-slate-600 dark:text-slate-300 transition-colors cursor-pointer animate-in fade-in"
              >
                <div className="flex items-center space-x-2">
                  <ShoppingCategoryIcon name={icon} className="h-5 w-5" style={{ color }} />
                  <span className="text-xs font-medium">{icon}</span>
                </div>
              </button>

              {showIconPicker && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowIconPicker(false)} />
                  <div className="absolute left-0 w-[280px] mt-1 p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg z-50 grid grid-cols-6 gap-1.5 animate-in fade-in slide-in-from-top-1 duration-100">
                    {AVAILABLE_ICONS.map(iconName => (
                      <button
                        key={iconName}
                        type="button"
                        onClick={() => {
                          setIcon(iconName)
                          setShowIconPicker(false)
                        }}
                        className={`p-2 rounded-lg transition-colors flex items-center justify-center cursor-pointer ${
                          icon === iconName ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400' : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <ShoppingCategoryIcon name={iconName} className="h-5 w-5" />
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Color Field */}
            <ColorPicker
              label="Color"
              color={color}
              onChange={setColor}
            />
          </div>

          <footer className="border-t border-slate-100 dark:border-slate-800 pt-4 flex items-center justify-end space-x-2 bg-white dark:bg-slate-900 rounded-b-2xl">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !name.trim()}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer flex items-center space-x-1"
            >
              <span>{isEdit ? 'Save Changes' : 'Create Category'}</span>
            </button>
          </footer>
        </form>
      </div>
    </div>
  )
}

export default CategoryModal
