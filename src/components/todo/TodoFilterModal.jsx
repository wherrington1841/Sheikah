import { useUser } from '../../context/UserContext'

function TodoFilterModal({
  isOpen,
  onClose,
  assigneeFilter,
  setAssigneeFilter,
  viewFilter,
  setViewFilter,
  dependencyFilter,
  setDependencyFilter,
  filterDate,
  onDateChange,
  selectedTagsFilter = [],
  setSelectedTagsFilter,
  allExistingTags = []
}) {
  const { users } = useUser()
  if (!isOpen) return null

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-slate-900/40 dark:bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-sm shadow-xl animate-in fade-in zoom-in-95 duration-200 border border-slate-200 dark:border-slate-800 overflow-visible"
      >
        {/* Modal Header */}
        <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <ListFilter className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Filter Tasks</span>
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-4 space-y-4">
          {/* Assignee Filter */}
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">Assignee</label>
            <div className="flex bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1 rounded-lg gap-1">
              {[{ id: 'all', label: 'All' }, ...users.map(u => ({ id: u.id, label: u.name }))].map((filter) => (
                <button
                  key={filter.id}
                  onClick={() => setAssigneeFilter(filter.id)}
                  className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-all ${assigneeFilter === filter.id
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 border border-slate-200/50 dark:border-slate-700 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100/50 dark:hover:bg-slate-700/50 border border-transparent'
                    }`}
                >
                  {filter.label}
                </button>
              ))}
            </div>
          </div>

          {/* View Filter */}
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">View</label>
            <div className="flex bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1 rounded-lg gap-1">
              {['current', 'future', 'past'].map((filter) => (
                <button
                  key={filter}
                  onClick={() => setViewFilter(filter)}
                  className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-all capitalize ${viewFilter === filter
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 border border-slate-200/50 dark:border-slate-700 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100/50 dark:hover:bg-slate-700/50 border border-transparent'
                    }`}
                >
                  {filter}
                </button>
              ))}
            </div>
          </div>

          {/* Dependencies Filter */}
          {viewFilter === 'current' && (
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">Dependencies</label>
              <div className="flex bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1 rounded-lg gap-1">
                {[
                  { value: 'all', label: 'Off' },
                  { value: 'grouped', label: 'Grouped' }
                ].map((filter) => (
                  <button
                    key={filter.value}
                    onClick={() => setDependencyFilter(filter.value)}
                    className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-all ${dependencyFilter === filter.value
                        ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 border border-slate-200/50 dark:border-slate-700 shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100/50 dark:hover:bg-slate-700/50 border border-transparent'
                      }`}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Tags Filter */}
          <div className="space-y-2 pt-1">
            <label className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">Filter by Tag</label>
            <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg">
              {allExistingTags.length === 0 ? (
                <span className="text-xs text-slate-400 dark:text-slate-500 italic py-1 px-1">No tags found</span>
              ) : (
                allExistingTags.map(tag => {
                  const isSelected = selectedTagsFilter.includes(tag)
                  return (
                    <button
                      key={tag}
                      onClick={() => {
                        if (isSelected) {
                          setSelectedTagsFilter(selectedTagsFilter.filter(t => t !== tag))
                        } else {
                          setSelectedTagsFilter([...selectedTagsFilter, tag])
                        }
                      }}
                      className={`px-2 py-0.75 rounded-full text-[10px] font-semibold border transition-all ${
                        isSelected
                          ? 'bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-blue-400 border-blue-300 dark:border-blue-500/40 shadow-sm'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {tag}
                    </button>
                  )
                })
              )}
            </div>
            {selectedTagsFilter.length > 0 && (
              <button
                onClick={() => setSelectedTagsFilter([])}
                className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline font-semibold block"
              >
                Clear tags filter
              </button>
            )}
          </div>

          {/* Date Filter */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">Date Filter</label>
              {filterDate && (
                <button
                  onClick={() => onDateChange('')}
                  className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                >
                  Clear date filter
                </button>
              )}
            </div>
            <DatePicker
              value={filterDate || ''}
              onChange={onDateChange}
              popoverPlacement="top"
              inputCls="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-4 py-3 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-100 dark:border-slate-800 flex justify-end rounded-b-2xl">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold text-xs transition-colors shadow-sm"
          >
            Apply Filters
          </button>
        </div>
      </div>
    </div>
  )
}

export default TodoFilterModal
