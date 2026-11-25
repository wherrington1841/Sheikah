import React from 'react'
import { Link } from 'react-router-dom'
import { Users, MapPin, Book } from 'lucide-react'
import Header from '../common/Header'

function JournalHeader({ loading, subtitle }) {
  const dictionaryButton = (
    <Link
      to="/journal/dictionary"
      className="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
      title="Manage Vocabulary Dictionary"
    >
      <Book className="h-4 w-4" />
    </Link>
  )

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
      subtitle={subtitle}
      loading={loading}
      mobileRight={
        <div className="flex items-center space-x-1">
          {dictionaryButton}
          {friendsButton}
          {locationsButton}
        </div>
      }
      desktopRight={
        <div className="flex items-center space-x-2">
          {dictionaryButton}
          {friendsButton}
          {locationsButton}
        </div>
      }
    />
  )
}

export default JournalHeader

