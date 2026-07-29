import React, { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Palette } from 'lucide-react'
import { iconMap } from '../../utils/categoryIcons'
import { setModalOpenState } from '../../App'

function EditCategoryModal({
  isOpen,
  onClose,
  formData,
  onFormDataChange,
  predefinedColors,
  hasChanges,
  onSaveChanges
}) {
  if (!isOpen) return null

  // Track modal open state for global scroll control
  useEffect(() => {
    if (isOpen) {
      setModalOpenState(true)
      return () => setModalOpenState(false)
    }
  }, [isOpen])

  // Close icon picker when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (formData.showIconPicker) {
        const iconPicker = event.target.closest('.icon-picker-container')
        if (!iconPicker) {
          onFormDataChange(prev => ({ ...prev, showIconPicker: false }))
        }
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [formData.showIconPicker, onFormDataChange])

  // Save changes when modal is closed
  const handleModalClose = () => {
    if (hasChanges && onSaveChanges) {
      // Fire off save in background - don't wait for it
      onSaveChanges()
    }
    if (onClose) {
      onClose()
    }
  }

  return createPortal(
    <div
      className="modal-backdrop"
      onClick={handleModalClose}
    >
      <div
        className="modal-content max-w-md bg-white rounded-lg border border-gray-200 shadow-xl p-6 w-full relative"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Edit Category
        </h3>

        <div className="space-y-4">
          {/* Name */}
          <div>
            <label htmlFor="edit-name" className="block text-sm font-medium text-gray-700 mb-2">
              Category Name
            </label>
            <input
              type="text"
              id="categoryName"
              value={formData.name}
              onChange={(e) => onFormDataChange(prev => ({ ...prev, name: e.target.value }))}
              className="w-full px-3 py-2 bg-white border border-gray-300 rounded-md focus:border-primary focus:ring-1 focus:ring-primary/20 text-gray-900 placeholder-gray-400"
              placeholder="Enter category name"
              required
            />
          </div>

          {/* Color */}
          <div>
            <label htmlFor="edit-color" className="block text-sm font-medium text-gray-700 mb-2">
              Color
            </label>
            <div className="flex gap-2 items-center">
              {predefinedColors.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => onFormDataChange(prev => ({ ...prev, color }))}
                  className={`w-8 h-8 rounded-full border-2 transition-all duration-200 ${formData.color === color
                    ? 'border-gray-900 scale-110 shadow-sm'
                    : 'border-transparent hover:scale-105'
                    }`}
                  style={{ backgroundColor: color }}
                />
              ))}
              {/* Custom Color Picker */}
              <button
                type="button"
                onClick={() => {
                  const input = document.createElement('input')
                  input.type = 'color'
                  input.value = formData.color
                  input.onchange = (e) => onFormDataChange(prev => ({ ...prev, color: e.target.value }))
                  input.click()
                }}
                className={`w-8 h-8 rounded-full transition-all duration-200 flex items-center justify-center border border-gray-300 ${!predefinedColors.includes(formData.color)
                  ? 'scale-110 shadow-sm border-gray-900'
                  : 'hover:scale-105'
                  }`}
                title="Choose custom color"
              >
                <Palette className="w-4 h-4 text-gray-600" />
              </button>
            </div>
          </div>

          {/* Icon Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Icon
            </label>
            <div className="relative icon-picker-container">
              <button
                type="button"
                onClick={() => onFormDataChange(prev => ({ ...prev, showIconPicker: !prev.showIconPicker }))}
                className="flex items-center gap-3 w-full px-3 py-2 bg-white border border-gray-300 rounded-md hover:border-gray-400 transition-colors text-gray-800"
              >
                <div className="flex-shrink-0">
                  {iconMap[formData.iconId] && React.createElement(iconMap[formData.iconId], {
                    className: "w-5 h-5",
                    style: { color: formData.color }
                  })}
                </div>
                <span className="flex-1 text-left">Select Icon</span>
                <div className={`w-4 h-4 transition-transform duration-300 text-gray-500 ${formData.showIconPicker ? 'rotate-180' : ''}`}>
                  ▼
                </div>
              </button>

              {/* Icon Picker Dropdown */}
              {formData.showIconPicker && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg z-10 max-h-48 overflow-y-auto">
                  <div className="grid grid-cols-8 gap-1.5 p-3">
                    {iconMap.map((IconComponent, index) => (
                      <button
                        key={index}
                        type="button"
                        onClick={() => {
                          onFormDataChange(prev => ({ ...prev, iconId: index, showIconPicker: false }))
                        }}
                        className={`p-1.5 rounded-lg border-2 transition-all duration-200 flex items-center justify-center ${formData.iconId === index
                          ? 'border-primary bg-primary/10'
                          : 'border-gray-200 hover:border-gray-300'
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

          {/* Budget */}
          <div>
            <label htmlFor="edit-budget" className="block text-sm font-medium text-gray-700 mb-2">
              Monthly Budget
            </label>
            <input
              type="number"
              id="edit-budget"
              min="0"
              step="0.01"
              value={formData.budget}
              onChange={(e) => onFormDataChange(prev => ({ ...prev, budget: e.target.value }))}
              className="w-full px-3 py-2 bg-white border border-gray-300 rounded-md focus:border-primary focus:ring-1 focus:ring-primary/20 text-gray-900 placeholder-gray-400"
              placeholder="0.00"
            />
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}

export default EditCategoryModal
