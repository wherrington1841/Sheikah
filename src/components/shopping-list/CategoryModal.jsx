import React, { useState, useEffect } from 'react'
import { X, Check } from 'lucide-react'
import { ShoppingCategoryIcon, AVAILABLE_ICONS } from '../../utils/shoppingCategoryIcons'

const PRESET_COLORS = [
  '#10B981', // Emerald
  '#3B82F6', // Blue
  '#8B5CF6', // Purple
  '#EF4444', // Red
  '#F59E0B', // Amber
  '#EC4899', // Pink
  '#14B8A6', // Teal
  '#F97316', // Orange
  '#6366F1', // Indigo
  '#6B7280', // Gray
]

function CategoryModal({ category, isOpen, onClose, onSave, submitting }) {
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('Tag')
  const [color, setColor] = useState('#10B981')
  const [showIconPicker, setShowIconPicker] = useState(false)
  const [showColorPicker, setShowColorPicker] = useState(false)

  useEffect(() => {
    if (category) {
      setName(category.name || '')
      setIcon(category.icon || 'Tag')
      setColor(category.color || '#10B981')
      setShowIconPicker(false)
      setShowColorPicker(false)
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
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity" 
        onClick={onClose}
      />

      {/* Modal Content */}
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-visible z-10 border border-slate-100 flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-150">
        <header className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50 rounded-t-2xl">
          <div>
            <h2 className="font-bold text-slate-800 text-base">{isEdit ? 'Edit Category' : 'Add Category'}</h2>
            <p className="text-[11px] text-slate-400">
              {isEdit ? 'Customize display name, icon and color' : 'Choose display name, icon and color'}
            </p>
          </div>
          <button 
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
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
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all font-medium text-slate-700 disabled:opacity-60"
              placeholder="e.g. Produce, Bakery..."
              required
            />
            {isOther && (
              <p className="text-[10px] text-slate-400 italic">The default category "Other" cannot be renamed.</p>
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
                  setShowColorPicker(false)
                }}
                className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl px-4 py-2.5 flex items-center justify-between text-slate-600 transition-colors cursor-pointer animate-in fade-in"
              >
                <div className="flex items-center space-x-2">
                  <ShoppingCategoryIcon name={icon} className="h-5 w-5" style={{ color }} />
                  <span className="text-xs font-medium">{icon}</span>
                </div>
              </button>

              {showIconPicker && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowIconPicker(false)} />
                  <div className="absolute left-0 w-[280px] mt-1 p-3 bg-white border border-slate-200 rounded-xl shadow-lg z-50 grid grid-cols-6 gap-1.5 animate-in fade-in slide-in-from-top-1 duration-100">
                    {AVAILABLE_ICONS.map(iconName => (
                      <button
                        key={iconName}
                        type="button"
                        onClick={() => {
                          setIcon(iconName)
                          setShowIconPicker(false)
                        }}
                        className={`p-2 rounded-lg transition-colors flex items-center justify-center cursor-pointer ${
                          icon === iconName ? 'bg-emerald-100 text-emerald-700' : 'hover:bg-slate-100 text-slate-500'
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
            <div className="space-y-1 relative">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-400">Color</label>
              <button
                type="button"
                onClick={() => {
                  setShowColorPicker(!showColorPicker)
                  setShowIconPicker(false)
                }}
                className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl px-4 py-2.5 flex items-center justify-between text-slate-600 transition-colors cursor-pointer"
              >
                <div className="flex items-center space-x-2">
                  <span className="w-5 h-5 rounded-full border border-slate-200 block shadow-inner" style={{ backgroundColor: color }} />
                  <span className="text-xs font-mono uppercase">{color}</span>
                </div>
              </button>

              {showColorPicker && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowColorPicker(false)} />
                  <div className="absolute right-0 w-64 mt-1 p-3 bg-white border border-slate-200 rounded-xl shadow-lg z-50 flex flex-col space-y-3 animate-in fade-in slide-in-from-top-1 duration-100">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Select Color</p>
                    <div className="grid grid-cols-5 gap-2">
                      {PRESET_COLORS.map(c => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => {
                            setColor(c)
                            setShowColorPicker(false)
                          }}
                          className="w-8 h-8 rounded-full border border-slate-200 cursor-pointer flex items-center justify-center transition-transform hover:scale-110 active:scale-95"
                          style={{ backgroundColor: c }}
                        >
                          {color === c && <Check className="h-4 w-4 text-white drop-shadow" />}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center space-x-2 border-t border-slate-100 pt-2">
                      <span className="text-xs text-slate-500 font-medium">Custom:</span>
                      <div className="w-8 h-8 rounded-md overflow-hidden border border-slate-200 flex-shrink-0">
                        <input
                          type="color"
                          value={color}
                          onChange={(e) => setColor(e.target.value)}
                          className="w-12 h-12 -m-2 cursor-pointer border-0 p-0 bg-transparent block"
                          style={{
                            WebkitAppearance: 'none',
                            appearance: 'none',
                            padding: 0,
                            border: 'none',
                          }}
                        />
                      </div>
                      <input
                        type="text"
                        value={color}
                        onChange={(e) => setColor(e.target.value)}
                        className="w-24 text-xs border border-slate-200 rounded px-1.5 py-1 text-slate-600 focus:outline-none uppercase font-mono"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          <footer className="border-t border-slate-100 pt-4 flex items-center justify-end space-x-2 bg-white rounded-b-2xl">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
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
