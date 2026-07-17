import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Book,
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
  const [newWord, setNewWord] = useState('');
  const [newDefinition, setNewDefinition] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  // Inline edit state: { [word]: draftDefinition }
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
    const definition = newDefinition.trim();
    if (!word) return;

    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/journal-dictionary-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'saveJournalDictionaryEntry',
          word,
          definition,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || data.error || 'Failed to add dictionary entry.');
      }
      setNewWord('');
      setNewDefinition('');
      await fetchDictionary();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (entry) => {
    setEditDrafts(prev => ({ ...prev, [entry.word]: entry.definition ?? '' }));
  };

  const cancelEdit = (word) => {
    setEditDrafts(prev => {
      const next = { ...prev };
      delete next[word];
      return next;
    });
  };

  const saveEdit = async (word) => {
    const definition = editDrafts[word] || '';
    setSavingWord(word);
    try {
      const res = await fetch('/api/journal-dictionary-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'saveJournalDictionaryEntry',
          word,
          definition,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || data.error || 'Failed to update entry.');
      }
      cancelEdit(word);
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

  return (
    <div className="bg-slate-50 text-slate-800 min-h-screen flex flex-col font-sans">
      <Header
        title="Journal Dictionary"
        backTo="/journal"
        loading={loading}
      />

      <main className="max-w-2xl w-full mx-auto p-4 flex-1 md:px-6 pb-20">
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-red-700 text-sm mb-5 flex items-start space-x-2">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Add Entry Card */}
        <section className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden mb-6 p-5">
          <h3 className="text-sm font-bold text-slate-700 mb-3 flex items-center uppercase tracking-wider">
            <Plus className="w-4 h-4 mr-1 text-blue-600" />
            Add New Word / Phrase
          </h3>
          <form onSubmit={addEntry} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Word or Phrase
                </label>
                <input
                  type="text"
                  value={newWord}
                  onChange={(e) => setNewWord(e.target.value)}
                  placeholder="e.g. Jonathon"
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-base md:text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Definition/Description (optional)
                </label>
                <input
                  type="text"
                  value={newDefinition}
                  onChange={(e) => setNewDefinition(e.target.value)}
                  placeholder="e.g. my partner and roommate"
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-base md:text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                />
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving || !newWord.trim()}
                className="flex items-center space-x-1.5 py-2 px-4 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-lg text-sm font-semibold shadow-sm transition-all cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                <span>Add Word</span>
              </button>
            </div>
          </form>
        </section>

        {/* List Entries */}
        <section className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <div className="flex items-center space-x-2">
              <Book className="w-5 h-5 text-blue-600" />
              <h2 className="text-lg font-semibold text-slate-800 tracking-wide">
                Vocabulary Dictionary
              </h2>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              These terms are fed directly to Gemini during transcription to ensure proper spellings and definitions.
            </p>
          </div>

          {loading ? (
            <div className="p-8 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            </div>
          ) : entries.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-sm">
              No dictionary entries saved yet. Add terms above to get started.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {entries.map((entry) => {
                const isEditing = entry.word in editDrafts;
                const isSavingThis = savingWord === entry.word;
                const isDeletingThis = deletingWord === entry.word;

                return (
                  <li key={entry.word} className="p-4 flex flex-col space-y-2 hover:bg-slate-50/30 transition-colors">
                    <p className="text-sm font-bold text-slate-800">{entry.word}</p>

                    {isEditing ? (
                      <div className="flex items-center space-x-2">
                        <input
                          type="text"
                          value={editDrafts[entry.word]}
                          onChange={(e) =>
                            setEditDrafts(prev => ({ ...prev, [entry.word]: e.target.value }))
                          }
                          placeholder="Definition/Description (leave blank if none)"
                          className="flex-1 p-2 bg-white border border-slate-200 rounded-lg text-base md:text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveEdit(entry.word);
                            if (e.key === 'Escape') cancelEdit(entry.word);
                          }}
                        />
                        <button
                          onClick={() => saveEdit(entry.word)}
                          disabled={isSavingThis}
                          className="p-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                          title="Save"
                        >
                          {isSavingThis ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => cancelEdit(entry.word)}
                          className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                          title="Cancel"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <p className="text-xs text-slate-500 italic truncate pr-4">
                          {entry.definition ? entry.definition : 'No definition provided'}
                        </p>
                        <div className="flex items-center space-x-2 flex-shrink-0">
                          <button
                            onClick={() => startEdit(entry)}
                            className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            title="Edit definition"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => deleteEntry(entry.word)}
                            disabled={isDeletingThis}
                            className="p-2 text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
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
