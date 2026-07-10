import React, { useState, useRef, useEffect } from 'react'
import {
  Calendar as CalendarIcon,
  X,
  Clock,
  MapPin,
  AlignLeft,
  Trash2,
  Edit2,
  ChevronDown,
} from 'lucide-react'
import { formatTime } from './calendarHelpers'
import { DatePicker, TimePicker } from '../common/DateTimePickers'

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

/**
 * Custom calendar picker dropdown that shows a colour swatch for each option
 * and is limited to calendars that are currently visible (active === true).
 */
function CalendarDropdown({ calendars, value, onChange, disabled, inputCls, labelCls }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  // Only show calendars the user has set to visible, excluding read-only group calendars
  const visibleCals = calendars.filter(c => c.active && !c.id?.endsWith('@group.v.calendar.google.com'))

  const selectedCal = visibleCals.find(c => c.id === value) || visibleCals[0]
  const calColor = selectedCal?.color || '#0d6efd'

  // Close when clicking outside
  useEffect(() => {
    if (!open) return
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  return (
    <div className="space-y-1.5">
      <label className={labelCls}>Calendar</label>
      <div ref={ref} className="relative">
        {/* Trigger button */}
        <button
          type="button"
          disabled={disabled}
          onClick={() => !disabled && setOpen(o => !o)}
          className={`${inputCls} flex items-center gap-2.5 text-left cursor-pointer disabled:cursor-default disabled:bg-slate-50 disabled:opacity-75`}
        >
          <span
            className="w-3 h-3 rounded-full border border-black/10 shadow-sm flex-shrink-0"
            style={{ backgroundColor: calColor }}
          />
          <span className="flex-grow truncate">{selectedCal?.name || 'Select calendar…'}</span>
          {!disabled && (
            <ChevronDown
              className={`w-4 h-4 text-slate-400 flex-shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            />
          )}
        </button>

        {/* Dropdown panel */}
        {open && (
          <div className="absolute z-50 mt-1.5 w-full bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden animate-fade-in">
            {visibleCals.length === 0 ? (
              <div className="px-4 py-3 text-xs text-slate-400 italic">No visible calendars</div>
            ) : (
              <ul className="py-1 max-h-48 overflow-y-auto">
                {visibleCals.map(cal => (
                  <li key={cal.id}>
                    <button
                      type="button"
                      onClick={() => { onChange(cal.id); setOpen(false) }}
                      className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 text-sm text-left transition-colors
                        ${cal.id === value
                          ? 'bg-slate-50 font-semibold text-slate-900'
                          : 'hover:bg-slate-50 text-slate-700 font-medium'
                        }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-black/10 shadow-sm flex-shrink-0"
                        style={{ backgroundColor: cal.color || '#0d6efd' }}
                      />
                      <span className="truncate">{cal.name}</span>
                      {cal.id === value && (
                        <span className="ml-auto text-[10px] font-bold uppercase tracking-wider" style={{ color: cal.color || '#0d6efd' }}>
                          ✓
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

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

  const inputCls = 'w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-base md:text-sm shadow-sm placeholder:text-slate-400'
  const inputSmCls = inputCls.replace('text-sm', 'text-xs')
  const labelCls = 'block text-[10px] font-bold text-slate-400 uppercase tracking-widest'

  const activeCalColor = selectedEvent?.color || (calendars.find(c => c.id === eventForm.calendarId)?.color || '#0d6efd')

  const tzAbbr = (() => {
    try {
      return new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' })
        .formatToParts(new Date())
        .find(part => part.type === 'timeZoneName')?.value || ''
    } catch (e) {
      return ''
    }
  })()

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[4px] p-4 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden transform transition-all duration-300 scale-100 flex flex-col text-slate-800"
      >
        {/* Dynamic top accent bar */}
        <div
          className="h-1.5 w-full transition-colors duration-300"
          style={{ backgroundColor: activeCalColor }}
        />

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
            <CalendarIcon className="w-4.5 h-4.5" style={{ color: activeCalColor }} />
            <span>{selectedEvent ? (isEditing ? 'Edit Event' : 'Event Details') : 'New Calendar Event'}</span>
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 transition-colors p-1.5 rounded-lg hover:bg-slate-50"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        <form onSubmit={onSave}>
          <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">

            {/* ── VIEW MODE ──────────────────────────────────────────────── */}
            {!isEditing && selectedEvent && (
              <div className="space-y-5">
                <div className="space-y-3">
                  <h4 className="text-2xl font-extrabold text-slate-900 tracking-tight leading-tight">
                    {eventForm.summary || '(No Title)'}
                  </h4>

                  {/* Calendar & Time badge */}
                  <div className="flex flex-wrap gap-2 items-center">
                    {selectedEvent.calendarName && (
                      <span
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border"
                        style={{
                          backgroundColor: `${selectedEvent.color || '#0d6efd'}10`,
                          color: selectedEvent.color || '#0d6efd',
                          borderColor: `${selectedEvent.color || '#0d6efd'}30`
                        }}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: selectedEvent.color || '#0d6efd' }}
                        />
                        {selectedEvent.calendarName}
                      </span>
                    )}

                    {eventForm.allDay && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                        All Day
                      </span>
                    )}
                  </div>
                </div>

                {/* Time section */}
                <div className="flex gap-3 items-start bg-slate-50/50 hover:bg-slate-50 p-3.5 rounded-xl border border-slate-100/80 transition-colors">
                  <div className="p-2 bg-blue-50 text-blue-600 rounded-lg shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div className="space-y-2 flex-grow">
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Date & Time</div>

                    {eventForm.allDay ? (
                      <div className="text-xs font-medium text-slate-700 leading-normal">
                        {eventForm.startDate === eventForm.endDate ? (
                          <div>{eventForm.startDate} <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider ml-1.5">(All Day)</span></div>
                        ) : (
                          <div className="grid grid-cols-2 gap-4 text-xs font-medium text-slate-700 leading-normal">
                            <div className="space-y-0.5">
                              <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Starts</div>
                              <div className="text-slate-800 font-semibold">{eventForm.startDate}</div>
                              <div className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">All Day</div>
                            </div>
                            <div className="space-y-0.5 border-l border-slate-200/80 pl-4">
                              <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Ends</div>
                              <div className="text-slate-800 font-semibold">{eventForm.endDate}</div>
                              <div className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">All Day</div>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-4 text-xs font-medium text-slate-700 leading-normal">
                        <div className="space-y-0.5">
                          <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Starts</div>
                          <div className="text-slate-800 font-semibold">{eventForm.startDate}</div>
                          <div className="text-slate-500">{formatTime(eventForm.startTime)} {tzAbbr ? `(${tzAbbr})` : ''}</div>
                        </div>
                        <div className="space-y-0.5 border-l border-slate-200/80 pl-4">
                          <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Ends</div>
                          <div className="text-slate-800 font-semibold">{eventForm.endDate}</div>
                          <div className="text-slate-500">{formatTime(eventForm.endTime)} {tzAbbr ? `(${tzAbbr})` : ''}</div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {eventForm.location && (
                  <div className="flex gap-3 items-start bg-slate-50/50 hover:bg-slate-50 p-3.5 rounded-xl border border-slate-100/80 transition-colors">
                    <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg shrink-0">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Location</div>
                      <div className="text-xs font-medium text-slate-700 leading-normal">{eventForm.location}</div>
                    </div>
                  </div>
                )}

                {eventForm.description && (
                  <div className="flex gap-3 items-start bg-slate-50/50 hover:bg-slate-50 p-3.5 rounded-xl border border-slate-100/80 transition-colors">
                    <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg shrink-0">
                      <AlignLeft className="w-4 h-4" />
                    </div>
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Description</div>
                      <div className="text-xs text-slate-600 whitespace-pre-wrap leading-relaxed mt-0.5 font-normal">
                        {eventForm.description}
                      </div>
                    </div>
                  </div>
                )}

                {/* Footer: hide edit/delete for read-only group calendars */}
                {!selectedEvent?.calendarId?.endsWith('@group.v.calendar.google.com') ? (
                  <div className="flex justify-between pt-4 border-t border-slate-100 mt-6">
                    <button
                      type="button"
                      onClick={onDelete}
                      className="flex items-center justify-center space-x-1.5 px-3.5 py-2 border border-red-200/80 hover:border-red-300 text-red-600 hover:text-red-700 bg-red-50/50 hover:bg-red-50 rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-xs font-bold rounded-xl transition-all active:scale-95"
                      >
                        Close
                      </button>
                      <button
                        type="button"
                        onClick={onEdit}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-md shadow-blue-500/10 hover:shadow-blue-500/20 hover:scale-[1.02] active:scale-95 transition-all flex items-center gap-1.5"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Edit Event</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex justify-end pt-4 border-t border-slate-100 mt-6">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-xs font-bold rounded-xl transition-all active:scale-95"
                    >
                      Close
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* ── EDIT / ADD MODE ───────────────────────────────────────── */}
            {(isEditing || !selectedEvent) && (
              <div className="space-y-4">

                {/* Calendar select — custom dropdown with colour swatches, visible cals only */}
                <CalendarDropdown
                  calendars={calendars}
                  value={eventForm.calendarId}
                  onChange={(id) => setEventForm({ ...eventForm, calendarId: id })}
                  disabled={!!selectedEvent}
                  inputCls={inputCls}
                  labelCls={labelCls}
                />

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
                    <DatePicker
                      value={eventForm.startDate}
                      onChange={(v) => setEventForm({ ...eventForm, startDate: v })}
                      inputCls={inputSmCls}
                      required
                    />
                  </div>
                  {!eventForm.allDay && (
                    <div className="space-y-1.5">
                      <label className={labelCls}>Start Time</label>
                      <TimePicker
                        value={eventForm.startTime}
                        onChange={(v) => setEventForm({ ...eventForm, startTime: v })}
                        inputCls={inputSmCls}
                        required
                      />
                    </div>
                  )}
                </div>

                {/* End Date & Time */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className={labelCls}>End Date</label>
                    <DatePicker
                      value={eventForm.endDate}
                      onChange={(v) => setEventForm({ ...eventForm, endDate: v })}
                      inputCls={inputSmCls}
                      required
                    />
                  </div>
                  {!eventForm.allDay && (
                    <div className="space-y-1.5">
                      <label className={labelCls}>End Time</label>
                      <TimePicker
                        value={eventForm.endTime}
                        onChange={(v) => setEventForm({ ...eventForm, endTime: v })}
                        inputCls={inputSmCls}
                        required
                      />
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

                <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 mt-6">
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedEvent) {
                        onEdit() // go back to view (caller should setIsEditing(false))
                      } else {
                        onClose()
                      }
                    }}
                    className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-xs font-bold rounded-xl transition-all active:scale-95"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-md shadow-blue-500/10 hover:shadow-blue-500/20 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50"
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
