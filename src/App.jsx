import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, useLocation, Navigate } from 'react-router-dom'
import { UserProvider } from './context/UserContext'
import { ThemeProvider } from './context/ThemeContext'
import PortalPage from './pages/PortalPage'
import BudgetApp from './pages/BudgetApp'
import BudgetDashboardPage from './pages/budget/BudgetDashboardPage'
import BudgetTransactionsPage from './pages/budget/BudgetTransactionsPage'
import BudgetCategoriesPage from './pages/budget/BudgetCategoriesPage'
import BudgetPlaidPage from './pages/budget/BudgetPlaidPage'
import ResearchApp from './pages/ResearchApp'
import CalendarApp from './pages/CalendarApp'
import ManageCalendars from './pages/ManageCalendars'
import JournalApp from './pages/JournalApp'
import LocationNamesApp from './pages/LocationNamesApp'
import JournalDictionaryApp from './pages/JournalDictionaryApp'
import TodoApp from './pages/TodoApp'
import TodoSettings from './pages/TodoSettings'
import ShoppingListApp from './pages/ShoppingListApp'
import ManageCategories from './pages/ManageCategories'
import PastItemsApp from './pages/PastItemsApp'
import ControlApp from './pages/ControlApp'
import ShowShufflerApp from './pages/ShowShufflerApp'
import MediaApp from './pages/MediaApp'
import MediaReviewPage from './pages/MediaReviewPage'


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

const ROUTE_TITLES = {
  '/': 'Portal',
  '/budget': 'Budgeting',
  '/budget/dashboard': 'Budget Dashboard',
  '/budget/transactions': 'Budget Transactions',
  '/budget/categories': 'Budget Categories',
  '/budget/bank-connect': 'Bank Connect',
  '/research': 'Research Assistant',
  '/calendar': 'Calendar',
  '/calendar/manage': 'Manage Calendars',
  '/journal': 'Voice Journal',
  '/journal/locations': 'Location Names',
  '/journal/dictionary': 'Journal Dictionary',
  '/todo': 'Todo Manager',
  '/todo/settings': 'Todo Settings',
  '/shopping': 'Shopping List',
  '/shopping/past': 'Past Items',
  '/shopping/categories': 'Shopping Categories',
  '/control': 'Control Panel',
  '/stremio': 'Show Shuffler',
  '/media': 'Watchlist',
}

function TitleUpdater() {
  const location = useLocation()

  useEffect(() => {
    const pageTitle = ROUTE_TITLES[location.pathname] || 'Budgeting'
    document.title = `Sheikah | ${pageTitle}`
  }, [location.pathname])

  return null
}

function App() {
  return (
    <ThemeProvider>
      <UserProvider>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <TitleUpdater />
          <Routes>
            <Route path="/" element={<PortalPage />} />
            <Route path="/budget" element={<BudgetApp />}>
              <Route index element={<Navigate to="/budget/dashboard" replace />} />
              <Route path="dashboard" element={<BudgetDashboardPage />} />
              <Route path="transactions" element={<BudgetTransactionsPage />} />
              <Route path="categories" element={<BudgetCategoriesPage />} />
              <Route path="bank-connect" element={<BudgetPlaidPage />} />
            </Route>
            <Route path="/research" element={<ResearchApp />} />
            <Route path="/calendar" element={<CalendarApp />} />
            <Route path="/calendar/manage" element={<ManageCalendars />} />
            <Route path="/journal" element={<JournalApp />} />
            <Route path="/journal/locations" element={<LocationNamesApp />} />
            <Route path="/journal/dictionary" element={<JournalDictionaryApp />} />
            <Route path="/todo" element={<TodoApp />} />
            <Route path="/todo/settings" element={<TodoSettings />} />
            <Route path="/shopping" element={<ShoppingListApp />} />
            <Route path="/shopping/past" element={<PastItemsApp />} />
            <Route path="/shopping/categories" element={<ManageCategories />} />
            <Route path="/control" element={<ControlApp />} />
            <Route path="/stremio" element={<ShowShufflerApp />} />
            <Route path="/media" element={<MediaApp />} />
            <Route path="/media/review/:reviewId" element={<MediaReviewPage />} />
          </Routes>
        </BrowserRouter>
      </UserProvider>
    </ThemeProvider>
  )
}

export default App