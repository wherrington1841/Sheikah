import React, { useState, useEffect } from 'react';
import {
  Book,
  ArrowRight,
  Replace,
  Pencil,
  Trash2,
  Check,
  X,
  Plus,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import Header from '../components/common/Header';

function JournalDictionaryApp() {
  const [entries, setEntries] = useState([]);
  const [newEntryType, setNewEntryType] = useState('replacement');
  const [newWord, setNewWord] = useState('');
  const [newReplacement, setNewReplacement] = useState('');
  const [newDefinition, setNewDefinition] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  // Inline edit state: { [word]: draftValue } (replacement for replacement entries, definition for vocabulary entries)
  const [editDrafts, setEditDrafts] = useState({});
  const [savingWord, setSavingWord] = useState(null);
  const [deletingWord, setDeletingWord] = useState(null);

  useEffect(() => {
    document.documentElement.classList.add('theme-research');
    fetchDictionary();
    return () => {
      document.documentElement.classList.remove('theme-research');
    };
  }, []);

  const fetchDictionary = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/journal-dictionary-api?action=getJournalDictionary');
      if (!res.ok) throw new Error('Failed to fetch dictionary entries.');
      const data = await res.json();
      setEntries(data.entries || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const addEntry = async (e) => {
    e.preventDefault();
    const word = newWord.trim();
    const replacement = newReplacement.trim();
    const definition = newDefinition.trim();
    if (!word) return;
    if (newEntryType === 'replacement' && !replacement) return;

    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/journal-dictionary-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'saveJournalDictionaryEntry',
          entry_type: newEntryType,
          word,
          replacement: newEntryType === 'replacement' ? replacement : '',
          definition: newEntryType === 'vocabulary' ? definition : '',
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || data.error || 'Failed to add dictionary entry.');
      }
      setNewWord('');
      setNewReplacement('');
      setNewDefinition('');
      await fetchDictionary();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (entry) => {
    const initialValue = entry.entry_type === 'replacement'
      ? (entry.replacement ?? '')
      : (entry.definition ?? '');
    setEditDrafts(prev => ({ ...prev, [entry.word]: initialValue }));
  };

  const cancelEdit = (word) => {
    setEditDrafts(prev => {
      const next = { ...prev };
      delete next[word];
      return next;
    });
  };

  const saveEdit = async (entry) => {
    const draftValue = (editDrafts[entry.word] || '').trim();
    const isReplacement = entry.entry_type === 'replacement';
    if (isReplacement && !draftValue) return;

    setSavingWord(entry.word);
    try {
      const res = await fetch('/api/journal-dictionary-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'saveJournalDictionaryEntry',
          entry_type: isReplacement ? 'replacement' : 'vocabulary',
          word: entry.word,
          replacement: isReplacement ? draftValue : '',
          definition: isReplacement ? '' : draftValue,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || data.error || 'Failed to update entry.');
      }
      cancelEdit(entry.word);
      await fetchDictionary();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingWord(null);
    }
  };

  const deleteEntry = async (word) => {
    if (!window.confirm(`Delete "${word}" from dictionary?`)) return;
    setDeletingWord(word);
    try {
      const res = await fetch('/api/journal-dictionary-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'deleteJournalDictionaryEntry',
          word,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || data.error || 'Failed to delete entry.');
      }
      await fetchDictionary();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingWord(null);
    }
  };

  const replacementEntries = entries.filter(e => e.entry_type === 'replacement');
  const vocabularyEntries = entries.filter(e => e.entry_type !== 'replacement');
  const canSubmit = newEntryType === 'replacement'
    ? Boolean(newWord.trim() && newReplacement.trim())
    : Boolean(newWord.trim());

  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 min-h-screen flex flex-col font-sans">
      <Header
        title="Journal Dictionary"
        backTo="/journal"
        loading={loading}
      />

      <main className="max-w-2xl w-full mx-auto p-4 flex-1 md:px-6 pb-20 space-y-6">
        {error && (
          <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl p-3 text-red-700 dark:text-red-400 text-sm flex items-start space-x-2">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Add Entry Card */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden p-5">
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200 mb-3 flex items-center uppercase tracking-wider">
            <Plus className="w-4 h-4 mr-1 text-blue-600 dark:text-blue-400" />
            Add Dictionary Entry
          </h3>

          {/* Entry Type Toggle */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg mb-4">
            <button
              type="button"
              onClick={() => setNewEntryType('replacement')}
              className={`flex items-center justify-center space-x-1.5 py-2 px-3 rounded-md text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                newEntryType === 'replacement'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Replace className="w-4 h-4" />
              <span>Spelling Replacement</span>
            </button>
            <button
              type="button"
              onClick={() => setNewEntryType('vocabulary')}
              className={`flex items-center justify-center space-x-1.5 py-2 px-3 rounded-md text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                newEntryType === 'vocabulary'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Book className="w-4 h-4" />
              <span>Vocabulary Term</span>
            </button>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            {newEntryType === 'replacement'
              ? 'Programmatically replaces one word or phrase with another after transcription (not sent to Gemini).'
              : 'Sent to Gemini during transcription to help it recognize uncommon names, acronyms, or phrases.'}
          </p>

          <form onSubmit={addEntry} className="space-y-4">
            {newEntryType === 'replacement' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                    Find (Transcribed As)
                  </label>
                  <input
                    type="text"
                    value={newWord}
                    onChange={(e) => setNewWord(e.target.value)}
                    placeholder="e.g. Jonathan"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 rounded-lg px-3 py-2 text-base md:text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                    Replace With
                  </label>
                  <input
                    type="text"
                    value={newReplacement}
                    onChange={(e) => setNewReplacement(e.target.value)}
                    placeholder="e.g. Jonathon"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 rounded-lg px-3 py-2 text-base md:text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                    required
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                    Word or Phrase
                  </label>
                  <input
                    type="text"
                    value={newWord}
                    onChange={(e) => setNewWord(e.target.value)}
                    placeholder="e.g. SMRTS"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 rounded-lg px-3 py-2 text-base md:text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                    Definition/Description (optional)
                  </label>
                  <input
                    type="text"
                    value={newDefinition}
                    onChange={(e) => setNewDefinition(e.target.value)}
                    placeholder="e.g. name of a project or person"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 rounded-lg px-3 py-2 text-base md:text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                  />
                </div>
              </div>
            )}
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving || !canSubmit}
                className="flex items-center space-x-1.5 py-2 px-4 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-500 text-white rounded-lg text-sm font-semibold shadow-sm transition-all cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                <span>{newEntryType === 'replacement' ? 'Add Replacement' : 'Add Term'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Spelling Replacements List */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center space-x-2">
              <Replace className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100 tracking-wide">
                Spelling Replacements
              </h2>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Applied automatically after transcription — never sent to Gemini.
            </p>
          </div>

          {loading ? (
            <div className="p-8 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-blue-400" />
            </div>
          ) : replacementEntries.length === 0 ? (
            <div className="p-8 text-center text-slate-500 dark:text-slate-400 text-sm">
              No spelling replacements yet. Add one above (e.g. Jonathan &rarr; Jonathon).
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {replacementEntries.map((entry) => {
                const isEditing = entry.word in editDrafts;
                const isSavingThis = savingWord === entry.word;
                const isDeletingThis = deletingWord === entry.word;

                return (
                  <li key={entry.word} className="p-4 flex flex-col space-y-2 hover:bg-slate-50/30 dark:hover:bg-slate-800/40 transition-colors">
                    {isEditing ? (
                      <div className="flex items-center space-x-2">
                        <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 flex-shrink-0">{entry.word}</span>
                        <ArrowRight className="w-4 h-4 text-slate-400 dark:text-slate-500 flex-shrink-0" />
                        <input
                          type="text"
                          value={editDrafts[entry.word]}
                          onChange={(e) =>
                            setEditDrafts(prev => ({ ...prev, [entry.word]: e.target.value }))
                          }
                          placeholder="Replacement word/phrase"
                          className="flex-1 p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-base md:text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveEdit(entry);
                            if (e.key === 'Escape') cancelEdit(entry.word);
                          }}
                        />
                        <button
                          onClick={() => saveEdit(entry)}
                          disabled={isSavingThis || !(editDrafts[entry.word] || '').trim()}
                          className="p-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                          title="Save"
                        >
                          {isSavingThis ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => cancelEdit(entry.word)}
                          className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                          title="Cancel"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2 min-w-0 pr-4">
                          <span className="text-sm text-slate-500 dark:text-slate-400 line-through truncate">{entry.word}</span>
                          <ArrowRight className="w-4 h-4 text-slate-400 dark:text-slate-500 flex-shrink-0" />
                          <span className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{entry.replacement}</span>
                        </div>
                        <div className="flex items-center space-x-2 flex-shrink-0">
                          <button
                            onClick={() => startEdit(entry)}
                            className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                            title="Edit replacement"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => deleteEntry(entry.word)}
                            disabled={isDeletingThis}
                            className="p-2 text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-500/15 rounded-lg transition-colors cursor-pointer"
                            title="Delete"
                          >
                            {isDeletingThis ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Vocabulary Terms List */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center space-x-2">
              <Book className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100 tracking-wide">
                Vocabulary Terms
              </h2>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Sent to Gemini during transcription to help recognize uncommon names, acronyms, or phrases.
            </p>
          </div>

          {loading ? (
            <div className="p-8 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-blue-400" />
            </div>
          ) : vocabularyEntries.length === 0 ? (
            <div className="p-8 text-center text-slate-500 dark:text-slate-400 text-sm">
              No vocabulary terms saved yet.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {vocabularyEntries.map((entry) => {
                const isEditing = entry.word in editDrafts;
                const isSavingThis = savingWord === entry.word;
                const isDeletingThis = deletingWord === entry.word;

                return (
                  <li key={entry.word} className="p-4 flex flex-col space-y-2 hover:bg-slate-50/30 dark:hover:bg-slate-800/40 transition-colors">
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{entry.word}</p>

                    {isEditing ? (
                      <div className="flex items-center space-x-2">
                        <input
                          type="text"
                          value={editDrafts[entry.word]}
                          onChange={(e) =>
                            setEditDrafts(prev => ({ ...prev, [entry.word]: e.target.value }))
                          }
                          placeholder="Definition/Description (leave blank if none)"
                          className="flex-1 p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-base md:text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveEdit(entry);
                            if (e.key === 'Escape') cancelEdit(entry.word);
                          }}
                        />
                        <button
                          onClick={() => saveEdit(entry)}
                          disabled={isSavingThis}
                          className="p-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                          title="Save"
                        >
                          {isSavingThis ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => cancelEdit(entry.word)}
                          className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                          title="Cancel"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <p className="text-xs text-slate-500 dark:text-slate-400 italic truncate pr-4">
                          {entry.definition ? entry.definition : 'No definition provided'}
                        </p>
                        <div className="flex items-center space-x-2 flex-shrink-0">
                          <button
                            onClick={() => startEdit(entry)}
                            className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                            title="Edit definition"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => deleteEntry(entry.word)}
                            disabled={isDeletingThis}
                            className="p-2 text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-500/15 rounded-lg transition-colors cursor-pointer"
                            title="Delete"
                          >
                            {isDeletingThis ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}

export default JournalDictionaryApp;
