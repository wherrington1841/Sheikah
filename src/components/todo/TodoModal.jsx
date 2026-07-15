import React, { useState, useEffect } from 'react'
import { X, Trash2 } from 'lucide-react'
import { getAssigneeColor } from '../../utils/todoHelpers'
import { setModalOpenState } from '../../App'
import { DatePicker, TimePicker } from '../common/DateTimePickers'
import Dropdown from '../common/Dropdown'

const repeatTypeOptions = [
  { value: 'one-time', label: 'One-time only' },
  { value: 'days', label: 'Days' },
  { value: 'weeks', label: 'Weeks' },
  { value: 'months', label: 'Months' },
  { value: 'years', label: 'Years' }
]

function TodoModal({ isOpen, onClose, todo, onSubmit, onDelete, defaultAssignee = '', defaultDueDate = '' }) {
  const [title, setTitle] = useState('')
  const [assignedTo, setAssignedTo] = useState('')
  const [repeatType, setRepeatType] = useState('one-time')
  const [repeatValue, setRepeatValue] = useState(1)
  const [dueDate, setDueDate] = useState('')
  const [dueTime, setDueTime] = useState('')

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
    } else {
      setTitle('')
      setAssignedTo(defaultAssignee)
      setRepeatType('one-time')
      setRepeatValue(1)
      setDueDate(defaultDueDate)
      setDueTime('')
    }
  }, [todo, isOpen, defaultAssignee, defaultDueDate])

  if (!isOpen) return null

  const handleSubmit = (e) => {
    e.preventDefault()
    onSubmit({
      title: title.trim(),
      assigned_to: assignedTo,
      repeat_type: repeatType,
      repeat_value: parseInt(repeatValue, 10) || 1,
      due_date: dueDate || null,
      due_time: dueTime || null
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

            {/* Repeat Row */}
            <div className="grid grid-cols-2 gap-4">
              {/* Interval Type */}
              <div>
                <Dropdown
                  label="Interval type"
                  labelCls="block text-xs font-semibold text-slate-500 uppercase tracking-wider"
                  value={repeatType}
                  onChange={(val) => setRepeatType(val)}
                  options={repeatTypeOptions}
                  triggerCls="w-full flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 hover:bg-slate-50 transition-all text-left shadow-sm"
                />
              </div>

              {/* Repeat Interval */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Repeat Interval</label>
                <input
                  type="number"
                  min="1"
                  required={repeatType !== 'one-time'}
                  disabled={repeatType === 'one-time'}
                  value={repeatType === 'one-time' ? '' : repeatValue}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRepeatValue(val === '' ? '' : parseInt(val, 10));
                  }}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-between items-center">
            <div>
              {todo && (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="p-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg transition-colors"
                  title="Delete Task"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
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
