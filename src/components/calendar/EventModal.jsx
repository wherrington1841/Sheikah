import React from 'react'
import {
  Calendar as CalendarIcon,
  X,
  Clock,
  MapPin,
  AlignLeft,
  Trash2,
  Edit2,
} from 'lucide-react'
import { formatTime } from './calendarHelpers'

/**
 * Event detail / create / edit modal.
 *
 * Props:
 *   isOpen        – boolean
 *   selectedEvent – the event being viewed/edited, or null for new
 *   isEditing     – whether the form is in edit mode
 *   eventForm     – { summary, location, description, startDate, startTime, endDate, endTime, allDay, calendarId }
 *   setEventForm  – state setter for eventForm
 *   calendars     – array of calendar objects
 *   loading       – boolean
 *   onClose       – () => void
 *   onSave        – (e: FormEvent) => void
 *   onDelete      – () => void
 *   onEdit        – () => void  (switches to edit mode)
 */
export default function EventModal({
  isOpen,
  selectedEvent,
  isEditing,
  eventForm,
  setEventForm,
  calendars,
  loading,
  onClose,
  onSave,
  onDelete,
  onEdit,
}) {
  if (!isOpen) return null

  const field = (key) => ({
    value: eventForm[key],
    onChange: (e) => setEventForm({ ...eventForm, [key]: e.target.value }),
  })

  const inputCls = 'w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm'
  const inputSmCls = inputCls.replace('text-sm', 'text-xs')
  const labelCls = 'block text-xs font-bold text-slate-500 uppercase tracking-wider'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-40 backdrop-blur-sm p-4 animate-fade-in">
      <div className="w-full max-w-md bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden transform transition-all duration-300 scale-100 flex flex-col text-slate-800">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-blue-500" />
            <span>{selectedEvent ? (isEditing ? 'Edit Event' : 'Event Details') : 'New Calendar Event'}</span>
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 transition-colors p-1 rounded-lg hover:bg-slate-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={onSave}>
          <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">

            {/* ── VIEW MODE ──────────────────────────────────────────────── */}
            {!isEditing && selectedEvent && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <h4 className="text-xl font-bold text-slate-800 leading-tight">
                    {eventForm.summary || '(No Title)'}
                  </h4>
                  <p className="text-xs text-blue-600 flex items-center gap-1.5 mt-1 font-semibold">
                    <Clock className="w-4 h-4" />
                    <span>
                      {eventForm.allDay
                        ? `${eventForm.startDate} (All Day)`
                        : `${eventForm.startDate} @ ${formatTime(eventForm.startTime)} - ${eventForm.endDate} @ ${formatTime(eventForm.endTime)}`}
                    </span>
                  </p>
                  {selectedEvent.calendarName && (
                    <div className="flex items-center gap-1.5 mt-2.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
                        style={{ backgroundColor: selectedEvent.color || '#0d6efd' }}
                      />
                      <span className="text-xs text-slate-500 font-semibold uppercase tracking-wider">
                        {selectedEvent.calendarName}
                      </span>
                    </div>
                  )}
                </div>

                {eventForm.location && (
                  <div className="flex gap-2.5 items-start bg-slate-50 p-3 rounded-lg border border-slate-100">
                    <MapPin className="w-4 h-4 text-blue-500 mt-0.5" />
                    <div>
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Location</div>
                      <div className="text-xs text-slate-700 mt-0.5">{eventForm.location}</div>
                    </div>
                  </div>
                )}

                {eventForm.description && (
                  <div className="flex gap-2.5 items-start bg-slate-50 p-3 rounded-lg border border-slate-100">
                    <AlignLeft className="w-4 h-4 text-blue-500 mt-0.5" />
                    <div>
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Description</div>
                      <div className="text-xs text-slate-700 whitespace-pre-wrap mt-0.5 leading-relaxed">
                        {eventForm.description}
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex justify-between pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={onDelete}
                    className="flex items-center justify-center space-x-1.5 px-3 py-2 border border-red-200 hover:border-red-300 text-red-700 bg-red-50 hover:bg-red-100 rounded-lg text-xs font-semibold transition-all shadow-sm"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Delete</span>
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 border border-slate-200 hover:bg-slate-100 text-slate-800 text-xs font-semibold rounded-lg transition-colors"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      onClick={onEdit}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors flex items-center gap-1.5"
                    >
                      <Edit2 className="w-4 h-4" />
                      <span>Edit Event</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ── EDIT / ADD MODE ───────────────────────────────────────── */}
            {(isEditing || !selectedEvent) && (
              <div className="space-y-4">

                {/* Calendar select */}
                <div className="space-y-1.5">
                  <label className={labelCls}>Calendar</label>
                  <select
                    value={eventForm.calendarId}
                    onChange={(e) => setEventForm({ ...eventForm, calendarId: e.target.value })}
                    disabled={!!selectedEvent}
                    className={`${inputCls} disabled:bg-slate-50`}
                  >
                    {calendars.map(cal => (
                      <option key={cal.id} value={cal.id}>
                        {cal.name} ({cal.id})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Summary */}
                <div className="space-y-1.5">
                  <label className={labelCls}>Event Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Weekly Strategy Sync"
                    className={inputCls}
                    {...field('summary')}
                  />
                </div>

                {/* All Day */}
                <div className="flex items-center gap-2 py-0.5">
                  <input
                    type="checkbox"
                    id="allDay"
                    checked={eventForm.allDay}
                    onChange={(e) => setEventForm({ ...eventForm, allDay: e.target.checked })}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                  />
                  <label htmlFor="allDay" className="text-xs font-bold text-slate-500 uppercase select-none cursor-pointer tracking-wider">
                    All Day Event
                  </label>
                </div>

                {/* Start Date & Time */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className={labelCls}>Start Date</label>
                    <input type="date" required className={inputSmCls} {...field('startDate')} />
                  </div>
                  {!eventForm.allDay && (
                    <div className="space-y-1.5">
                      <label className={labelCls}>Start Time</label>
                      <input type="time" required className={inputSmCls} {...field('startTime')} />
                    </div>
                  )}
                </div>

                {/* End Date & Time */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className={labelCls}>End Date</label>
                    <input type="date" required className={inputSmCls} {...field('endDate')} />
                  </div>
                  {!eventForm.allDay && (
                    <div className="space-y-1.5">
                      <label className={labelCls}>End Time</label>
                      <input type="time" required className={inputSmCls} {...field('endTime')} />
                    </div>
                  )}
                </div>

                {/* Location */}
                <div className="space-y-1.5">
                  <label className={labelCls}>Location</label>
                  <input
                    type="text"
                    placeholder="e.g. Conference Room or Video Call Link"
                    className={inputCls}
                    {...field('location')}
                  />
                </div>

                {/* Description */}
                <div className="space-y-1.5">
                  <label className={labelCls}>Description</label>
                  <textarea
                    rows="3"
                    placeholder="Event details or notes..."
                    className={inputCls}
                    {...field('description')}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedEvent) {
                        onEdit() // go back to view (caller should setIsEditing(false))
                      } else {
                        onClose()
                      }
                    }}
                    className="px-4 py-2 border border-slate-200 hover:bg-slate-100 text-slate-800 text-xs font-semibold rounded-lg transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors disabled:opacity-50"
                  >
                    {loading ? 'Saving...' : 'Save Event'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}
