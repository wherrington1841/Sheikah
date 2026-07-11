import React from 'react'
import { Link } from 'react-router-dom'
import { Users, MapPin } from 'lucide-react'
import Header from '../common/Header'

function JournalHeader({ loading }) {
  const friendsButton = (
    <Link
      to="/journal/friends"
      className="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
      title="Manage Fortnite Friends"
    >
      <Users className="h-4 w-4" />
    </Link>
  )

  const locationsButton = (
    <Link
      to="/journal/locations"
      className="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
      title="Manage Location Names"
    >
      <MapPin className="h-4 w-4" />
    </Link>
  )

  return (
    <Header
      title="Journal Assistant"
      loading={loading}
      mobileRight={
        <>
          {friendsButton}
          {locationsButton}
        </>
      }
      desktopRight={
        <>
          {friendsButton}
          {locationsButton}
        </>
      }
    />
  )
}

export default JournalHeader
