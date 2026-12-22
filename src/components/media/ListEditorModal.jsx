import React, { useState, useEffect, useMemo } from 'react';
import { X, Check, Search, Trash2, Film, Tv, Gamepad2, Loader2, List } from 'lucide-react';
import { setModalOpenState } from '../../App';

export const LIST_COLOR_STYLES = {
  indigo: {
    dot: 'bg-indigo-500',
    pillActive: 'bg-indigo-600 text-white border-indigo-600 shadow-sm',
    pillInactive: 'bg-indigo-50/70 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-500/30 hover:bg-indigo-100 dark:hover:bg-indigo-500/20',
    badge: 'bg-indigo-600/95 text-white',
    swatch: 'bg-indigo-500',
  },
  rose: {
    dot: 'bg-rose-500',
    pillActive: 'bg-rose-600 text-white border-rose-600 shadow-sm',
    pillInactive: 'bg-rose-50/70 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/20',
    badge: 'bg-rose-600/95 text-white',
    swatch: 'bg-rose-500',
  },
  amber: {
    dot: 'bg-amber-500',
    pillActive: 'bg-amber-500 text-white border-amber-500 shadow-sm',
    pillInactive: 'bg-amber-50/70 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-500/20',
    badge: 'bg-amber-500/95 text-white',
    swatch: 'bg-amber-500',
  },
  emerald: {
    dot: 'bg-emerald-500',
    pillActive: 'bg-emerald-600 text-white border-emerald-600 shadow-sm',
    pillInactive: 'bg-emerald-50/70 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/20',
    badge: 'bg-emerald-600/95 text-white',
    swatch: 'bg-emerald-500',
  },
  sky: {
    dot: 'bg-sky-500',
    pillActive: 'bg-sky-600 text-white border-sky-600 shadow-sm',
    pillInactive: 'bg-sky-50/70 dark:bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-500/30 hover:bg-sky-100 dark:hover:bg-sky-500/20',
    badge: 'bg-sky-600/95 text-white',
    swatch: 'bg-sky-500',
  },
  purple: {
    dot: 'bg-purple-500',
    pillActive: 'bg-purple-600 text-white border-purple-600 shadow-sm',
    pillInactive: 'bg-purple-50/70 dark:bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-200/80 dark:border-purple-500/30 hover:bg-purple-100 dark:hover:bg-purple-500/20',
    badge: 'bg-purple-600/95 text-white',
    swatch: 'bg-purple-500',
  },
};

const COLOR_KEYS = ['indigo', 'rose', 'amber', 'emerald', 'sky', 'purple'];

function ListEditorModal({
  isOpen,
  existingList = null,
  watchlist = [],
  onClose,
  onSave,
  onDelete,
}) {
  const [name, setName] = useState('');
  const [color, setColor] = useState('indigo');
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [search, setSearch] = useState('');
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setModalOpenState(isOpen);
    return () => setModalOpenState(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setName(existingList?.name || '');
    setColor(existingList?.color || 'indigo');
    setSelectedIds(new Set(Array.isArray(existingList?.itemIds) ? existingList.itemIds.map(Number) : []));
    setSearch('');
    setShowSelectedOnly(false);
    setError('');
    setSaving(false);
  }, [isOpen, existingList]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return watchlist
      .filter((item) => {
        if (showSelectedOnly && !selectedIds.has(Number(item.media_item_id))) return false;
        if (!q) return true;
        return (
          item.title?.toLowerCase().includes(q) ||
          item.year?.toLowerCase().includes(q) ||
          item.owned_platform?.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aSel = selectedIds.has(Number(a.media_item_id)) ? 1 : 0;
        const bSel = selectedIds.has(Number(b.media_item_id)) ? 1 : 0;
        if (bSel !== aSel) return bSel - aSel;
        return (a.title || '').localeCompare(b.title || '');
      });
  }, [watchlist, search, showSelectedOnly, selectedIds]);

  if (!isOpen) return null;

  const toggleItem = (mediaItemId) => {
    const id = Number(mediaItemId);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter a list name.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({
        listId: existingList?.id || null,
        name: trimmed,
        color,
        mediaItemIds: Array.from(selectedIds),
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to save list.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClick = async () => {
    if (!existingList?.id || !onDelete) return;
    if (!window.confirm(`Delete the list "${existingList.name}"? (Titles will remain in your Watchlist.)`)) {
      return;
    }
    setSaving(true);
    try {
      await onDelete(existingList.id);
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to delete list.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
          <div className="flex items-center gap-2">
            <List className="w-4 h-4 text-indigo-500" />
            <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
              {existingList ? 'Edit List' : 'New List'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            {/* Name + Color */}
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  List Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Watch with Boyfriend, Play Next..."
                  maxLength={120}
                  autoFocus
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Badge Color
                </span>
                <div className="flex items-center gap-2">
                  {COLOR_KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setColor(key)}
                      aria-label={`Color ${key}`}
                      className={`w-6 h-6 rounded-full ${LIST_COLOR_STYLES[key].swatch} flex items-center justify-center transition-transform ${
                        color === key
                          ? 'ring-2 ring-offset-2 ring-slate-800 dark:ring-white dark:ring-offset-slate-900 scale-110'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      {color === key && <Check className="w-3.5 h-3.5 text-white" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Bulk-pick from Watchlist */}
            <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Pick from Watchlist ({selectedIds.size} selected)
                </span>
                <button
                  type="button"
                  onClick={() => setShowSelectedOnly((prev) => !prev)}
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border transition-colors ${
                    showSelectedOnly
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:text-slate-700'
                  }`}
                >
                  Selected only
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search your watchlist to add or remove titles..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                />
              </div>

              {filteredItems.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-4 text-center">
                  {watchlist.length === 0
                    ? 'Your watchlist is empty. You can add titles once the list is created.'
                    : 'No matching watchlist titles.'}
                </p>
              ) : (
                <div className="max-h-64 overflow-y-auto space-y-1 pr-1">
                  {filteredItems.map((item) => {
                    const id = Number(item.media_item_id);
                    const isSelected = selectedIds.has(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => toggleItem(id)}
                        className={`w-full flex items-center gap-2.5 p-2 rounded-xl border text-left transition-colors ${
                          isSelected
                            ? 'bg-indigo-50/80 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/50'
                            : 'bg-white dark:bg-slate-900 border-slate-200/70 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center flex-shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5" />}
                        </div>
                        {item.poster_url ? (
                          <img
                            src={item.poster_url}
                            alt={item.title}
                            className="w-7 h-10 object-cover rounded-md flex-shrink-0 bg-slate-200 dark:bg-slate-800"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-7 h-10 rounded-md bg-slate-200 dark:bg-slate-800 flex items-center justify-center flex-shrink-0 text-slate-400">
                            {item.media_type === 'game' ? (
                              <Gamepad2 className="w-3.5 h-3.5" />
                            ) : item.media_type === 'series' ? (
                              <Tv className="w-3.5 h-3.5" />
                            ) : (
                              <Film className="w-3.5 h-3.5" />
                            )}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                            {item.year && <span>{item.year}</span>}
                            <span className="uppercase text-[10px] font-bold">
                              {item.media_type === 'game' ? 'Game' : item.media_type === 'series' ? 'TV' : 'Movie'}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {error && (
              <div className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl px-3 py-2">
                {error}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex-shrink-0">
            {existingList && onDelete ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleDeleteClick}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete List
              </button>
            ) : (
              <div />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !name.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {existingList ? 'Save Changes' : 'Create List'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export default ListEditorModal;
