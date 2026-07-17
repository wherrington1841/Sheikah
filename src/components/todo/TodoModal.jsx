import React, { useState, useEffect } from 'react'
import { X, Trash2, BookDown, BookUp, Lock, Repeat, CheckCircle } from 'lucide-react'
import { getAssigneeColor, formatCompletedAt } from '../../utils/todoHelpers'
import { setModalOpenState } from '../../App'
import { DatePicker, TimePicker } from '../common/DateTimePickers'
import Dropdown from '../common/Dropdown'
import Autocomplete from '../common/Autocomplete'

const repeatTypeOptions = [
  { value: 'one-time', label: 'One-time only' },
  { value: 'days', label: 'Days' },
  { value: 'weeks', label: 'Weeks' },
  { value: 'months', label: 'Months' },
  { value: 'years', label: 'Years' }
]

function TodoModal({ isOpen, onClose, todo, onSubmit, onDelete, defaultAssignee = '', defaultDueDate = '', defaultDependsOnId = null, todos = [], onAddFollowUp }) {
  const [title, setTitle] = useState('')
  const [assignedTo, setAssignedTo] = useState('')
  const [repeatType, setRepeatType] = useState('one-time')
  const [repeatValue, setRepeatValue] = useState(1)
  const [dueDate, setDueDate] = useState('')
  const [dueTime, setDueTime] = useState('')
  const [dependsOnId, setDependsOnId] = useState('')
  const [completedDate, setCompletedDate] = useState('')
  const [completedTime, setCompletedTime] = useState('')
  const [showDependencySelector, setShowDependencySelector] = useState(false)
  const [isRecurring, setIsRecurring] = useState(false)
  const [isCompleted, setIsCompleted] = useState(false)

  useEffect(() => {
    setModalOpenState(isOpen)
    return () => setModalOpenState(false)
  }, [isOpen])

  useEffect(() => {
    if (todo) {
      setTitle(todo.title || '')
      setAssignedTo(todo.assigned_to || '')
      setRepeatType(todo.repeat_type || 'one-time')
      setRepeatValue(todo.repeat_value || 1)
      setDueDate(todo.due_date || '')
      setDueTime(todo.due_time || '')
      setDependsOnId(todo.depends_on_id || '')
      setIsRecurring(todo.repeat_type && todo.repeat_type !== 'one-time')
      setIsCompleted(!!todo.completed_at)

      if (todo.completed_at) {
        const date = new Date(todo.completed_at)
        const year = date.getFullYear()
        const month = String(date.getMonth() + 1).padStart(2, '0')
        const day = String(date.getDate()).padStart(2, '0')
        setCompletedDate(`${year}-${month}-${day}`)
        const hours = String(date.getHours()).padStart(2, '0')
        const minutes = String(date.getMinutes()).padStart(2, '0')
        setCompletedTime(`${hours}:${minutes}`)
      } else {
        setCompletedDate('')
        setCompletedTime('')
      }
    } else {
      setTitle('')
      setAssignedTo(defaultAssignee)
      setRepeatType('one-time')
      setRepeatValue(1)
      setDueDate(defaultDueDate)
      setDueTime('')
      setDependsOnId(defaultDependsOnId || '')
      setCompletedDate('')
      setCompletedTime('')
      setIsRecurring(false)
      setIsCompleted(false)
    }
    setShowDependencySelector(false)
  }, [todo, isOpen, defaultAssignee, defaultDueDate, defaultDependsOnId])

  if (!isOpen) return null

  const handleSubmit = (e) => {
    e.preventDefault()

    let newCompletedAt = null
    if (isCompleted && completedDate) {
      const [year, month, day] = completedDate.split('-').map(Number)
      let hours = 0
      let minutes = 0
      if (completedTime) {
        const [h, m] = completedTime.split(':').map(Number)
        hours = h
        minutes = m
      }
      const dateObj = new Date(year, month - 1, day, hours, minutes)
      newCompletedAt = dateObj.toISOString()
    }

    onSubmit({
      title: title.trim(),
      assigned_to: assignedTo,
      repeat_type: isRecurring ? repeatType : 'one-time',
      repeat_value: isRecurring ? (parseInt(repeatValue, 10) || 1) : 1,
      due_date: dueDate || null,
      due_time: dueTime || null,
      depends_on_id: dependsOnId ? parseInt(dependsOnId, 10) : null,
      completed_at: isCompleted ? newCompletedAt : null,
      completed_date_local: (isCompleted && completedDate) ? completedDate : null,
      last_completed_at: (isRecurring && todo) ? todo.last_completed_at : null
    })
  }

  const handleDelete = async () => {
    if (todo && onDelete) {
      const success = await onDelete(todo.id)
      if (success) {
        onClose()
      }
    }
  }

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      style={{ zIndex: 1000 }}
    >
      <div
        className="modal-content max-w-lg bg-white rounded-xl border border-slate-200 p-6 w-full relative animate-in slide-in-from-bottom-4 zoom-in-95 duration-300 text-slate-800"
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: '#ffffff',
          color: '#1e293b',
          borderColor: '#e2e8f0',
          boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
          zIndex: 1001,
          overflow: 'visible'
        }}
      >
        <div className="relative flex items-center justify-center border-b border-slate-100 pb-3 mb-4">
          <h3 className="text-lg font-bold text-slate-950 text-center">
            {todo ? 'Edit Task' : 'Create New Task'}
          </h3>
          <button
            onClick={onClose}
            className="absolute right-0 top-0 p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Task Title</label>
            <input
              type="text"
              required
              placeholder="Enter task details..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full p-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-4">
            {/* Assignee */}
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Assignee</label>
              <div className="flex rounded-lg overflow-hidden border border-slate-200">
                <button
                  type="button"
                  onClick={() => setAssignedTo('')}
                  className={`flex-1 py-2 text-xs font-medium transition-colors ${!assignedTo ? 'text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
                  style={!assignedTo ? { backgroundColor: getAssigneeColor('') } : {}}
                >
                  None
                </button>
                <button
                  type="button"
                  onClick={() => setAssignedTo('Will')}
                  className={`flex-1 py-2 text-xs font-medium transition-colors ${assignedTo === 'Will' ? 'text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
                  style={assignedTo === 'Will' ? { backgroundColor: getAssigneeColor('Will') } : {}}
                >
                  Will
                </button>
                <button
                  type="button"
                  onClick={() => setAssignedTo('Jonathon')}
                  className={`flex-1 py-2 text-xs font-medium transition-colors ${assignedTo === 'Jonathon' ? 'text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
                  style={assignedTo === 'Jonathon' ? { backgroundColor: getAssigneeColor('Jonathon') } : {}}
                >
                  Jonathon
                </button>
              </div>
            </div>

            {/* Due Date & Time */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Due Date</label>
                <DatePicker
                  value={dueDate || ''}
                  onChange={(v) => {
                    setDueDate(v)
                    if (!v) setDueTime('')
                  }}
                  inputCls="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Due Time</label>
                <TimePicker
                  value={dueTime || ''}
                  onChange={(v) => setDueTime(v)}
                  disabled={!dueDate}
                  align="right"
                  inputCls="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-400"
                />
              </div>
            </div>

            {/* Toggle Buttons Row */}
            <div className="flex gap-4 py-1">
              <button
                type="button"
                onClick={() => {
                  const val = !isRecurring
                  setIsRecurring(val)
                  if (val && repeatType === 'one-time') {
                    setRepeatType('days')
                  }
                }}
                className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold border transition-all ${
                  isRecurring
                    ? 'bg-blue-50 border-blue-200 text-blue-700 shadow-sm'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Repeat className="h-3.5 w-3.5" />
                Recurring
              </button>
              <button
                type="button"
                onClick={() => setIsCompleted(!isCompleted)}
                className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold border transition-all ${
                  isCompleted
                    ? 'bg-blue-50 border-blue-200 text-blue-700 shadow-sm'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <CheckCircle className="h-3.5 w-3.5" />
                Completed
              </button>
            </div>

            {/* Recurring Settings Section */}
            {isRecurring && (
              <div className="space-y-4 border-t border-slate-100 pt-4 animate-in fade-in duration-200">
                {/* Last Completed Date & Time (for recurring tasks) */}
                {todo && todo.last_completed_at && (
                  <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2.5 flex items-center justify-between text-xs text-slate-700">
                    <span className="font-semibold text-slate-500 uppercase tracking-wider text-[10px]">Last Completed</span>
                    <span className="font-semibold text-slate-800">
                      {formatCompletedAt(todo.last_completed_at)}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  {/* Interval Type */}
                  <div>
                    <Dropdown
                      label="Interval type"
                      labelCls="block text-xs font-semibold text-slate-500 uppercase tracking-wider"
                      value={repeatType === 'one-time' ? 'days' : repeatType}
                      onChange={(val) => setRepeatType(val)}
                      options={repeatTypeOptions.filter(o => o.value !== 'one-time')}
                      triggerCls="w-full flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 hover:bg-slate-50 transition-all text-left shadow-sm"
                    />
                  </div>

                  {/* Repeat Interval */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Repeat Interval</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={repeatValue}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRepeatValue(val === '' ? '' : parseInt(val, 10));
                      }}
                      className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Completion Date & Time */}
            {isCompleted && (
              <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 animate-in fade-in duration-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Completion Date</label>
                  <DatePicker
                    value={completedDate || ''}
                    onChange={(v) => {
                      setCompletedDate(v)
                      if (!v) setCompletedTime('')
                    }}
                    inputCls="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Completion Time</label>
                  <TimePicker
                    value={completedTime || ''}
                    onChange={(v) => setCompletedTime(v)}
                    disabled={!completedDate}
                    align="right"
                    inputCls="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-400"
                  />
                </div>
              </div>
            )}

            {/* Depends On (Display Only if Populated) */}
            {dependsOnId && !isNaN(parseInt(dependsOnId, 10)) && (
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2.5 flex items-center justify-between text-xs text-slate-700 mt-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Lock className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
                  <span className="truncate">
                    Depends on: <strong className="font-semibold text-slate-800">{todos.find(t => t.id === parseInt(dependsOnId, 10))?.title || 'Unknown Task'}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDependsOnId('')}
                  className="text-slate-400 hover:text-red-500 font-semibold px-1.5 py-0.5 rounded hover:bg-slate-200/50 transition-all text-[10px] uppercase tracking-wider"
                  title="Remove dependency"
                >
                  Clear
                </button>
              </div>
            )}

            {/* Depends On Selector (Display if BookUp was clicked and not already populated) */}
            {showDependencySelector && !dependsOnId && (
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2.5 space-y-2 mt-2">
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">Depends On</label>
                <Autocomplete
                  options={todos
                    .filter(t => !t.completed_at && (!todo || t.id !== todo.id))
                    .map(t => ({
                      value: t.id,
                      label: `${t.title}${t.assigned_to ? ` (${t.assigned_to})` : ''}`
                    }))
                  }
                  value={dependsOnId}
                  onChange={(val) => {
                    setDependsOnId(val)
                    setShowDependencySelector(false)
                  }}
                  placeholder="Search for a task..."
                />
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-between items-center">
            <div className="flex items-center space-x-2">
              {todo && (
                <>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="p-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg transition-colors"
                    title="Delete Task"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  {onAddFollowUp && !todo.completed_at && (
                    <>
                      <button
                        type="button"
                        onClick={() => onAddFollowUp(todo.id)}
                        className="p-2 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg transition-colors flex items-center justify-center"
                        title="Add follow-up task"
                      >
                        <BookDown className="h-4 w-4" />
                      </button>
                      {!dependsOnId && (
                        <button
                          type="button"
                          onClick={() => setShowDependencySelector(prev => !prev)}
                          className={`p-2 rounded-lg transition-colors flex items-center justify-center ${showDependencySelector
                            ? 'bg-blue-600 text-white hover:bg-blue-700'
                            : 'bg-blue-50 hover:bg-blue-100 text-blue-600'
                            }`}
                          title="Set parent dependency"
                        >
                          <BookUp className="h-4 w-4" />
                        </button>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
            <div className="flex space-x-2">
              <button
                type="submit"
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors font-medium text-xs tracking-wider uppercase shadow-sm"
              >
                {todo ? 'Save' : 'Create Task'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

export default TodoModal
