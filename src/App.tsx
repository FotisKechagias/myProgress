import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import UpdatePrompt from './components/UpdatePrompt'
import { MODULES } from './modules'
import CalendarDay from './pages/CalendarDay'
import CalendarMonth from './pages/CalendarMonth'
import Home from './pages/Home'
import ModulePlaceholder from './pages/ModulePlaceholder'
import Settings from './pages/Settings'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/calendar" element={<CalendarMonth />} />
        <Route path="/calendar/:date" element={<CalendarDay />} />
        <Route path="/settings" element={<Settings />} />
        {MODULES.filter((m) => m.id !== 'calendar').map((m) => (
          <Route key={m.id} path={m.path} element={<ModulePlaceholder module={m} />} />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <UpdatePrompt />
    </>
  )
}
