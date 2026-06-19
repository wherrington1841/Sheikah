import { BrowserRouter, Routes, Route } from 'react-router-dom'
import PortalPage from './pages/PortalPage'
import BudgetApp from './pages/BudgetApp'
import ResearchApp from './pages/ResearchApp'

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
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<PortalPage />} />
        <Route path="/budget" element={<BudgetApp />} />
        <Route path="/research" element={<ResearchApp />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App