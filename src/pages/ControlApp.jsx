import React, { useState } from 'react'
import {
  Chrome,
  Music,
  Bell,
  Gamepad2,
  Sun,
  Moon
} from 'lucide-react'
import Header from '../components/common/Header'
import { useTheme } from '../context/ThemeContext'
import GoogleOAuthSection from '../components/control/GoogleOAuthSection'
import SpotifySyncSection from '../components/control/SpotifySyncSection'
import NotificationSettingsSection from '../components/control/NotificationSettingsSection'
import FortniteFriendsSection from '../components/control/FortniteFriendsSection'

const SECTIONS = [
  {
    id: 'google',
    title: 'Google OAuth',
    icon: Chrome,
    color: 'text-blue-600 bg-blue-50 border-blue-200 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/30',
    component: GoogleOAuthSection
  },
  {
    id: 'spotify',
    title: 'Spotify Sync',
    icon: Music,
    color: 'text-emerald-600 bg-emerald-50 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30',
    component: SpotifySyncSection
  },
  {
    id: 'notifications',
    title: 'Push Notifications',
    icon: Bell,
    color: 'text-indigo-600 bg-indigo-50 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-400 dark:border-indigo-500/30',
    component: NotificationSettingsSection
  },
  {
    id: 'fortnite',
    title: 'Fortnite Friends',
    icon: Gamepad2,
    color: 'text-purple-600 bg-purple-50 border-purple-200 dark:bg-purple-500/15 dark:text-purple-400 dark:border-purple-500/30',
    component: FortniteFriendsSection
  }
]

function ControlApp() {
  const [activeSectionId, setActiveSectionId] = useState(null)
  const { isDark, setTheme } = useTheme()

  const activeSection = SECTIONS.find(s => s.id === activeSectionId)

  // Custom standard back button matching the Header back arrow style
  const backButton = (
    <button
      onClick={() => setActiveSectionId(null)}
      className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 transition-colors text-sm font-semibold border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm flex items-center justify-center cursor-pointer"
      title="Back to Control Panel"
    >
      &larr;
    </button>
  )

  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 min-h-screen flex flex-col font-sans">
      <Header
        title={activeSection ? activeSection.title : "Control Panel"}
        backTo={activeSection ? null : "/"}
        desktopLeft={activeSection ? backButton : null}
        mobileLeft={activeSection ? backButton : null}
      />

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-8 space-y-6">
        {activeSection ? (
          <div className="animate-fadeIn">
            <activeSection.component />
          </div>
        ) : (
          <div className="space-y-6">

            {/* Compact Same-Row Buttons Grid matching PortalPage */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              {SECTIONS.map((section) => {
                const IconComp = section.icon
                return (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => setActiveSectionId(section.id)}
                    className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-sm hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 transition-all duration-200 flex flex-col items-center justify-start text-center cursor-pointer h-full"
                  >
                    <div className={`p-3 rounded-xl border mb-3 shrink-0 ${section.color} transition-transform group-hover:scale-105 shadow-sm`}>
                      <IconComp className="w-6 h-6 sm:w-7 sm:h-7" />
                    </div>
                    <div className="flex-1 flex items-center justify-center w-full">
                      <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors leading-tight">
                        {section.title}
                      </h3>
                    </div>
                  </button>
                )
              })}
            </div>

            {/* Appearance / Dark Mode Card */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-5 flex items-center justify-between gap-4">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 rounded-xl border bg-amber-50 text-amber-600 border-amber-200 dark:bg-indigo-500/15 dark:text-indigo-400 dark:border-indigo-500/30 shrink-0">
                  {isDark ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Appearance</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Saved locally on this device
                  </p>
                </div>
              </div>

              <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200/80 dark:border-slate-700 shrink-0">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    !isDark
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    isDark
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark</span>
                </button>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  )
}

export default ControlApp
