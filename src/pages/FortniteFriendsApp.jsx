import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  Users,
  Trash2,
  Plus,
  Loader2,
  AlertTriangle,
  Pencil,
  Check,
  X,
} from 'lucide-react';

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
    fetchFriends();
  }, []);

  const fetchFriends = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/journal-api?action=getFortniteFriends');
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
      const res = await fetch('/journal-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'addFortniteFriend',
          username,
          nickname: nickname || null,
        }),
      });
      if (!res.ok) throw new Error('Failed to add Fortnite friend.');
      
      // Update local state if successful
      setFriends(prev => {
        const exists = prev.some(f => f.username.toLowerCase() === username.toLowerCase());
        if (exists) {
          return prev.map(f => f.username.toLowerCase() === username.toLowerCase() ? { ...f, nickname: nickname || null } : f);
        }
        return [...prev, { username, nickname: nickname || null }].sort((a, b) => a.username.localeCompare(b.username));
      });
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
    const draft = editDrafts[friend.username]?.trim();
    setSavingUsername(friend.username);
    setError(null);
    try {
      const res = await fetch('/journal-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updateFortniteFriend',
          username: friend.username,
          nickname: draft || null,
        }),
      });
      if (!res.ok) throw new Error('Failed to update nickname.');
      
      setFriends(prev =>
        prev.map(f =>
          f.username === friend.username
            ? { ...f, nickname: draft || null }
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
      const res = await fetch('/journal-api', {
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
    <div className="bg-sheikah-bg sheikah-pattern min-h-screen text-sheikah-text flex flex-col px-4 md:px-6 pt-0 pb-20">

      {/* Header */}
      <header className="sticky top-0 z-50 bg-sheikah-bg/95 backdrop-blur-md flex items-center justify-between border-b border-sheikah-border pb-3 mb-6 safe-top">
        <Link
          to="/journal"
          className="p-1 text-sheikah-accent hover:text-white transition-colors"
          aria-label="Back to Journal"
        >
          <ChevronLeft className="w-6 h-6" />
        </Link>
        <h1 className="text-lg md:text-2xl font-bold tracking-wider text-sheikah-accent text-glow text-center flex-1">
          Fortnite Friends
        </h1>
        <div className="w-8" />
      </header>

      <main className="max-w-md w-full mx-auto flex-1">

        {error && (
          <div className="bg-red-950/40 border border-red-500/50 rounded-lg p-3 text-red-300 text-sm mb-5 flex items-start space-x-2">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Add Friend Form */}
        <section className="bg-sheikah-card/90 border border-sheikah-border rounded-lg p-5 shadow-lg mb-6">
          <h2 className="text-sm font-semibold text-sheikah-accent uppercase tracking-wider mb-3">
            Add Player to Track
          </h2>
          <form onSubmit={addFriend} className="flex flex-col space-y-3">
            <div className="flex flex-col md:flex-row md:space-x-2 md:space-y-0 space-y-2">
              <input
                type="text"
                value={newFriend}
                onChange={(e) => setNewFriend(e.target.value)}
                placeholder="Fortnite Display Name"
                className="flex-1 p-2.5 bg-slate-900/60 border border-sheikah-border rounded-lg text-sm text-slate-200 focus:outline-none focus:border-sheikah-accent/80 focus:ring-1 focus:ring-sheikah-accent/40"
                disabled={saving}
                required
              />
              <input
                type="text"
                value={newNickname}
                onChange={(e) => setNewNickname(e.target.value)}
                placeholder="Nickname (optional)"
                className="flex-1 p-2.5 bg-slate-900/60 border border-sheikah-border rounded-lg text-sm text-slate-200 focus:outline-none focus:border-sheikah-accent/80 focus:ring-1 focus:ring-sheikah-accent/40"
                disabled={saving}
              />
            </div>
            <button
              type="submit"
              disabled={saving || !newFriend.trim()}
              className="w-full p-2.5 bg-sheikah-accent hover:bg-sheikah-accent-hover text-sheikah-bg font-bold rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center space-x-1"
              title="Add Friend"
            >
              {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-5 h-5" />}
              <span>Add Player</span>
            </button>
          </form>
        </section>

        {/* Friends List */}
        <section className="bg-sheikah-card/90 border border-sheikah-border rounded-lg shadow-lg overflow-hidden">
          <div className="p-5 border-b border-sheikah-border">
            <div className="flex items-center space-x-2">
              <Users className="w-5 h-5 text-sheikah-accent" />
              <h2 className="text-lg font-semibold text-sheikah-accent tracking-wide">
                Tracked Friends
              </h2>
            </div>
            <p className="text-sm text-slate-400 mt-1">
              Stats for these players are checked periodically to correlate when they play in your matches.
            </p>
          </div>

          {loading ? (
            <div className="p-8 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-sheikah-accent" />
            </div>
          ) : friends.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm">
              No friends added yet. Add a username above to start tracking them.
            </div>
          ) : (
            <ul className="divide-y divide-sheikah-border/50">
              {friends.map((friend) => {
                const isDeleting = deletingUsername === friend.username;
                const isEditing = friend.username in editDrafts;
                const isSaving = savingUsername === friend.username;

                return (
                  <li key={friend.username} className="p-4 flex flex-col space-y-2">
                    {/* Username (fixed descriptor) */}
                    <p className="text-xs text-slate-500 truncate" title={friend.username}>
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
                          className="flex-1 p-2 bg-slate-900/60 border border-sheikah-border rounded-lg text-sm text-slate-200 focus:outline-none focus:border-sheikah-accent/80 focus:ring-1 focus:ring-sheikah-accent/40"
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
                          className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition-colors"
                          title="Cancel"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      /* Display Mode */
                      <div className="flex items-center justify-between">
                        <span className={`text-sm font-medium ${friend.nickname ? 'text-sheikah-accent' : 'text-slate-500 italic'}`}>
                          {friend.nickname || 'No nickname set'}
                        </span>
                        <div className="flex items-center space-x-1">
                          <button
                            onClick={() => startEdit(friend)}
                            className="p-1.5 text-slate-400 hover:text-cyan-400 hover:bg-cyan-400/10 rounded transition-colors"
                            title="Edit nickname"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => deleteFriend(friend.username)}
                            disabled={isDeleting}
                            className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-400/10 rounded transition-colors disabled:opacity-50"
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
