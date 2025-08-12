import React, { useState, useEffect } from 'react'
import { Palette } from 'lucide-react'
import { CategoryIcon, iconMap } from '../utils/categoryIcons'
import { setModalOpenState } from '../App'
// Remove the old import since we're not using it anymore
// import { CategoryIcon, iconVariants } from '../utils/categoryIcons'

function EditCategoryModal({ 
  isOpen, 
  onClose, 
  formData, 
  onFormDataChange, 
  onSubmit, 
  onDelete, 
  loading, 
  predefinedColors,
  originalData,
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

  return (
    <div 
      className="modal-backdrop"
      onClick={handleModalClose}
    >
      <div 
        className="modal-content max-w-md bg-sheikah-card/95 backdrop-blur-md rounded-lg border border-sheikah-accent/50 p-6 w-full relative animate-in slide-in-from-bottom-4 zoom-in-95 duration-300"
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: 'translateZ(0)',
          willChange: 'box-shadow',
          animation: 'modalGlow 3s ease-in-out infinite',
          boxShadow: '0 0 20px rgba(6, 182, 212, 0.4)'
        }}
      >


        <h3 className="text-lg font-semibold text-sheikah-text text-glow mb-4">
          Edit Category
        </h3>
        
        <div className="space-y-4">
          {/* Name */}
          <div>
            <label htmlFor="edit-name" className="block text-sm font-medium text-sheikah-text mb-2">
              Category Name
            </label>
            <input
              type="text"
              id="edit-name"
              value={formData.name}
              onChange={(e) => onFormDataChange(prev => ({ ...prev, name: e.target.value }))}
              className="w-full px-3 py-2 bg-sheikah-card/50 border border-sheikah-border rounded-md focus:border-sheikah-accent focus:ring-1 focus:ring-sheikah-accent transition-all duration-300 text-sheikah-text placeholder-sheikah-text/50 glow-input"
              placeholder="Enter category name"
              required
            />
          </div>

          {/* Color */}
          <div>
            <label htmlFor="edit-color" className="block text-sm font-medium text-sheikah-text mb-2">
              Color
            </label>
            <div className="flex gap-2 items-center">
              {predefinedColors.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => onFormDataChange(prev => ({ ...prev, color }))}
                  className={`w-8 h-8 rounded-full border-2 transition-all duration-300 ${
                    formData.color === color 
                      ? 'border-sheikah-accent scale-110 shadow-lg' 
                      : 'border-sheikah-border hover:border-sheikah-accent/50 hover:scale-105'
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
                className={`w-8 h-8 rounded-full transition-all duration-300 flex items-center justify-center ${
                  !predefinedColors.includes(formData.color)
                    ? 'scale-110 shadow-lg' 
                    : 'hover:scale-105'
                }`}
                title="Choose custom color"
              >
                <Palette className="w-4 h-4 text-sheikah-text" />
              </button>
            </div>
          </div>

          {/* Icon Selection */}
          <div>
            <label className="block text-sm font-medium text-sheikah-text mb-2">
              Icon
            </label>
            <div className="relative icon-picker-container">
              <button
                type="button"
                onClick={() => onFormDataChange(prev => ({ ...prev, showIconPicker: !prev.showIconPicker }))}
                className="flex items-center gap-3 w-full px-3 py-2 bg-sheikah-card/50 border border-sheikah-border rounded-md hover:border-sheikah-accent/50 transition-all duration-300 text-sheikah-text"
              >
                <div className="flex-shrink-0">
                  {iconMap[formData.iconId] && React.createElement(iconMap[formData.iconId], {
                    className: "w-5 h-5",
                    style: { color: formData.color }
                  })}
                </div>
                <span className="flex-1 text-left">Select Icon</span>
                <div className={`w-4 h-4 transition-transform duration-300 ${formData.showIconPicker ? 'rotate-180' : ''}`}>
                  ▼
                </div>
              </button>
              
              {/* Icon Picker Dropdown */}
              {formData.showIconPicker && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-sheikah-card/95 backdrop-blur-md border border-sheikah-border rounded-lg shadow-lg z-10 max-h-48 overflow-y-auto">
                  <div className="grid grid-cols-8 gap-1.5 p-3">
                    {iconMap.map((IconComponent, index) => (
                      <button
                        key={index}
                        type="button"
                        onClick={() => {
                          onFormDataChange(prev => ({ ...prev, iconId: index, showIconPicker: false }))
                        }}
                        className={`p-1.5 rounded-lg border-2 transition-all duration-300 flex items-center justify-center ${
                          formData.iconId === index 
                            ? 'border-sheikah-accent bg-sheikah-accent/10' 
                            : 'border-sheikah-border hover:border-sheikah-accent/50'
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
            <label htmlFor="edit-budget" className="block text-sm font-medium text-sheikah-text mb-2">
              Monthly Budget
            </label>
            <input
              type="number"
              id="edit-budget"
              min="0"
              step="0.01"
              value={formData.budget}
              onChange={(e) => onFormDataChange(prev => ({ ...prev, budget: e.target.value }))}
              className="w-full px-3 py-2 bg-sheikah-card/50 border border-sheikah-border rounded-md focus:border-sheikah-accent focus:ring-1 focus:ring-sheikah-accent transition-all duration-300 text-sheikah-text placeholder-sheikah-text/50 glow-input"
              placeholder="0.00"
            />
          </div>


        </div>
      </div>
    </div>
  )
}

export default EditCategoryModal
