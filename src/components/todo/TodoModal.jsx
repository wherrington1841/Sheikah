import React, { useState, useEffect } from 'react'
import { X, Trash2, BookDown, BookUp, Lock, Repeat, CheckCircle, Mic, MicOff, RefreshCw, Plus, Tag } from 'lucide-react'
import { getAssigneeColor, formatCompletedAt } from '../../utils/todoHelpers'
import { setModalOpenState } from '../../App'
import { DatePicker, TimePicker } from '../common/DateTimePickers'
import Dropdown from '../common/Dropdown'
import Autocomplete from '../common/Autocomplete'
import { useAudioRecorder } from '../../hooks/useAudioRecorder'
import { useUser } from '../../context/UserContext'

const repeatTypeOptions = [
  { value: 'one-time', label: 'One-time only' },
  { value: 'days', label: 'Days' },
  { value: 'weeks', label: 'Weeks' },
  { value: 'months', label: 'Months' },
  { value: 'years', label: 'Years' }
]

function TodoModal({ isOpen, onClose, todo, onSubmit, onDelete, defaultAssignee = '', defaultDueDate = '', defaultDependsOnId = null, todos = [], onAddFollowUp }) {
  const { users } = useUser()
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
  const [tags, setTags] = useState([])
  const [showTags, setShowTags] = useState(false)

  useEffect(() => {
    setModalOpenState(isOpen)
    return () => setModalOpenState(false)
  }, [isOpen])

  const {
    isRecording,
    audioBlob,
    startRecording,
    stopRecording,
    handleRetake
  } = useAudioRecorder()

  const [isProcessingAudio, setIsProcessingAudio] = useState(false)
  const [recordingError, setRecordingError] = useState(null)

  useEffect(() => {
    if (!isOpen) {
      if (isRecording) {
        stopRecording()
      }
      setIsProcessingAudio(false)
      setRecordingError(null)
      handleRetake()
    }
  }, [isOpen, isRecording])

  useEffect(() => {
    if (audioBlob) {
      processAudio(audioBlob)
      handleRetake()
    }
  }, [audioBlob])

  const blobToBase64 = (blob) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onloadend = () => {
        const base64data = reader.result.split(',')[1]
        resolve(base64data)
      }
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
  }

  const handleStartRecording = () => {
    setRecordingError(null)
    startRecording(setRecordingError)
  }

  const processAudio = async (blob) => {
    setIsProcessingAudio(true)
    setRecordingError(null)
    try {
      const base64Audio = await blobToBase64(blob)
      
      const getLocalDateString = (date = new Date()) => {
        const year = date.getFullYear()
        const month = String(date.getMonth() + 1).padStart(2, '0')
        const day = String(date.getDate()).padStart(2, '0')
        return `${year}-${month}-${day}`
      }
      const todayStr = getLocalDateString(new Date())

      const response = await fetch('/todo-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'parse-todo-audio',
          data: {
            audioData: base64Audio,
            mimeType: 'audio/webm',
            currentLocalDateStr: todayStr
          }
        })
      })

      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Failed to transcribe audio')
      }

      if (data.todo) {
        setTitle(data.todo.title || '')
        setAssignedTo(data.todo.assigned_to || '')
        setDueDate(data.todo.due_date || '')
        setDueTime(data.todo.due_time || '')
        if (data.todo.repeat_type && data.todo.repeat_type !== 'one-time') {
          setIsRecurring(true)
          setRepeatType(data.todo.repeat_type)
          setRepeatValue(data.todo.repeat_value || 1)
        } else {
          setIsRecurring(false)
          setRepeatType('one-time')
          setRepeatValue(1)
        }
      } else {
        throw new Error('No task parsed from the audio')
      }
    } catch (err) {
      setRecordingError(err.message)
    } finally {
      setIsProcessingAudio(false)
    }
  }


  useEffect(() => {
    if (todo) {
      setTitle(todo.title || '')
      const matchedUser = users.find(u => u.id === todo.assigned_to || u.name?.toLowerCase() === todo.assigned_to?.toLowerCase())
      setAssignedTo(matchedUser ? matchedUser.id : (todo.assigned_to || ''))
      setRepeatType(todo.repeat_type || 'one-time')
      setRepeatValue(todo.repeat_value || 1)
      setDueDate(todo.due_date || '')
      setDueTime(todo.due_time || '')
      setDependsOnId(todo.depends_on_id || '')
      setIsRecurring(todo.repeat_type && todo.repeat_type !== 'one-time')
      setIsCompleted(!!todo.completed_at)
      setTags(todo.tags || [])
      setShowTags(!!(todo.tags && todo.tags.length > 0))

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
      const matchedDefaultUser = users.find(u => u.id === defaultAssignee || u.name?.toLowerCase() === defaultAssignee?.toLowerCase())
      setAssignedTo(matchedDefaultUser ? matchedDefaultUser.id : defaultAssignee)
      setRepeatType('one-time')
      setRepeatValue(1)
      setDueDate(defaultDueDate)
      setDueTime('')
      setDependsOnId(defaultDependsOnId || '')
      setCompletedDate('')
      setCompletedTime('')
      setIsRecurring(false)
      setIsCompleted(false)
      setTags([])
      setShowTags(false)
    }
    setShowDependencySelector(false)
  }, [todo, isOpen, defaultAssignee, defaultDueDate, defaultDependsOnId, users])

  if (!isOpen) return null

  const handleSubmit = (e) => {
    e.preventDefault()

    let newCompletedAt = null
    if (isCompleted && completedDate) {
      const [year, month, day] = completedDate.split('-').map(Number)
      let hours = 12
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
      last_completed_at: (isRecurring && todo) ? todo.last_completed_at : null,
      tags: tags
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
        className="modal-content max-w-lg bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 w-full relative animate-in slide-in-from-bottom-4 zoom-in-95 duration-300 text-slate-800 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
        style={{
          zIndex: 1001,
          overflow: 'visible'
        }}
      >
        <div className="relative flex items-center justify-center border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
          {!todo && (
            <button
              type="button"
              onClick={isRecording ? stopRecording : handleStartRecording}
              disabled={isProcessingAudio}
              className={`absolute left-0 top-0 p-1.5 rounded-lg transition-all ${
                isRecording 
                  ? 'bg-red-500 hover:bg-red-600 text-white animate-pulse' 
                  : isProcessingAudio 
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed' 
                    : 'text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/15 hover:text-blue-700 dark:hover:text-blue-300'
              }`}
              title={isRecording ? 'Stop Recording' : isProcessingAudio ? 'Processing Audio...' : 'Record Voice Task'}
            >
              {isProcessingAudio ? (
                <RefreshCw className="h-5 w-5 animate-spin" />
              ) : isRecording ? (
                <MicOff className="h-5 w-5" />
              ) : (
                <Mic className="h-5 w-5" />
              )}
            </button>
          )}
          <h3 className="text-lg font-bold text-slate-950 dark:text-slate-100 text-center">
            {todo ? 'Edit Task' : 'Create New Task'}
          </h3>
          <button
            onClick={onClose}
            className="absolute right-0 top-0 p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {recordingError && (
          <div className="text-xs text-red-500 dark:text-red-400 text-center mb-3 bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/30 rounded p-1.5 animate-in fade-in">
            {recordingError}
          </div>
        )}


        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">Task Title</label>
            <input
              type="text"
              required
              placeholder="Enter task details..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-4">
            {/* Assignee */}
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">Assignee</label>
              <div className="flex rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setAssignedTo('')}
                  className={`flex-1 py-2 text-xs font-medium transition-colors ${!assignedTo ? 'text-white' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/80'}`}
                  style={!assignedTo ? { backgroundColor: getAssigneeColor('', users) } : {}}
                >
                  None
                </button>
                {users.map(u => {
                  const isSelected = assignedTo === u.id || assignedTo === u.name
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setAssignedTo(u.id)}
                      className={`flex-1 py-2 text-xs font-medium transition-colors ${isSelected ? 'text-white' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/80'}`}
                      style={isSelected ? { backgroundColor: getAssigneeColor(u.id, users) } : {}}
                    >
                      {u.name}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Due Date & Time */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">Due Date</label>
                <DatePicker
                  value={dueDate || ''}
                  popoverPlacement="top"
                  onChange={(v) => {
                    setDueDate(v)
                    if (!v) setDueTime('')
                  }}
                  inputCls="w-full p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">Due Time</label>
                <TimePicker
                  value={dueTime || ''}
                  position="top"
                  onChange={(v) => setDueTime(v)}
                  disabled={!dueDate}
                  align="right"
                  inputCls="w-full p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:bg-slate-50 dark:disabled:bg-slate-800/50 disabled:text-slate-400 dark:disabled:text-slate-500"
                />
              </div>
            </div>

            {/* Toggle Buttons Row */}
            <div className="flex gap-2 py-0.5">
              <button
                type="button"
                onClick={() => {
                  const val = !isRecurring
                  setIsRecurring(val)
                  if (val && repeatType === 'one-time') {
                    setRepeatType('days')
                  }
                }}
                className={`flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-xs font-semibold border transition-all ${
                  isRecurring
                    ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-400 shadow-sm'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/80'
                }`}
              >
                <Repeat className="h-3.5 w-3.5" />
                Recurring
              </button>
              <button
                type="button"
                onClick={() => setIsCompleted(!isCompleted)}
                className={`flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-xs font-semibold border transition-all ${
                  isCompleted
                    ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-400 shadow-sm'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/80'
                }`}
              >
                <CheckCircle className="h-3.5 w-3.5" />
                Completed
              </button>
              <button
                type="button"
                onClick={() => setShowTags(!showTags)}
                className={`flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-xs font-semibold border transition-all ${
                  showTags
                    ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-400 shadow-sm'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/80'
                }`}
              >
                <Tag className="h-3.5 w-3.5" />
                Tags
              </button>
            </div>

            {/* Recurring Settings Section */}
            {isRecurring && (
              <div className="space-y-4 border-t border-slate-100 dark:border-slate-800 pt-4 animate-in fade-in duration-200">
                {/* Last Completed Date & Time (for recurring tasks) */}
                {todo && todo.last_completed_at && (
                  <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-lg p-2.5 flex items-center justify-between text-xs text-slate-700 dark:text-slate-300">
                    <span className="font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px]">Last Completed</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {formatCompletedAt(todo.last_completed_at)}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  {/* Interval Type */}
                  <div>
                    <Dropdown
                      label="Interval type"
                      labelCls="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider"
                      value={repeatType === 'one-time' ? 'days' : repeatType}
                      onChange={(val) => setRepeatType(val)}
                      options={repeatTypeOptions.filter(o => o.value !== 'one-time')}
                      triggerCls="w-full flex items-center gap-2 px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700/80 transition-all text-left shadow-sm"
                    />
                  </div>

                  {/* Repeat Interval */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">Repeat Interval</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={repeatValue}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRepeatValue(val === '' ? '' : parseInt(val, 10));
                      }}
                      className="w-full p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Completion Date & Time */}
            {isCompleted && (
              <div className="grid grid-cols-2 gap-4 border-t border-slate-100 dark:border-slate-800 pt-4 animate-in fade-in duration-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">Completion Date</label>
                  <DatePicker
                    value={completedDate || ''}
                    popoverPlacement="top"
                    onChange={(v) => {
                      setCompletedDate(v)
                      if (!v) {
                        setCompletedTime('')
                      } else if (!completedTime) {
                        setCompletedTime('12:00')
                      }
                    }}
                    inputCls="w-full p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">Completion Time</label>
                  <TimePicker
                    value={completedTime || ''}
                    position="top"
                    onChange={(v) => setCompletedTime(v)}
                    disabled={!completedDate}
                    align="right"
                    inputCls="w-full p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:bg-slate-50 dark:disabled:bg-slate-800/50 disabled:text-slate-400 dark:disabled:text-slate-500"
                  />
                </div>
              </div>
            )}

            {/* Tags Settings Section */}
            {showTags && (
              <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4 animate-in fade-in duration-200">
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Tags</label>
                <div className="flex flex-wrap gap-1">
                  {[
                    { name: 'Errand', color: 'bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-500/20 dark:text-blue-400 dark:border-blue-500/40' },
                    { name: 'High Priority', color: 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-500/20 dark:text-rose-400 dark:border-rose-500/40' },
                    { name: 'Low Priority', color: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-700 dark:text-slate-200 dark:border-slate-500' },
                    { name: 'Flexible', color: 'bg-purple-50 text-purple-700 border-purple-300 dark:bg-purple-500/20 dark:text-purple-400 dark:border-purple-500/40' }
                  ].map(predefined => {
                    const isSelected = tags.includes(predefined.name)
                    return (
                      <button
                        key={predefined.name}
                        type="button"
                        onClick={() => {
                          if (isSelected) {
                            setTags(tags.filter(t => t !== predefined.name))
                          } else {
                            setTags([...tags, predefined.name])
                          }
                        }}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-all ${
                          isSelected 
                            ? `${predefined.color} shadow-sm scale-95` 
                            : 'bg-slate-55 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-slate-200'
                        }`}
                      >
                        {predefined.name}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Depends On (Display Only if Populated) */}
            {dependsOnId && !isNaN(parseInt(dependsOnId, 10)) && (
              <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-lg p-2.5 flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 mt-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Lock className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
                  <span className="truncate">
                    Depends on: <strong className="font-semibold text-slate-800 dark:text-slate-100">{todos.find(t => t.id === parseInt(dependsOnId, 10))?.title || 'Unknown Task'}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDependsOnId('')}
                  className="text-slate-400 hover:text-red-500 dark:hover:text-red-400 font-semibold px-1.5 py-0.5 rounded hover:bg-slate-200/50 dark:hover:bg-slate-700 transition-all text-[10px] uppercase tracking-wider"
                  title="Remove dependency"
                >
                  Clear
                </button>
              </div>
            )}

            {/* Depends On Selector (Display if BookUp was clicked and not already populated) */}
            {showDependencySelector && !dependsOnId && (
              <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-lg p-2.5 space-y-2 mt-2">
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Depends On</label>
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

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
            <div className="flex items-center space-x-2">
              {todo && (
                <>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="p-2 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 text-red-600 dark:text-red-400 rounded-lg transition-colors"
                    title="Delete Task"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  {onAddFollowUp && !todo.completed_at && (
                    <>
                      <button
                        type="button"
                        onClick={() => onAddFollowUp(todo.id)}
                        className="p-2 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 text-blue-600 dark:text-blue-400 rounded-lg transition-colors flex items-center justify-center"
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
                            : 'bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 text-blue-600 dark:text-blue-400'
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
