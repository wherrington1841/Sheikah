import React, { useState, useEffect } from 'react';
import {
  Users,
  Trash2,
  Plus,
  Loader2,
  AlertTriangle,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import Header from '../components/common/Header';

function FortniteFriendsApp() {
  const [friends, setFriends] = useState([]);
  const [newFriend, setNewFriend] = useState('');
  const [newNickname, setNewNickname] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [savingUsername, setSavingUsername] = useState(null);
  const [deletingUsername, setDeletingUsername] = useState(null);

  // Inline edit state: { [username]: draftNickname }
  const [editDrafts, setEditDrafts] = useState({});

  useEffect(() => {
    document.documentElement.classList.add('theme-research');
    fetchFriends();
    return () => {
      document.documentElement.classList.remove('theme-research');
    };
  }, []);

  const fetchFriends = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/fortnite-friends-api?action=getFortniteFriends');
      if (!res.ok) throw new Error('Failed to fetch Fortnite friends.');
      const data = await res.json();
      setFriends(data.friends || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const addFriend = async (e) => {
    e.preventDefault();
    const username = newFriend.trim();
    const nickname = newNickname.trim();
    if (!username) return;

    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/fortnite-friends-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'addFortniteFriend',
          username,
          nickname: nickname || null,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || data.error || 'Failed to add friend.');
      }
      setFriends(prev => [...prev, { username, nickname: nickname || null }]);
      setNewFriend('');
      setNewNickname('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (friend) => {
    setEditDrafts(prev => ({ ...prev, [friend.username]: friend.nickname ?? '' }));
  };

  const cancelEdit = (username) => {
    setEditDrafts(prev => {
      const next = { ...prev };
      delete next[username];
      return next;
    });
  };

  const saveEdit = async (friend) => {
    setSavingUsername(friend.username);
    try {
      const res = await fetch('/api/fortnite-friends-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updateFortniteFriend',
          username: friend.username,
          nickname: editDrafts[friend.username]?.trim() || null,
        }),
      });
      if (!res.ok) throw new Error('Failed to update nickname.');

      setFriends(prev =>
        prev.map(f =>
          f.username === friend.username
            ? { ...f, nickname: editDrafts[friend.username]?.trim() || null }
            : f
        )
      );
      cancelEdit(friend.username);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingUsername(null);
    }
  };

  const deleteFriend = async (username) => {
    if (!window.confirm(`Stop tracking stats for ${username}?`)) return;
    setDeletingUsername(username);
    setError(null);
    try {
      const res = await fetch('/api/fortnite-friends-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'deleteFortniteFriend', username }),
      });
      if (!res.ok) throw new Error('Failed to delete Fortnite friend.');
      setFriends(prev => prev.filter(f => f.username !== username));
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingUsername(null);
    }
  };

  return (
    <div className="bg-slate-50 text-slate-800 min-h-screen flex flex-col font-sans">

      {/* Header */}
      <Header
        title="Fortnite Friends"
        backTo="/journal"
        loading={loading}
      />

      <main className="max-w-md w-full mx-auto p-4 flex-1 md:px-6 pb-20">

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-red-700 text-sm mb-5 flex items-start space-x-2">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Add Friend Form */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm mb-6">
          <h2 className="text-sm font-semibold text-slate-800 uppercase tracking-wider mb-3">
            Add Player to Track
          </h2>
          <form onSubmit={addFriend} className="flex flex-col space-y-3">
            <div className="flex flex-col md:flex-row md:space-x-2 md:space-y-0 space-y-2">
              <input
                type="text"
                value={newFriend}
                onChange={(e) => setNewFriend(e.target.value)}
                placeholder="Fortnite Display Name"
                className="flex-1 p-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200"
                disabled={saving}
                required
              />
              <input
                type="text"
                value={newNickname}
                onChange={(e) => setNewNickname(e.target.value)}
                placeholder="Nickname (optional)"
                className="flex-1 p-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200"
                disabled={saving}
              />
            </div>
            <button
              type="submit"
              disabled={saving || !newFriend.trim()}
              className="w-full p-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center space-x-1"
              title="Add Friend"
            >
              {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-5 h-5" />}
              <span>Add Player</span>
            </button>
          </form>
        </section>

        {/* Friends List */}
        <section className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <div className="flex items-center space-x-2">
              <Users className="w-5 h-5 text-blue-600" />
              <h2 className="text-lg font-semibold text-slate-800 tracking-wide">
                Tracked Friends
              </h2>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              Stats for these players are checked periodically to correlate when they play in your matches.
            </p>
          </div>

          {loading ? (
            <div className="p-8 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            </div>
          ) : friends.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-sm">
              No friends added yet. Add a username above to start tracking them.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {friends.map((friend) => {
                const isDeleting = deletingUsername === friend.username;
                const isEditing = friend.username in editDrafts;
                const isSaving = savingUsername === friend.username;

                return (
                  <li key={friend.username} className="p-4 flex flex-col space-y-2">
                    {/* Username (fixed descriptor) */}
                    <p className="text-xs text-slate-400 truncate" title={friend.username}>
                      Fortnite Username: {friend.username}
                    </p>

                    {isEditing ? (
                      /* Edit Mode */
                      <div className="flex items-center space-x-2">
                        <input
                          type="text"
                          value={editDrafts[friend.username]}
                          onChange={(e) =>
                            setEditDrafts(prev => ({ ...prev, [friend.username]: e.target.value }))
                          }
                          placeholder="Nickname (leave blank to use username)"
                          className="flex-1 p-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveEdit(friend);
                            if (e.key === 'Escape') cancelEdit(friend.username);
                          }}
                        />
                        <button
                          onClick={() => saveEdit(friend)}
                          disabled={isSaving}
                          className="p-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors disabled:opacity-50"
                          title="Save"
                        >
                          {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => cancelEdit(friend.username)}
                          className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                          title="Cancel"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      /* Display Mode */
                      <div className="flex items-center justify-between">
                        <span className={`text-sm font-medium ${friend.nickname ? 'text-blue-600' : 'text-slate-400 italic'}`}>
                          {friend.nickname || 'No nickname set'}
                        </span>
                        <div className="flex items-center space-x-1">
                          <button
                            onClick={() => startEdit(friend)}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                            title="Edit nickname"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => deleteFriend(friend.username)}
                            disabled={isDeleting}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors disabled:opacity-50"
                            title="Stop Tracking"
                          >
                            {isDeleting ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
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

export default FortniteFriendsApp;
