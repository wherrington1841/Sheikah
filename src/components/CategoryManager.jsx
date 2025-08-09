import { useState, useEffect } from 'react'
import { Plus, Edit2, Trash2, Tag } from 'lucide-react'
import { CategoryIcon, iconVariants } from '../utils/categoryIcons'

function CategoryManager({ categories, onAddCategory, onUpdateCategory, onDeleteCategory, loading }) {
  const [isAdding, setIsAdding] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [editingIndex, setEditingIndex] = useState(null)
  const [flashingId, setFlashingId] = useState(null)
  const [formData, setFormData] = useState({
    name: '',
    color: '#3b82f6',
    parentCategory: '',
    iconId: 0
  })

  const predefinedColors = [
    '#ef4444', '#f97316', '#eab308', '#84cc16', '#10b981',
    '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#f43f5e'
  ]

  // ESC key support for modal
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape' && editingId) {
        handleCancel()
      }
    }

    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [editingId])

  const handleSubmit = async (e) => {
    e.preventDefault()
    
    if (!formData.name.trim()) {
      return
    }

    if (editingId) {
      // Update existing category
      await onUpdateCategory({ id: editingId, ...formData })
      setEditingId(null)
      setEditingIndex(null)
    } else {
      // Add new category
      await onAddCategory(formData)
      setIsAdding(false)
    }

    // Reset form
    setFormData({
      name: '',
      color: '#3b82f6',
      parentCategory: ''
    })
  }

  const handleEdit = (category, index) => {
    setFormData({
      name: category.name,
      color: category.color,
      parentCategory: category.parentCategory || '',
      iconId: category.iconId !== undefined ? category.iconId : 0
    })
    setEditingId(category.id)
    setEditingIndex(index)
    setIsAdding(false)
  }

  const handleMouseDown = (category, index) => {
    setFlashingId(category.id)
  }

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this category? This action cannot be undone.')) {
      await onDeleteCategory(id)
    }
  }

  const handleCancel = () => {
    setIsAdding(false)
    setEditingId(null)
    setEditingIndex(null)
    setFlashingId(null)
    setFormData({
      name: '',
      color: '#3b82f6',
      parentCategory: '',
      iconId: 0
    })
  }

  // Show all categories in one list
  const allCategories = categories

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-3xl font-bold text-sheikah-text text-glow">Categories</h2>
      </div>

      {/* Add Form */}
      {isAdding && (
        <div className="bg-sheikah-card/80 backdrop-blur-sm rounded-lg shadow-sheikah border border-sheikah-border p-6">
          <h3 className="text-lg font-semibold text-sheikah-text text-glow mb-4">
            Add New Category
          </h3>
          
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Name */}
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-sheikah-text mb-2">
                  Category Name
                </label>
                <input
                  type="text"
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                  className="w-full px-3 py-2 bg-sheikah-card/50 border border-sheikah-border rounded-md focus:border-sheikah-accent focus:ring-1 focus:ring-sheikah-accent transition-all duration-300 text-sheikah-text placeholder-sheikah-text/50 glow-input"
                  placeholder="Enter category name"
                  required
                />
              </div>

              {/* Parent Category */}
              <div>
                <label htmlFor="parentCategory" className="block text-sm font-medium text-sheikah-text mb-2">
                  Parent Category
                </label>
                <input
                  type="text"
                  id="parentCategory"
                  value={formData.parentCategory}
                  onChange={(e) => setFormData(prev => ({ ...prev, parentCategory: e.target.value }))}
                  className="w-full px-3 py-2 bg-sheikah-card/50 border border-sheikah-border rounded-md focus:border-sheikah-accent focus:ring-1 focus:ring-sheikah-accent transition-all duration-300 text-sheikah-text placeholder-sheikah-text/50 glow-input"
                  placeholder="Enter parent category (optional)"
                />
              </div>
            </div>

            {/* Color */}
            <div>
              <label className="block text-sm font-medium text-sheikah-text mb-2">
                Color
              </label>
              <div className="flex items-center space-x-2">
                {predefinedColors.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, color }))}
                    className={`w-8 h-8 rounded-full border-2 transition-all duration-300 hover:scale-110 ${
                      formData.color === color ? 'border-sheikah-accent ring-2 ring-sheikah-accent/50 shadow-glow' : 'border-sheikah-border'
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
                <input
                  type="color"
                  value={formData.color}
                  onChange={(e) => setFormData(prev => ({ ...prev, color: e.target.value }))}
                  className="w-8 h-8 rounded border border-sheikah-border cursor-pointer bg-sheikah-card/50"
                />
              </div>
            </div>

            {/* Icon */}
            <div>
              <label className="block text-sm font-medium text-sheikah-text mb-2">
                Icon
              </label>
              <div className="grid grid-cols-6 gap-2">
                {iconVariants.map((variant, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, iconId: index }))}
                    className={`w-10 h-10 rounded-lg border-2 transition-all duration-300 hover:scale-110 flex items-center justify-center ${
                      formData.iconId === index ? 'border-sheikah-accent ring-2 ring-sheikah-accent/50 shadow-glow bg-sheikah-accent/10' : 'border-sheikah-border bg-sheikah-card/30'
                    }`}
                  >
                    <CategoryIcon 
                      categoryName="Preview" 
                      color={formData.color} 
                      iconId={index}
                      size="w-7 h-7"
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* Buttons */}
            <div className="flex items-center space-x-3">
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 bg-sheikah-accent text-sheikah-bg rounded-md hover:bg-sheikah-glow transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed glow-button shadow-sheikah font-medium"
              >
                Add Category
              </button>
              <button
                type="button"
                onClick={handleCancel}
                disabled={loading}
                className="px-4 py-2 bg-sheikah-card/50 border border-sheikah-border text-sheikah-text rounded-md hover:bg-sheikah-card hover:border-sheikah-accent/50 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Categories List */}
      {allCategories.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-sheikah-text/70 mb-4">No categories yet</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {allCategories.map((category, index) => (
            <div key={category.id} className="space-y-4">
              {/* Category Card */}
              <div
                onMouseDown={() => handleMouseDown(category, index)}
                onClick={() => handleEdit(category, index)}
                className={`flex items-center justify-between p-4 bg-sheikah-card/60 backdrop-blur-sm border border-sheikah-border rounded-lg hover:bg-sheikah-card/80 hover:shadow-sheikah transition-all duration-300 cursor-pointer hover:border-sheikah-accent/50 ${
                  flashingId === category.id || editingId === category.id ? 'animate-category-flash' : ''
                }`}
              >
                <div className="flex items-center">
                  <div className="mr-3">
                    <CategoryIcon 
                      categoryName={category.name} 
                      color={category.color} 
                      iconId={category.iconId}
                      size="w-9 h-9"
                    />
                  </div>
                  <div>
                    <span className="font-medium text-sheikah-text">{category.name}</span>
                    {category.parentCategory && (
                      <div className="text-xs text-sheikah-text/60">
                        Parent: {category.parentCategory}
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-sheikah-accent/60">
                  <Edit2 className="w-4 h-4" />
                </div>
              </div>


            </div>
          ))}
        </div>
      )}

      {/* Add Category Button at Bottom */}
      <div className="flex justify-center pt-4">
        <button
          onClick={() => setIsAdding(true)}
          disabled={loading}
          className="flex items-center px-6 py-3 bg-sheikah-card/50 border border-sheikah-accent/50 text-sheikah-accent rounded-lg hover:bg-sheikah-accent/10 hover:border-sheikah-accent transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium shadow-glow"
        >
          <Plus className="w-4 h-4 mr-2" />
          ADD A CATEGORY
        </button>
      </div>

      {/* Edit Category Modal */}
      {editingId && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in duration-300"
          onClick={handleCancel}
        >
          <div 
            className="bg-sheikah-card/95 backdrop-blur-md rounded-lg border border-sheikah-accent/50 p-6 w-full max-w-md relative animate-in slide-in-from-bottom-4 zoom-in-95 duration-300"
            onClick={(e) => e.stopPropagation()}
            style={{
              transform: 'translateZ(0)',
              willChange: 'box-shadow',
              animation: 'modalGlow 3s ease-in-out infinite',
              boxShadow: '0 0 20px rgba(6, 182, 212, 0.4)'
            }}
          >
            {/* Delete Button - Top Right Corner */}
            <button
              type="button"
              onClick={() => handleDelete(editingId)}
              disabled={loading}
              className="absolute top-4 right-4 w-8 h-8 bg-red-500/20 border border-red-500/50 text-red-400 rounded hover:bg-red-500/30 hover:border-red-400 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
            >
              <Trash2 className="w-4 h-4" />
            </button>

            <h3 className="text-lg font-semibold text-sheikah-text text-glow mb-4 pr-10">
              Edit Category
            </h3>
            
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Name */}
              <div>
                <label htmlFor="edit-name" className="block text-sm font-medium text-sheikah-text mb-2">
                  Category Name
                </label>
                <input
                  type="text"
                  id="edit-name"
                  value={formData.name}
                  onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                  className="w-full px-3 py-2 bg-sheikah-card/50 border border-sheikah-border rounded-md focus:border-sheikah-accent focus:ring-1 focus:ring-sheikah-accent transition-all duration-300 text-sheikah-text placeholder-sheikah-text/50 glow-input"
                  placeholder="Enter category name"
                  required
                />
              </div>

              {/* Parent Category */}
              <div>
                <label htmlFor="edit-parent" className="block text-sm font-medium text-sheikah-text mb-2">
                  Parent Category
                </label>
                <input
                  type="text"
                  id="edit-parent"
                  value={formData.parentCategory}
                  onChange={(e) => setFormData(prev => ({ ...prev, parentCategory: e.target.value }))}
                  className="w-full px-3 py-2 bg-sheikah-card/50 border border-sheikah-border rounded-md focus:border-sheikah-accent focus:ring-1 focus:ring-sheikah-accent transition-all duration-300 text-sheikah-text placeholder-sheikah-text/50 glow-input"
                  placeholder="Enter parent category (optional)"
                />
              </div>

              {/* Color */}
              <div>
                <label className="block text-sm font-medium text-sheikah-text mb-2">
                  Color
                </label>
                <div className="flex items-center space-x-2">
                  {predefinedColors.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, color }))}
                      className={`w-8 h-8 rounded-full border-2 transition-all duration-300 hover:scale-110 ${
                        formData.color === color ? 'border-sheikah-accent ring-2 ring-sheikah-accent/50 shadow-glow' : 'border-sheikah-border'
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                  <input
                    type="color"
                    value={formData.color}
                    onChange={(e) => setFormData(prev => ({ ...prev, color: e.target.value }))}
                    className="w-8 h-8 rounded border border-sheikah-border cursor-pointer bg-sheikah-card/50"
                  />
                </div>
              </div>

              {/* Icon */}
              <div>
                <label className="block text-sm font-medium text-sheikah-text mb-2">
                  Icon
                </label>
                <div className="grid grid-cols-6 gap-2">
                  {iconVariants.map((variant, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, iconId: index }))}
                      className={`w-10 h-10 rounded-lg border-2 transition-all duration-300 hover:scale-110 flex items-center justify-center ${
                        formData.iconId === index ? 'border-sheikah-accent ring-2 ring-sheikah-accent/50 shadow-glow bg-sheikah-accent/10' : 'border-sheikah-border bg-sheikah-card/30'
                      }`}
                    >
                      <CategoryIcon 
                        categoryName="Preview" 
                        color={formData.color} 
                        iconId={index}
                        size="w-7 h-7"
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="px-6 py-3 bg-sheikah-accent text-white rounded-md hover:bg-sheikah-glow transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed font-medium border border-sheikah-accent shadow-glow"
                >
                  Update Category
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={loading}
                  className="px-6 py-3 bg-sheikah-card/50 border border-sheikah-border text-sheikah-text rounded-md hover:bg-sheikah-card hover:border-sheikah-accent/50 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default CategoryManager
