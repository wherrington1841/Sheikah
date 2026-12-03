import React, { useState, useEffect } from 'react'
import {
  Music,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Clock,
  ListMusic
} from 'lucide-react'

function formatDuration(ms) {
  if (!ms) return ''
  const minutes = Math.floor(ms / 60000)
  const seconds = Math.floor((ms % 60000) / 1000)
  return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`
}

export default function SpotifySyncSection() {
  const [spotifyLoading, setSpotifyLoading] = useState(false)
  const [spotifyError, setSpotifyError] = useState(null)

  const [playlistData, setPlaylistData] = useState(null)
  const [playlistLoading, setPlaylistLoading] = useState(true)
  const [playlistError, setPlaylistError] = useState(null)

  const playlistId = '6NfnbPT0mXq9nhK4qpdX3H'
  const playlistUrl = `https://open.spotify.com/playlist/${playlistId}`

  const fetchPlaylistDetails = async () => {
    setPlaylistLoading(true)
    setPlaylistError(null)
    try {
      const res = await fetch('/control-api?action=getSpotifyPlaylistPreview')
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load playlist details.')
      }
      setPlaylistData(data)
    } catch (err) {
      console.error(err)
      setPlaylistError(err.message || 'Failed to load playlist details.')
    } finally {
      setPlaylistLoading(false)
    }
  }

  useEffect(() => {
    fetchPlaylistDetails()
  }, [])

  const handleSpotifySync = async () => {
    setSpotifyLoading(true)
    setSpotifyError(null)
    try {
      const res = await fetch('/control-api?action=syncSpotifyPlaylist', {
        method: 'POST'
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.message || data.error || 'Failed to sync Spotify playlist.')
      }
      // Refresh playlist preview after successful sync
      fetchPlaylistDetails()
    } catch (err) {
      console.error(err)
      setSpotifyError(err.message || 'An error occurred during synchronization.')
    } finally {
      setSpotifyLoading(false)
    }
  }

  const coverImage = playlistData?.images?.[0]?.url

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center space-x-3 min-w-0">
          <div className="bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-500/30 shrink-0">
            <Music className="h-6 w-6" />
          </div>
          <h2 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100 leading-tight">Spotify Playlist Sync</h2>
        </div>
        {playlistData && !playlistData.isUpToDate && (
          <div className="shrink-0">
            <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-semibold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30 whitespace-nowrap shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              <span>Update Available</span>
            </span>
          </div>
        )}
      </div>

      <div className="text-sm text-slate-600 dark:text-slate-300">
        <p>
          Syncs your 100 most recently liked songs on Spotify into your designated playlist, replacing its items.
        </p>
      </div>

      {spotifyError && (
        <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl p-3 flex items-center space-x-2 text-red-800 dark:text-red-400 text-sm">
          <AlertCircle className="h-4 w-4 text-red-500 dark:text-red-400 flex-shrink-0" />
          <span>{spotifyError}</span>
        </div>
      )}

      {/* Playlist Card & Top 10 Preview */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/60 dark:bg-slate-900/60 overflow-hidden">
        {playlistLoading ? (
          <div className="p-8 flex items-center justify-center space-x-2 text-slate-500 dark:text-slate-400 text-sm">
            <RefreshCw className="h-4 w-4 animate-spin text-emerald-600 dark:text-emerald-400" />
            <span>Loading playlist preview...</span>
          </div>
        ) : playlistError ? (
          <div className="p-4 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 flex items-center justify-between">
            <span>Unable to load playlist preview: {playlistError}</span>
            <button
              onClick={fetchPlaylistDetails}
              className="text-amber-800 dark:text-amber-300 font-medium underline ml-2"
            >
              Retry
            </button>
          </div>
        ) : (
          <div>
            {/* Playlist Header */}
            <div className="p-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center space-x-4">
              {coverImage ? (
                <img
                  src={coverImage}
                  alt={playlistData?.name || 'Playlist cover'}
                  className="w-16 h-16 rounded-lg object-cover shadow-sm border border-slate-100 dark:border-slate-800 flex-shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-lg bg-emerald-100 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
                  <ListMusic className="h-8 w-8" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <a
                  href={playlistUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-slate-800 dark:text-slate-100 hover:text-emerald-600 dark:hover:text-emerald-400 text-base flex items-center space-x-1.5 truncate group"
                >
                  <span className="truncate">{playlistData?.name || 'Recently Liked Songs'}</span>
                  <ExternalLink className="h-3.5 w-3.5 text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 flex-shrink-0" />
                </a>
                {playlistData?.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {playlistData.description}
                  </p>
                )}
                <div className="flex items-center space-x-3 mt-2 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                  <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
                    {playlistData?.totalTracks ?? 0} in playlist
                  </span>
                  {playlistData?.totalLikedTracks > 0 && (
                    <span className="text-slate-400 dark:text-slate-500">
                      • {playlistData.totalLikedTracks} total liked songs
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Tracks List (First 3 ... Last 3) */}
            {((playlistData?.firstTracks && playlistData.firstTracks.length > 0) ||
              (playlistData?.lastTracks && playlistData.lastTracks.length > 0)) ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {/* First 3 Tracks */}
                {(playlistData.firstTracks || []).map((track) => (
                  <div
                    key={track.id || track.index}
                    className="flex items-center justify-between px-4 py-2.5 hover:bg-white/80 dark:hover:bg-slate-800/60 transition-colors text-sm"
                  >
                    <div className="flex items-center space-x-3 min-w-0 mr-3">
                      <span className="w-5 text-center text-xs font-mono text-slate-400 dark:text-slate-500 font-semibold flex-shrink-0">
                        {track.index}
                      </span>
                      {track.albumArt ? (
                        <img
                          src={track.albumArt}
                          alt={track.album || track.name}
                          className="w-9 h-9 rounded object-cover flex-shrink-0 border border-slate-100 dark:border-slate-800 shadow-2xs"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded bg-slate-200 dark:bg-slate-800 flex items-center justify-center flex-shrink-0 text-slate-400">
                          <Music className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        {track.spotifyUrl ? (
                          <a
                            href={track.spotifyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-slate-800 dark:text-slate-100 hover:text-emerald-600 dark:hover:text-emerald-400 truncate block text-xs sm:text-sm"
                          >
                            {track.name}
                          </a>
                        ) : (
                          <span className="font-medium text-slate-800 dark:text-slate-100 truncate block text-xs sm:text-sm">
                            {track.name}
                          </span>
                        )}
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {track.artists}
                          {track.album ? ` • ${track.album}` : ''}
                        </p>
                      </div>
                    </div>
                    {track.durationMs && (
                      <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 flex items-center space-x-1 flex-shrink-0">
                        <Clock className="h-3 w-3 inline text-slate-300 dark:text-slate-600" />
                        <span>{formatDuration(track.durationMs)}</span>
                      </span>
                    )}
                  </div>
                ))}

                {/* Ellipsis separator */}
                {playlistData?.hasEllipsis && (
                  <div className="px-4 py-2 bg-slate-100/70 dark:bg-slate-800/50 flex items-center justify-center space-x-2 text-slate-400">
                    <span className="h-px bg-slate-200 dark:bg-slate-700 flex-1 max-w-[80px]" />
                    <span className="text-xs font-mono tracking-widest text-slate-400 dark:text-slate-500">...</span>
                    <span className="h-px bg-slate-200 dark:bg-slate-700 flex-1 max-w-[80px]" />
                  </div>
                )}

                {/* Last 3 Tracks */}
                {(playlistData.lastTracks || []).map((track) => (
                  <div
                    key={track.id || track.index}
                    className="flex items-center justify-between px-4 py-2.5 hover:bg-white/80 dark:hover:bg-slate-800/60 transition-colors text-sm"
                  >
                    <div className="flex items-center space-x-3 min-w-0 mr-3">
                      <span className="w-5 text-center text-xs font-mono text-slate-400 dark:text-slate-500 font-semibold flex-shrink-0">
                        {track.index}
                      </span>
                      {track.albumArt ? (
                        <img
                          src={track.albumArt}
                          alt={track.album || track.name}
                          className="w-9 h-9 rounded object-cover flex-shrink-0 border border-slate-100 dark:border-slate-800 shadow-2xs"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded bg-slate-200 dark:bg-slate-800 flex items-center justify-center flex-shrink-0 text-slate-400">
                          <Music className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        {track.spotifyUrl ? (
                          <a
                            href={track.spotifyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-slate-800 dark:text-slate-100 hover:text-emerald-600 dark:hover:text-emerald-400 truncate block text-xs sm:text-sm"
                          >
                            {track.name}
                          </a>
                        ) : (
                          <span className="font-medium text-slate-800 dark:text-slate-100 truncate block text-xs sm:text-sm">
                            {track.name}
                          </span>
                        )}
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {track.artists}
                          {track.album ? ` • ${track.album}` : ''}
                        </p>
                      </div>
                    </div>
                    {track.durationMs && (
                      <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 flex items-center space-x-1 flex-shrink-0">
                        <Clock className="h-3 w-3 inline text-slate-300 dark:text-slate-600" />
                        <span>{formatDuration(track.durationMs)}</span>
                      </span>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-slate-400 dark:text-slate-500">
                No tracks currently in this playlist.
              </div>
            )}
          </div>
        )}
      </div>

      <div className="pt-2">
        <button
          onClick={handleSpotifySync}
          disabled={spotifyLoading || playlistLoading || playlistData?.isUpToDate}
          className={`w-full sm:w-auto px-5 py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center space-x-2 transition-all ${
            playlistData?.isUpToDate
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-not-allowed shadow-none'
              : 'bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 shadow-sm shadow-emerald-200 dark:shadow-none cursor-pointer'
          }`}
        >
          {spotifyLoading ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : playlistData?.isUpToDate ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          <span>
            {spotifyLoading
              ? 'Syncing...'
              : playlistData?.isUpToDate
              ? 'Already Up to Date'
              : 'Sync Now'}
          </span>
        </button>
      </div>
    </div>
  )
}
