import { BrowserRouter, Routes, Route } from 'react-router-dom'
import PortalPage from './pages/PortalPage'
import BudgetApp from './pages/BudgetApp'
import ResearchApp from './pages/ResearchApp'
import CalendarApp from './pages/CalendarApp'
import ManageCalendars from './pages/ManageCalendars'
import JournalApp from './pages/JournalApp'
import LocationNamesApp from './pages/LocationNamesApp'
import FortniteFriendsApp from './pages/FortniteFriendsApp'
import JournalDictionaryApp from './pages/JournalDictionaryApp'
import TodoApp from './pages/TodoApp'
import TodoSettings from './pages/TodoSettings'
import ShoppingListApp from './pages/ShoppingListApp'
import ManageCategories from './pages/ManageCategories'
import PastItemsApp from './pages/PastItemsApp'
import ControlApp from './pages/ControlApp'


// TODO: can we do nested paths or something here? This feels messy

// Global state for tracking modal open status to block outer navigation scrolls
let isAnyModalOpen = false

// Function to update modal state globally (imported by nested modals in /components)
export const setModalOpenState = (isOpen) => {
  isAnyModalOpen = isOpen
}

// Function to read modal state (imported by /pages/BudgetApp.jsx)
export const getModalOpenState = () => {
  return isAnyModalOpen
}

function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/" element={<PortalPage />} />
        <Route path="/budget" element={<BudgetApp />} />
        <Route path="/research" element={<ResearchApp />} />
        <Route path="/calendar" element={<CalendarApp />} />
        <Route path="/calendar/manage" element={<ManageCalendars />} />
        <Route path="/journal" element={<JournalApp />} />
        <Route path="/journal/locations" element={<LocationNamesApp />} />
        <Route path="/journal/friends" element={<FortniteFriendsApp />} />
        <Route path="/journal/dictionary" element={<JournalDictionaryApp />} />
        <Route path="/todo" element={<TodoApp />} />
        <Route path="/todo/settings" element={<TodoSettings />} />
        <Route path="/shopping" element={<ShoppingListApp />} />
        <Route path="/shopping/past" element={<PastItemsApp />} />
        <Route path="/shopping/categories" element={<ManageCategories />} />
        <Route path="/control" element={<ControlApp />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App