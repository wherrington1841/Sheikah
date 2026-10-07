import React, { useState } from 'react'
import {
  Music,
  RefreshCw,
  CheckCircle2,
  AlertCircle
} from 'lucide-react'

export default function SpotifySyncSection() {
  const [spotifyLoading, setSpotifyLoading] = useState(false)
  const [spotifySuccess, setSpotifySuccess] = useState(false)
  const [spotifyError, setSpotifyError] = useState(null)

  const handleSpotifySync = async () => {
    setSpotifyLoading(true)
    setSpotifyError(null)
    setSpotifySuccess(false)
    try {
      const res = await fetch('/control-api?action=syncSpotifyPlaylist', {
        method: 'POST'
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.message || data.error || 'Failed to sync Spotify playlist.')
      }
      setSpotifySuccess(true)
      setTimeout(() => setSpotifySuccess(false), 5000)
    } catch (err) {
      console.error(err)
      setSpotifyError(err.message || 'An error occurred during synchronization.')
    } finally {
      setSpotifyLoading(false)
    }
  }

  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-4">
      <div className="flex items-start justify-between">
        <div className="flex items-center space-x-3">
          <div className="bg-emerald-50 text-emerald-600 p-2.5 rounded-xl">
            <Music className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-800">Spotify Playlist Sync</h2>
            <p className="text-xs text-slate-500">Manage recently liked tracks</p>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-100 pt-4 text-sm text-slate-600 space-y-2">
        <p>
          Syncs your 100 most recently liked songs on Spotify into a designated <span className="text-emerald-600 font-semibold">"Recently Liked Songs"</span> playlist. If the playlist already exists, it will be automatically overwritten.
        </p>
      </div>

      {spotifySuccess && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center space-x-2 text-emerald-800 text-sm">
          <CheckCircle2 className="h-4 w-4 text-emerald-500 flex-shrink-0" />
          <span>Spotify playlist synced successfully!</span>
        </div>
      )}

      {spotifyError && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-center space-x-2 text-red-800 text-sm">
          <AlertCircle className="h-4 w-4 text-red-500 flex-shrink-0" />
          <span>{spotifyError}</span>
        </div>
      )}

      <div className="pt-2">
        <button
          onClick={handleSpotifySync}
          disabled={spotifyLoading}
          className="w-full sm:w-auto px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl disabled:opacity-50 transition-colors font-semibold text-sm flex items-center justify-center space-x-2 shadow-sm shadow-emerald-200"
        >
          {spotifyLoading ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          <span>Sync Spotify Playlist</span>
        </button>
      </div>
    </section>
  )
}
