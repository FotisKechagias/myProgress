import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import UpdatePrompt from './components/UpdatePrompt'
import { addDueFixedExpenses } from './finance/fixed'
import { MODULES, type ModuleId } from './modules'
import CalendarDay from './pages/CalendarDay'
import CalendarMonth from './pages/CalendarMonth'
import Home from './pages/Home'
import ModulePlaceholder from './pages/ModulePlaceholder'
import Settings from './pages/Settings'
import BalancesPage from './pages/finance/Balances'
import FinanceOverview from './pages/finance/FinanceOverview'
import FinancePeriod from './pages/finance/FinancePeriod'
import FixedExpenseFormPage from './pages/finance/FixedExpenseForm'
import FixedExpenses from './pages/finance/FixedExpenses'
import History from './pages/finance/History'
import TransactionFormPage from './pages/finance/TransactionForm'

/** Modules that have their own screens; the rest show what is coming. */
const BUILT: ModuleId[] = ['finance', 'calendar']

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

/** Adds due fixed expenses when the app opens and whenever it comes back to the screen. */
function useFixedExpenses() {
  useEffect(() => {
    const run = () => {
      if (document.visibilityState === 'visible') void addDueFixedExpenses()
    }
    run()
    document.addEventListener('visibilitychange', run)
    return () => document.removeEventListener('visibilitychange', run)
  }, [])
}

export default function App() {
  useFixedExpenses()

  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/calendar" element={<CalendarMonth />} />
        <Route path="/calendar/:date" element={<CalendarDay />} />
        <Route path="/settings" element={<Settings />} />

        <Route path="/finance" element={<FinanceOverview />} />
        <Route path="/finance/new" element={<TransactionFormPage />} />
        <Route path="/finance/tx/:id" element={<TransactionFormPage />} />
        <Route path="/finance/balances" element={<BalancesPage />} />
        <Route path="/finance/fixed" element={<FixedExpenses />} />
        <Route path="/finance/fixed/new" element={<FixedExpenseFormPage />} />
        <Route path="/finance/fixed/:id" element={<FixedExpenseFormPage />} />
        <Route path="/finance/history" element={<History />} />
        <Route path="/finance/week/:start" element={<FinancePeriod type="week" />} />
        <Route path="/finance/day/:start" element={<FinancePeriod type="day" />} />

        {MODULES.filter((m) => !BUILT.includes(m.id)).map((m) => (
          <Route key={m.id} path={m.path} element={<ModulePlaceholder module={m} />} />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <UpdatePrompt />
    </>
  )
}
