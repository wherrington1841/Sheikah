import React, { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Chrome,
  Link2,
  Unlink,
  RefreshCw,
  AlertCircle,
  X
} from 'lucide-react'

export default function GoogleOAuthSection() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [googleLoading, setGoogleLoading] = useState(false)
  const [googleConnected, setGoogleConnected] = useState(false)
  const [googleConnectedAt, setGoogleConnectedAt] = useState(null)
  const [googleError, setGoogleError] = useState(null)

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
  }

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

  return (
    <div className="space-y-4">
      {/* Error Banner */}
      {googleError && (
        <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl p-4 flex items-center justify-between text-red-700 dark:text-red-400">
          <div className="flex items-center space-x-2">
            <AlertCircle className="h-5 w-5 text-red-500 dark:text-red-400 flex-shrink-0" />
            <span className="text-sm font-medium">{googleError}</span>
          </div>
          <button onClick={() => setGoogleError(null)} className="text-red-500 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Google OAuth Section */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-6 space-y-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center space-x-3">
            <div className="bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 p-2.5 rounded-xl">
              <Chrome className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Google Connection</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Authorize services for Calendar, Drive, and YouTube</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <span className={`w-2.5 h-2.5 rounded-full ${googleConnected ? 'bg-green-500 animate-pulse' : 'bg-slate-300 dark:bg-slate-600'}`} />
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {googleConnected ? 'Connected' : 'Disconnected'}
            </span>
          </div>
        </div>

        <div className="border-t border-slate-100 dark:border-slate-800 pt-4 text-sm text-slate-600 dark:text-slate-300 space-y-3">
          <p>
            Connecting your Google Account enables authorization for reading & writing calendar events, managing database backup files on Google Drive, and fetching liked YouTube videos.
          </p>
          {googleConnected && googleConnectedAt && (
            <p className="text-xs text-slate-400 dark:text-slate-500">
              Connected on: {new Date(googleConnectedAt).toLocaleString()}
            </p>
          )}
        </div>

        <div className="pt-2 flex flex-col sm:flex-row gap-3">
          {googleConnected ? (
            <button
              onClick={handleDisconnectGoogle}
              disabled={googleLoading}
              className="w-full sm:w-auto px-4 py-2.5 border border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400 rounded-xl hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-50 transition-colors font-semibold text-sm flex items-center justify-center space-x-2 cursor-pointer"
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
              className="w-full sm:w-auto px-5 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-colors font-semibold text-sm flex items-center justify-center space-x-2 shadow-sm shadow-blue-200 dark:shadow-none cursor-pointer"
            >
              <Link2 className="h-4 w-4" />
              <span>Connect Google Account</span>
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
