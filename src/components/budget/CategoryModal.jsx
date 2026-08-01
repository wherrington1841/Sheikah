import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Palette, Trash2, X } from 'lucide-react'
import { CategoryIcon, iconMap } from '../../utils/categoryIcons'
import { setModalOpenState } from '../../App'

function CategoryModal({
  isOpen,
  onClose,
  category,
  onUpdateCategory,
  onDeleteCategory,
  predefinedColors = [
    '#ef4444', '#f97316', '#eab308', '#84cc16', '#10b981',
    '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#f43f5e'
  ]
}) {
  const [formData, setFormData] = useState({
    name: '',
    color: '#3b82f6',
    iconId: 0,
    budget: 0,
    showIconPicker: false
  })
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (category) {
      setFormData({
        name: category.name || '',
        color: category.color || '#3b82f6',
        iconId: category.iconId !== undefined ? category.iconId : 0,
        budget: category.budget !== undefined && category.budget !== null ? category.budget : 0,
        showIconPicker: false
      })
    }
  }, [category])

  useEffect(() => {
    if (isOpen) {
      setModalOpenState(true)
      return () => setModalOpenState(false)
    }
  }, [isOpen])

  if (!isOpen || !category) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!formData.name.trim()) return

    setLoading(true)
    try {
      await onUpdateCategory({
        id: category.id,
        name: formData.name.trim(),
        color: formData.color,
        iconId: formData.iconId,
        budget: Number(formData.budget) || 0
      })
      onClose()
    } catch (err) {
      console.error('Failed to save category edit:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async () => {
    if (window.confirm('Are you sure you want to delete this category? This action cannot be undone.')) {
      setLoading(true)
      try {
        await onDeleteCategory(category.id)
        onClose()
      } catch (err) {
        console.error('Failed to delete category:', err)
      } finally {
        setLoading(false)
      }
    }
  }

  return createPortal(
    <div
      className="modal-backdrop z-50"
      onClick={onClose}
    >
      <div
        className="modal-content max-w-md bg-white rounded-xl border border-gray-200 shadow-2xl p-6 w-full relative animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-3">
            <CategoryIcon
              categoryName={formData.name}
              color={formData.color}
              iconId={formData.iconId}
              size="w-7 h-7"
            />
            <h3 className="text-lg font-bold text-gray-900">
              Edit Category
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Category Name */}
          <div>
            <label htmlFor="edit-cat-name" className="block text-xs font-semibold text-gray-700 mb-1">
              Category Name
            </label>
            <input
              type="text"
              id="edit-cat-name"
              value={formData.name}
              onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary font-medium text-gray-900"
              placeholder="Enter category name"
              required
            />
          </div>

          {/* Color Selection */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-2">
              Color
            </label>
            <div className="flex gap-2 items-center flex-wrap">
              {predefinedColors.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, color }))}
                  className={`w-7 h-7 rounded-full border-2 transition-all cursor-pointer ${
                    formData.color === color
                      ? 'border-gray-900 scale-110 shadow-xs'
                      : 'border-transparent hover:scale-105'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
              <button
                type="button"
                onClick={() => {
                  const input = document.createElement('input')
                  input.type = 'color'
                  input.value = formData.color
                  input.onchange = (e) => setFormData(prev => ({ ...prev, color: e.target.value }))
                  input.click()
                }}
                className={`w-7 h-7 rounded-full border border-gray-300 flex items-center justify-center cursor-pointer transition-all ${
                  !predefinedColors.includes(formData.color) ? 'scale-110 border-gray-900 shadow-xs' : 'hover:scale-105'
                }`}
                title="Choose custom color"
              >
                <Palette className="w-3.5 h-3.5 text-gray-600" />
              </button>
            </div>
          </div>

          {/* Icon Selection */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Icon
            </label>
            <div className="relative">
              <button
                type="button"
                onClick={() => setFormData(prev => ({ ...prev, showIconPicker: !prev.showIconPicker }))}
                className="flex items-center gap-3 w-full px-3 py-2 bg-white border border-gray-300 rounded-lg hover:border-gray-400 transition-colors text-sm font-medium text-gray-800 cursor-pointer"
              >
                <CategoryIcon
                  categoryName={formData.name}
                  color={formData.color}
                  iconId={formData.iconId}
                  size="w-5 h-5"
                />
                <span className="flex-1 text-left">Select Icon</span>
                <span className="text-xs text-gray-400">▼</span>
              </button>

              {formData.showIconPicker && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-xl z-20 max-h-48 overflow-y-auto p-2">
                  <div className="grid grid-cols-6 gap-1.5">
                    {iconMap.map((IconComponent, index) => (
                      <button
                        key={index}
                        type="button"
                        onClick={() => {
                          setFormData(prev => ({ ...prev, iconId: index, showIconPicker: false }))
                        }}
                        className={`p-2 rounded-lg border-2 transition-all flex items-center justify-center cursor-pointer ${
                          formData.iconId === index
                            ? 'border-primary bg-primary/10'
                            : 'border-gray-100 hover:border-gray-300'
                        }`}
                      >
                        <IconComponent
                          className="w-5 h-5"
                          style={{ color: formData.color }}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Monthly Budget */}
          <div>
            <label htmlFor="edit-budget" className="block text-xs font-semibold text-gray-700 mb-1">
              Monthly Budget ($)
            </label>
            <input
              type="number"
              id="edit-budget"
              min="0"
              step="0.01"
              value={formData.budget}
              onChange={(e) => setFormData(prev => ({ ...prev, budget: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary font-medium text-gray-900"
              placeholder="0.00"
            />
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between pt-3 border-t border-gray-100 mt-4">
            <button
              type="button"
              onClick={handleDelete}
              disabled={loading}
              className="flex items-center text-xs font-semibold text-red-600 hover:text-red-700 hover:bg-red-50 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4 mr-1.5" />
              Delete Category
            </button>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="btn btn-outline-secondary btn-sm px-3 py-1.5 font-medium rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary btn-sm px-4 py-1.5 font-medium rounded-lg cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  )
}

export default CategoryModal
