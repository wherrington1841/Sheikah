import React, { useState } from 'react'
import {
  Chrome,
  Music,
  Bell,
  Gamepad2
} from 'lucide-react'
import Header from '../components/common/Header'
import GoogleOAuthSection from '../components/control/GoogleOAuthSection'
import SpotifySyncSection from '../components/control/SpotifySyncSection'
import NotificationSettingsSection from '../components/control/NotificationSettingsSection'
import FortniteFriendsSection from '../components/control/FortniteFriendsSection'

const SECTIONS = [
  {
    id: 'google',
    title: 'Google OAuth',
    icon: Chrome,
    color: 'text-blue-600 bg-blue-50 border-blue-200',
    component: GoogleOAuthSection
  },
  {
    id: 'spotify',
    title: 'Spotify Sync',
    icon: Music,
    color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
    component: SpotifySyncSection
  },
  {
    id: 'notifications',
    title: 'Push Notifications',
    icon: Bell,
    color: 'text-indigo-600 bg-indigo-50 border-indigo-200',
    component: NotificationSettingsSection
  },
  {
    id: 'fortnite',
    title: 'Fortnite Friends',
    icon: Gamepad2,
    color: 'text-purple-600 bg-purple-50 border-purple-200',
    component: FortniteFriendsSection
  }
]

function ControlApp() {
  const [activeSectionId, setActiveSectionId] = useState(null)

  const activeSection = SECTIONS.find(s => s.id === activeSectionId)

  // Custom standard back button matching the Header back arrow style
  const backButton = (
    <button
      onClick={() => setActiveSectionId(null)}
      className="text-slate-500 hover:text-slate-800 transition-colors text-sm font-semibold border border-slate-200 px-3 py-1.5 rounded-lg bg-white shadow-sm flex items-center justify-center"
      title="Back to Control Panel"
    >
      &larr;
    </button>
  )

  return (
    <div className="bg-slate-50 text-slate-800 min-h-screen flex flex-col font-sans">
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
          <div className="space-y-4">

            {/* Compact Same-Row Buttons Grid matching PortalPage */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              {SECTIONS.map((section) => {
                const IconComp = section.icon
                return (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => setActiveSectionId(section.id)}
                    className="group bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm hover:shadow-md hover:border-slate-300 transition-all duration-200 flex flex-col items-center justify-start text-center cursor-pointer h-full"
                  >
                    <div className={`p-3 rounded-xl border mb-3 shrink-0 ${section.color} transition-transform group-hover:scale-105 shadow-sm`}>
                      <IconComp className="w-6 h-6 sm:w-7 sm:h-7" />
                    </div>
                    <div className="flex-1 flex items-center justify-center w-full">
                      <h3 className="text-xs sm:text-sm font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors leading-tight">
                        {section.title}
                      </h3>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

export default ControlApp
