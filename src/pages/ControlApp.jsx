import React, { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  X,
  Music,
  Chrome,
  Link2,
  Unlink,
  ExternalLink
} from 'lucide-react'
import Header from '../components/common/Header'

function ControlApp() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [spotifyLoading, setSpotifyLoading] = useState(false)
  const [spotifySuccess, setSpotifySuccess] = useState(false)
  const [spotifyError, setSpotifyError] = useState(null)

  const [googleLoading, setGoogleLoading] = useState(false)
  const [googleConnected, setGoogleConnected] = useState(false)
  const [googleConnectedAt, setGoogleConnectedAt] = useState(null)
  const [googleError, setGoogleError] = useState(null)

  useEffect(() => {
    // Check initial Google OAuth connection status
    fetchGoogleStatus()

    // Handle OAuth success/error URL parameters
    const oauthStatus = searchParams.get('oauth')
    if (oauthStatus === 'success') {
      // Clear query parameters
      setSearchParams({})
      // Highlight success status
      setGoogleConnected(true)
      // Fetch fresh status
      fetchGoogleStatus()
    } else if (oauthStatus === 'error') {
      const details = searchParams.get('details') || 'Unknown error'
      setSearchParams({})
      setGoogleError(`Google authorization failed: ${details}`)
    }
  }, [searchParams])

  const fetchGoogleStatus = async () => {
    try {
      const res = await fetch('/control-api?action=checkOAuthStatus')
      if (!res.ok) throw new Error('Failed to query OAuth status')
      const data = await res.json()
      setGoogleConnected(data.connected)
      setGoogleConnectedAt(data.createdAt)
    } catch (err) {
      console.error(err)
    }
  };

  const handleConnectGoogle = () => {
    window.location.href = `/google-oauth-auth?state=control|${window.location.origin}`
  }

  const handleDisconnectGoogle = async () => {
    if (!window.confirm('Are you sure you want to disconnect your Google Account? This will disable automated sync for Calendar, Drive, and YouTube.')) {
      return
    }
    setGoogleLoading(true)
    setGoogleError(null)
    try {
      const res = await fetch('/control-api?action=disconnectOAuth', {
        method: 'POST'
      })
      if (!res.ok) throw new Error('Failed to disconnect account.')
      setGoogleConnected(false)
      setGoogleConnectedAt(null)
    } catch (err) {
      setGoogleError(err.message || 'Error disconnecting from Google.')
    } finally {
      setGoogleLoading(false)
    }
  }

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
    <div className="bg-slate-50 text-slate-800 min-h-screen flex flex-col font-sans">
      <Header title="Control Panel" subtitle="System integration and background syncs" backTo="/" />

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-8 space-y-6">
        {/* Global Error Banner */}
        {googleError && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-center justify-between text-red-700">
            <div className="flex items-center space-x-2">
              <AlertCircle className="h-5 w-5 text-red-500 flex-shrink-0" />
              <span className="text-sm font-medium">{googleError}</span>
            </div>
            <button onClick={() => setGoogleError(null)} className="text-red-500 hover:text-red-700">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Google OAuth Section */}
        <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-4">
          <div className="flex items-start justify-between">
            <div className="flex items-center space-x-3">
              <div className="bg-blue-50 text-blue-600 p-2.5 rounded-xl">
                <Chrome className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-800">Google Connection</h2>
                <p className="text-xs text-slate-500">Authorize services for Calendar, Drive, and YouTube</p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <span className={`w-2.5 h-2.5 rounded-full ${googleConnected ? 'bg-green-500 animate-pulse' : 'bg-slate-300'}`} />
              <span className="text-xs font-semibold text-slate-600">
                {googleConnected ? 'Connected' : 'Disconnected'}
              </span>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 text-sm text-slate-600 space-y-3">
            <p>
              Connecting your Google Account enables authorization for reading & writing calendar events, managing database backup files on Google Drive, and fetching liked YouTube videos.
            </p>
            {googleConnected && googleConnectedAt && (
              <p className="text-xs text-slate-400">
                Connected on: {new Date(googleConnectedAt).toLocaleString()}
              </p>
            )}
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            {googleConnected ? (
              <button
                onClick={handleDisconnectGoogle}
                disabled={googleLoading}
                className="w-full sm:w-auto px-4 py-2.5 border border-red-200 text-red-600 rounded-xl hover:bg-red-50 disabled:opacity-50 transition-colors font-semibold text-sm flex items-center justify-center space-x-2"
              >
                {googleLoading ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Unlink className="h-4 w-4" />
                )}
                <span>Disconnect Google Account</span>
              </button>
            ) : (
              <button
                onClick={handleConnectGoogle}
                disabled={googleLoading}
                className="w-full sm:w-auto px-5 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-colors font-semibold text-sm flex items-center justify-center space-x-2 shadow-sm shadow-blue-200"
              >
                <Link2 className="h-4 w-4" />
                <span>Connect Google Account</span>
              </button>
            )}
          </div>
        </section>

        {/* Spotify Section */}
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
      </main>
    </div>
  )
}

export default ControlApp
