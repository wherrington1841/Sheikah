import React, { useState, useEffect, useMemo } from 'react'
import {
  Gamepad2,
  Users,
  Trash2,
  Plus,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Pencil,
  Check,
  X,
  Clock,
  Trophy,
  Search,
} from 'lucide-react'

const SORT_OPTIONS = [
  { id: 'recent', label: 'Recent' },
  { id: 'games', label: 'Most Games' },
  { id: 'alpha', label: 'A–Z' },
]

const DEFAULT_SKIN_AVATAR_URL =
  'https://fortnite-api.com/images/cosmetics/br/cid_883_athena_commando_m_chonejonesy/smallicon.png'

function formatLastGame(timestamp) {
  if (!timestamp) return null
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return null

  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)
  const diffDays = Math.floor(diffMs / 86400000)

  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins}m ago`
  if (diffHours < 24) return `${diffHours}h ago`
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return `${diffDays}d ago`

  const sameYear = date.getFullYear() === now.getFullYear()
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
}

function getDisplayName(friend) {
  return friend.nickname || friend.username
}

export default function FortniteFriendsSection() {
  const [friends, setFriends] = useState([])
  const [newFriend, setNewFriend] = useState('')
  const [newNickname, setNewNickname] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statusMessage, setStatusMessage] = useState(null)
  const [saving, setSaving] = useState(false)
  const [savingUsername, setSavingUsername] = useState(null)
  const [deletingUsername, setDeletingUsername] = useState(null)
  const [sortBy, setSortBy] = useState('recent')

  // Inline edit state: { [username]: draftNickname }
  const [editDrafts, setEditDrafts] = useState({})

  // Skin picker modal state
  const [skinPickerFriend, setSkinPickerFriend] = useState(null)
  const [skinQuery, setSkinQuery] = useState('')
  const [skinResults, setSkinResults] = useState([])
  const [skinSearching, setSkinSearching] = useState(false)
  const [skinSearchError, setSkinSearchError] = useState(null)
  const [savingSkinUrl, setSavingSkinUrl] = useState(null)

  useEffect(() => {
    fetchFriends()
  }, [])

  // Debounced Fortnite skin search
  useEffect(() => {
    if (!skinPickerFriend) return

    const trimmed = skinQuery.trim()
    if (trimmed.length < 2) {
      setSkinResults([])
      setSkinSearchError(null)
      setSkinSearching(false)
      return
    }

    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setSkinSearching(true)
      setSkinSearchError(null)
      try {
        const res = await fetch(
          `/api/fortnite-friends-api?action=searchFortniteSkins&q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        )
        const data = await res.json()
        if (!res.ok) {
          throw new Error(data.error || 'Failed to search Fortnite skins.')
        }
        setSkinResults(data.skins || [])
      } catch (err) {
        if (err.name !== 'AbortError') {
          setSkinSearchError(err.message)
          setSkinResults([])
        }
      } finally {
        if (!controller.signal.aborted) {
          setSkinSearching(false)
        }
      }
    }, 300)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [skinQuery, skinPickerFriend])

  // Close skin picker on Escape
  useEffect(() => {
    if (!skinPickerFriend) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') closeSkinPicker()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [skinPickerFriend])

  const openSkinPicker = (friend) => {
    setSkinPickerFriend(friend)
    setSkinQuery('')
    setSkinResults([])
    setSkinSearchError(null)
    setSavingSkinUrl(null)
  }

  const closeSkinPicker = () => {
    setSkinPickerFriend(null)
    setSkinQuery('')
    setSkinResults([])
    setSkinSearchError(null)
    setSavingSkinUrl(null)
  }

  const selectSkin = async (avatarUrl) => {
    if (!skinPickerFriend) return
    const targetUsername = skinPickerFriend.username
    setSavingSkinUrl(avatarUrl || '__clear__')
    setSkinSearchError(null)
    try {
      const res = await fetch('/api/fortnite-friends-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updateFortniteFriend',
          username: targetUsername,
          avatar_url: avatarUrl,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to save skin.')

      const updatedFriend = data.friend || { ...skinPickerFriend, avatar_url: avatarUrl }
      setFriends((prev) =>
        prev.map((f) => (f.username === targetUsername ? updatedFriend : f))
      )
      closeSkinPicker()
    } catch (err) {
      setSkinSearchError(err.message)
    } finally {
      setSavingSkinUrl(null)
    }
  }

  const fetchFriends = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/fortnite-friends-api?action=getFortniteFriends')
      if (!res.ok) throw new Error('Failed to fetch Fortnite friends.')
      const data = await res.json()
      setFriends(data.friends || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const addFriend = async (e) => {
    e.preventDefault()
    const username = newFriend.trim()
    const nickname = newNickname.trim()
    if (!username) return

    setSaving(true)
    setError(null)
    setStatusMessage(null)
    try {
      const res = await fetch('/api/fortnite-friends-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'addFortniteFriend',
          username,
          nickname: nickname || null,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.message || data.error || 'Failed to add friend.')
      }

      const addedFriend = data.friend || {
        username,
        nickname: nickname || null,
        last_game_at: null,
        games_count: 0,
        has_baseline: Boolean(data.verified),
      }

      setFriends((prev) => {
        const exists = prev.some((f) => f.username === addedFriend.username)
        if (exists) {
          return prev.map((f) => (f.username === addedFriend.username ? addedFriend : f))
        }
        return [...prev, addedFriend]
      })

      setNewFriend('')
      setNewNickname('')
      setStatusMessage(
        data.verified
          ? `Verified & added ${addedFriend.username} — baseline initialized and tracking active.`
          : `Added ${addedFriend.username} to tracked friends.`
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const startEdit = (friend) => {
    setEditDrafts((prev) => ({ ...prev, [friend.username]: friend.nickname ?? '' }))
  }

  const cancelEdit = (username) => {
    setEditDrafts((prev) => {
      const next = { ...prev }
      delete next[username]
      return next
    })
  }

  const saveEdit = async (friend) => {
    setSavingUsername(friend.username)
    setError(null)
    try {
      const nextNickname = editDrafts[friend.username]?.trim() || null
      const res = await fetch('/api/fortnite-friends-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updateFortniteFriend',
          username: friend.username,
          nickname: nextNickname,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to update nickname.')

      const updatedFriend = data.friend || { ...friend, nickname: nextNickname }
      setFriends((prev) =>
        prev.map((f) => (f.username === friend.username ? updatedFriend : f))
      )
      cancelEdit(friend.username)
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingUsername(null)
    }
  }

  const deleteFriend = async (friend) => {
    const label = friend.nickname ? `${friend.nickname} (${friend.username})` : friend.username
    if (!window.confirm(`Stop tracking Fortnite stats for ${label}?`)) return

    setDeletingUsername(friend.username)
    setError(null)
    setStatusMessage(null)
    try {
      const res = await fetch('/api/fortnite-friends-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'deleteFortniteFriend', username: friend.username }),
      })
      if (!res.ok) throw new Error('Failed to remove Fortnite friend.')
      setFriends((prev) => prev.filter((f) => f.username !== friend.username))
    } catch (err) {
      setError(err.message)
    } finally {
      setDeletingUsername(null)
    }
  }

  const sortedFriends = useMemo(() => {
    const list = [...friends]
    const compareAlpha = (a, b) =>
      getDisplayName(a).localeCompare(getDisplayName(b), undefined, { sensitivity: 'base' })

    if (sortBy === 'alpha') {
      return list.sort(compareAlpha)
    }
    if (sortBy === 'games') {
      return list.sort((a, b) => {
        const diff = (b.games_count || 0) - (a.games_count || 0)
        if (diff !== 0) return diff
        const timeA = a.last_game_at ? new Date(a.last_game_at).getTime() : 0
        const timeB = b.last_game_at ? new Date(b.last_game_at).getTime() : 0
        if (timeB !== timeA) return timeB - timeA
        return compareAlpha(a, b)
      })
    }
    // Default: 'recent'
    return list.sort((a, b) => {
      const timeA = a.last_game_at ? new Date(a.last_game_at).getTime() : 0
      const timeB = b.last_game_at ? new Date(b.last_game_at).getTime() : 0
      if (timeB !== timeA) return timeB - timeA
      return compareAlpha(a, b)
    })
  }, [friends, sortBy])

  return (
    <div className="space-y-5">
      {/* Error Banner */}
      {error && (
        <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl p-4 flex items-start justify-between gap-3 text-red-700 dark:text-red-400">
          <div className="flex items-start space-x-2.5">
            <AlertCircle className="h-5 w-5 text-red-500 dark:text-red-400 flex-shrink-0 mt-0.5" />
            <span className="text-sm font-medium">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-red-400 hover:text-red-700 dark:hover:text-red-300 transition-colors"
            title="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Success Banner */}
      {statusMessage && (
        <div className="bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-xl p-4 flex items-start justify-between gap-3 text-emerald-800 dark:text-emerald-300">
          <div className="flex items-start space-x-2.5">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
            <span className="text-sm font-medium">{statusMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
            title="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Add Player Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-6 space-y-4">
        <div className="flex items-center space-x-3">
          <div className="bg-purple-50 dark:bg-purple-500/15 text-purple-600 dark:text-purple-400 p-2.5 rounded-xl border border-purple-200 dark:border-purple-500/30 shrink-0">
            <Gamepad2 className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Add Player to Track</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Verified against Fortnite API to correlate matches automatically
            </p>
          </div>
        </div>

        <form onSubmit={addFriend} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={newFriend}
            onChange={(e) => setNewFriend(e.target.value)}
            placeholder="Epic Display Name"
            className="flex-1 px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-100 dark:focus:ring-purple-500/30 transition-all"
            disabled={saving}
            required
          />
          <input
            type="text"
            value={newNickname}
            onChange={(e) => setNewNickname(e.target.value)}
            placeholder="Nickname (optional)"
            className="flex-1 px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-100 dark:focus:ring-purple-500/30 transition-all"
            disabled={saving}
          />
          <button
            type="submit"
            disabled={saving || !newFriend.trim()}
            className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-semibold text-sm rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center space-x-1.5 shadow-sm shadow-purple-200 dark:shadow-none shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Verifying...</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </>
            )}
          </button>
        </form>
      </section>

      {/* Tracked Friends List Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-5 sm:px-6 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-2.5">
            <Users className="w-5 h-5 text-purple-600 dark:text-purple-400 shrink-0" />
            <h2 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100">
              Tracked Friends
            </h2>
            {!loading && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-500/30">
                {friends.length}
              </span>
            )}
          </div>

          {!loading && friends.length > 1 && (
            <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl self-start sm:self-auto">
              {SORT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortBy(opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    sortBy === opt.id
                      ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <div className="p-10 flex items-center justify-center space-x-2 text-slate-500 dark:text-slate-400 text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-purple-600 dark:text-purple-400" />
            <span>Loading tracked friends...</span>
          </div>
        ) : friends.length === 0 ? (
          <div className="p-10 text-center text-slate-500 dark:text-slate-400 text-sm">
            No friends tracked yet. Add an Epic display name above to start correlating matches.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {sortedFriends.map((friend) => {
              const isDeleting = deletingUsername === friend.username
              const isEditing = friend.username in editDrafts
              const isSaving = savingUsername === friend.username
              const displayName = getDisplayName(friend)
              const lastGameLabel = formatLastGame(friend.last_game_at)
              const gamesCount = friend.games_count || 0

              return (
                <li
                  key={friend.username}
                  className="px-5 sm:px-6 py-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                >
                  {isEditing ? (
                    <div className="space-y-2">
                      <div className="text-xs text-slate-400 dark:text-slate-500">
                        Editing nickname for <span className="font-medium text-slate-600 dark:text-slate-300">{friend.username}</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <input
                          type="text"
                          value={editDrafts[friend.username]}
                          onChange={(e) =>
                            setEditDrafts((prev) => ({
                              ...prev,
                              [friend.username]: e.target.value,
                            }))
                          }
                          placeholder="Nickname (leave blank to use Epic name)"
                          className="flex-1 px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-100 dark:focus:ring-purple-500/30"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveEdit(friend)
                            if (e.key === 'Escape') cancelEdit(friend.username)
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => saveEdit(friend)}
                          disabled={isSaving}
                          className="p-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
                          title="Save"
                        >
                          {isSaving ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Check className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => cancelEdit(friend.username)}
                          className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                          title="Cancel"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center space-x-3.5 min-w-0 flex-1">
                        {/* Clickable Avatar (Custom Skin or Default Jonesy) */}
                        <button
                          type="button"
                          onClick={() => openSkinPicker(friend)}
                          title="Choose Fortnite skin icon"
                          className="group relative w-14 h-14 rounded-xl bg-purple-50 dark:bg-purple-500/15 border border-purple-100 dark:border-purple-500/30 flex items-center justify-center shrink-0 overflow-hidden hover:ring-2 hover:ring-purple-400 transition-all cursor-pointer"
                        >
                          <img
                            src={friend.avatar_url || DEFAULT_SKIN_AVATAR_URL}
                            alt={displayName}
                            className="w-full h-full object-cover"
                          />
                        </button>

                        {/* Player Info & Match Activity */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
                            <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                              {displayName}
                            </span>
                            {friend.nickname && (
                              <span
                                className="text-xs text-slate-400 dark:text-slate-500 font-mono truncate"
                                title={`Epic Display Name: ${friend.username}`}
                              >
                                {friend.username}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center flex-wrap gap-x-2.5 gap-y-0.5 mt-1 text-xs text-slate-500 dark:text-slate-400">
                            <span
                              className="inline-flex items-center space-x-1"
                              title={
                                friend.last_game_at
                                  ? `Last recorded game: ${new Date(friend.last_game_at).toLocaleString()}`
                                  : 'No recorded games together yet'
                              }
                            >
                              <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                              <span className={lastGameLabel ? 'text-slate-600 dark:text-slate-300' : 'text-slate-400 dark:text-slate-500'}>
                                {lastGameLabel ? `Last played together ${lastGameLabel}` : 'No games together yet'}
                              </span>
                            </span>

                            {gamesCount > 0 && (
                              <span className="inline-flex items-center space-x-1 text-slate-500 dark:text-slate-400">
                                <span className="text-slate-300 dark:text-slate-600">•</span>
                                <Trophy className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0" />
                                <span>
                                  {gamesCount} {gamesCount === 1 ? 'game' : 'games'} together
                                </span>
                              </span>
                            )}

                            {!friend.has_baseline && (
                              <span className="inline-flex items-center space-x-1 text-amber-600 dark:text-amber-400 font-medium">
                                <span className="text-slate-300 dark:text-slate-600">•</span>
                                <span>Pending sync</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Row Actions */}
                      <div className="flex items-center space-x-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(friend)}
                          className="p-2 text-slate-400 hover:text-purple-600 dark:hover:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-500/15 rounded-lg transition-colors cursor-pointer"
                          title="Edit nickname"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteFriend(friend)}
                          disabled={isDeleting}
                          className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                          title="Stop tracking"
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
              )
            })}
          </ul>
        )}
      </section>

      {/* Fortnite Skin Picker Modal */}
      {skinPickerFriend && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={closeSkinPicker}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl w-full max-w-md max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 truncate">
                  Choose Skin for {getDisplayName(skinPickerFriend)}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Search any Fortnite outfit to set as their icon
                </p>
              </div>
              <button
                type="button"
                onClick={closeSkinPicker}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Input */}
            <div className="p-4 border-b border-slate-100 dark:border-slate-800">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={skinQuery}
                  onChange={(e) => setSkinQuery(e.target.value)}
                  placeholder="Search skins (e.g. Peely, Fishstick, Jonesy)..."
                  className="w-full pl-10 pr-9 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-100 dark:focus:ring-purple-500/30 transition-all"
                  autoFocus
                />
                {skinQuery && (
                  <button
                    type="button"
                    onClick={() => setSkinQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Results Grid */}
            <div className="p-4 overflow-y-auto flex-1 min-h-[220px]">
              {skinSearchError && (
                <div className="mb-3 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl p-3 text-xs text-red-700 dark:text-red-400 flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 text-red-500 dark:text-red-400 shrink-0" />
                  <span>{skinSearchError}</span>
                </div>
              )}

              {skinSearching ? (
                <div className="h-44 flex items-center justify-center space-x-2 text-slate-500 dark:text-slate-400 text-sm">
                  <Loader2 className="w-5 h-5 animate-spin text-purple-600 dark:text-purple-400" />
                  <span>Searching outfits...</span>
                </div>
              ) : skinQuery.trim().length < 2 ? (
                <div className="h-44 flex flex-col items-center justify-center text-center text-slate-400 dark:text-slate-500 text-sm px-4">
                  <Gamepad2 className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
                  <p>Type at least 2 characters to search Fortnite skins.</p>
                </div>
              ) : skinResults.length === 0 ? (
                <div className="h-44 flex items-center justify-center text-slate-400 dark:text-slate-500 text-sm">
                  No outfits found for &ldquo;{skinQuery.trim()}&rdquo;.
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                  {skinResults.map((skin) => {
                    const isSelected = skinPickerFriend.avatar_url === skin.icon
                    const isSavingThis = savingSkinUrl === skin.icon
                    return (
                      <button
                        key={skin.id}
                        type="button"
                        disabled={Boolean(savingSkinUrl)}
                        onClick={() => selectSkin(skin.icon)}
                        className={`group flex flex-col items-center p-2 rounded-xl border text-center transition-all cursor-pointer disabled:opacity-50 ${
                          isSelected
                            ? 'bg-purple-50 dark:bg-purple-500/20 border-purple-400 dark:border-purple-500 ring-2 ring-purple-200 dark:ring-purple-500/30'
                            : 'bg-slate-50/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:bg-purple-50/50 dark:hover:bg-purple-500/15 hover:border-purple-300 dark:hover:border-purple-500/50'
                        }`}
                        title={skin.name}
                      >
                        <div className="relative w-16 h-16 rounded-lg bg-slate-200/70 dark:bg-slate-700/70 overflow-hidden mb-1.5 flex items-center justify-center">
                          <img
                            src={skin.icon}
                            alt={skin.name}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          {isSavingThis && (
                            <div className="absolute inset-0 bg-white/75 dark:bg-slate-900/75 flex items-center justify-center">
                              <Loader2 className="w-4 h-4 animate-spin text-purple-600 dark:text-purple-400" />
                            </div>
                          )}
                        </div>
                        <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 leading-tight line-clamp-2 w-full">
                          {skin.name}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Modal Footer (Remove current skin) */}
            {skinPickerFriend.avatar_url && (
              <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex items-center justify-between">
                <div className="flex items-center space-x-2 min-w-0">
                  <img
                    src={skinPickerFriend.avatar_url}
                    alt="Current skin"
                    className="w-7 h-7 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                  />
                  <span className="text-xs text-slate-500 dark:text-slate-400">Current icon</span>
                </div>
                <button
                  type="button"
                  disabled={Boolean(savingSkinUrl)}
                  onClick={() => selectSkin(null)}
                  className="px-3 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg transition-colors disabled:opacity-50 cursor-pointer flex items-center space-x-1"
                >
                  {savingSkinUrl === '__clear__' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>Reset to Default</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
