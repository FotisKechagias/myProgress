import { liveQuery } from 'dexie'
import { Suspense, lazy, useEffect, useLayoutEffect, useRef } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router'
import AppLock from './components/AppLock'
import EdgeSwipeBack from './components/EdgeSwipeBack'
import TabBar from './components/TabBar'
import Toaster from './components/Toaster'
import UpdatePrompt from './components/UpdatePrompt'
import { PUSH_DEVICE_KEY, db, getMeta } from './db'
import { addDueFixedExpenses } from './finance/fixed'
import { migrateReadBefore } from './jw/bible'
import { toKey } from './lib/date'
import { MODULES, type ModuleId } from './modules'
import CalendarDay from './pages/CalendarDay'
import CalendarMonth from './pages/CalendarMonth'
import DayClose from './pages/DayClose'
import SummaryPage from './pages/SummaryPage'
import AppsPage from './pages/AppsPage'
import HideApps from './pages/HideApps'
import Home from './pages/Home'
import ModulePlaceholder from './pages/ModulePlaceholder'
import Settings from './pages/Settings'
import SiriPage from './pages/SiriPage'
import GoalsPage from './pages/GoalsPage'
import InsightsPage from './pages/InsightsPage'
import QuickEntryPage from './pages/QuickEntryPage'
import EncryptionPage from './pages/EncryptionPage'
import { watchMilestones } from './lib/milestones'
import Welcome from './pages/Welcome'
import EventFormPage from './pages/calendar/EventForm'
import DietHome from './pages/diet/DietHome'
import MealFormPage from './pages/diet/MealForm'
import MealView from './pages/diet/MealView'
import Meals from './pages/diet/Meals'
import RandomPlan from './pages/diet/RandomPlan'
import SlotPicker from './pages/diet/SlotPicker'
import Water from './pages/diet/Water'
import WeekPlan from './pages/diet/WeekPlan'
import BookPage from './pages/jw/BookPage'
import JwHome from './pages/jw/JwHome'
import JwNotes, { JwFolder } from './pages/jw/JwNotes'
import AreaNotes from './pages/notes/AreaNotes'
import ReadingPage from './pages/jw/ReadingPage'
import ServicePage from './pages/jw/ServicePage'
import FolderPage from './pages/notes/FolderPage'
import MoveNote from './pages/notes/MoveNote'
import ProgrammingHome from './pages/programming/ProgrammingHome'
import StudyPage from './pages/programming/StudyPage'
import ExercisesPage from './pages/workout/ExercisesPage'
import WorkoutEntryPage from './pages/workout/WorkoutEntry'
import WorkoutHome from './pages/workout/WorkoutHome'
import WorkoutTimer from './pages/workout/WorkoutTimer'
import WorkoutView from './pages/workout/WorkoutView'
import AccountsPage from './pages/finance/AccountsPage'
import BalancesPage from './pages/finance/Balances'
import BudgetsPage from './pages/finance/Budgets'
import FinanceOverview from './pages/finance/FinanceOverview'
import FinancePeriod from './pages/finance/FinancePeriod'
import FixedExpenseFormPage from './pages/finance/FixedExpenseForm'
import FixedExpenses from './pages/finance/FixedExpenses'
import History from './pages/finance/History'
import TransactionFormPage from './pages/finance/TransactionForm'
import { watchTyping } from './lib/unsaved'
import { AccountsProvider } from './finance/useAccounts'
import { syncNotifications } from './push/client'
import { PREFS_KEY, migratePrefs } from './push/rules'
import { startAutoSync, whenSynced } from './sync/sync'

/** Modules that have their own screens; the rest show what is coming. */
const BUILT: ModuleId[] = ['finance', 'calendar', 'diet', 'workout', 'programming', 'jw', 'notes']

// The note editor is the biggest screen: load it only when a note is opened (it is still kept offline).
const NotePage = lazy(() => import('./pages/notes/NotePage'))

const scrollPositions = new Map<string, number>()

/** New screens start at the top; going back returns to where you were. */
function ScrollMemory() {
  const location = useLocation()
  const type = useNavigationType()
  const firstScreen = useRef(true)
  const onForm = useRef(false)

  // Before the new screen is painted: forward screens slide in from the right, back from the left (see index.css).
  // Forms (✕ instead of ‹) rise from the bottom like iPhone sheets, and closing one settles the screen under it.
  useLayoutEffect(() => {
    const form = !!document.querySelector('.back-link--close')
    const leftForm = onForm.current
    onForm.current = form
    if (firstScreen.current) {
      firstScreen.current = false
      return
    }
    document.documentElement.dataset.nav = type === 'PUSH' && form ? 'MODAL' : type === 'POP' && leftForm ? 'DISMISS' : type
  }, [location.key, type])

  useEffect(() => {
    const remember = () => scrollPositions.set(location.key, window.scrollY)
    window.addEventListener('scroll', remember, { passive: true })
    return () => window.removeEventListener('scroll', remember)
  }, [location.key])

  useEffect(() => {
    const saved = type === 'POP' ? scrollPositions.get(location.key) : undefined
    if (saved === undefined) {
      window.scrollTo(0, 0)
      return
    }
    // The screen's data arrives a moment later: keep trying until the page is tall enough.
    let frames = 0
    let raf = 0
    const restore = () => {
      window.scrollTo(0, saved)
      if (Math.abs(window.scrollY - saved) > 2 && frames++ < 30) raf = requestAnimationFrame(restore)
    }
    restore()
    return () => cancelAnimationFrame(raf)
  }, [location.key, type])

  return null
}

/** Runs `task` now and every time the app comes back to the screen. */
function useOnOpen(task: () => void) {
  useEffect(() => {
    const run = () => {
      if (document.visibilityState === 'visible') task()
    }
    run()
    document.addEventListener('visibilitychange', run)
    return () => document.removeEventListener('visibilitychange', run)
  }, [task])
}

// After the other devices' changes are in (if signed in), so a month's expense is not added twice.
const addFixed = () => void whenSynced().then(() => addDueFixedExpenses())
/** Earlier versions put the number of unanswered water reminders on the icon; clear what is left of it. */
const clearBadge = () => {
  const nav = navigator as Navigator & { clearAppBadge?: () => Promise<void> }
  void nav.clearAppBadge?.().catch(() => {})
}

/** Sends the schedule to the notification server whenever events or notification settings change. */
/** Forms remember that something was typed in them (see lib/unsaved.ts). */
function useTypingWatch() {
  useEffect(() => watchTyping(), [])
}

function useNotificationSync() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const later = () => {
      clearTimeout(timer)
      timer = setTimeout(() => void syncNotifications().catch(() => {}), 1500)
    }
    // Today's water answers too: reaching the goal pauses the water reminders.
    const watch = liveQuery(() =>
      Promise.all([
        db.events.toArray(),
        getMeta(PREFS_KEY),
        getMeta(PUSH_DEVICE_KEY),
        db.waterLogs.where('date').equals(toKey(new Date())).toArray(),
      ]),
    )
    const subscription = watch.subscribe({ next: later, error: () => {} })
    const onVisible = () => {
      if (document.visibilityState === 'visible') later()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearTimeout(timer)
      subscription.unsubscribe()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
}

/** Tapping a notification while the app is open: go to the screen it points to. */
function useOpenFromNotification() {
  const navigate = useNavigate()
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== 'open' || typeof event.data.url !== 'string') return
      const { hash } = new URL(event.data.url)
      if (hash.startsWith('#/')) void navigate(hash.slice(1))
    }
    navigator.serviceWorker.addEventListener('message', onMessage)
    return () => navigator.serviceWorker.removeEventListener('message', onMessage)
  }, [navigate])
}

export default function App() {
  useEffect(() => startAutoSync(), [])
  // A short message the first time something adds up to a round number (lib/milestones.ts).
  useEffect(() => watchMilestones(), [])
  useOnOpen(addFixed)
  useOnOpen(clearBadge)
  useEffect(() => {
    void migratePrefs().catch(() => {})
    void migrateReadBefore().catch(() => {})
  }, [])
  useNotificationSync()
  useTypingWatch()
  useOpenFromNotification()

  return (
    <AccountsProvider>
      <AppLock />
      <ScrollMemory />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/welcome" element={<Welcome />} />
        <Route path="/apps" element={<AppsPage />} />
        <Route path="/apps/hide" element={<HideApps />} />
        <Route path="/goals" element={<GoalsPage />} />
        <Route path="/insights" element={<InsightsPage />} />
        <Route path="/quick" element={<QuickEntryPage />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/settings/siri" element={<SiriPage />} />
        <Route path="/settings/encryption" element={<EncryptionPage />} />
        <Route path="/day-close" element={<DayClose />} />
        <Route path="/summary/:period" element={<SummaryPage />} />

        <Route path="/calendar" element={<CalendarMonth />} />
        <Route path="/calendar/:date" element={<CalendarDay />} />
        <Route path="/calendar/event/new" element={<EventFormPage />} />
        <Route path="/calendar/event/:id" element={<EventFormPage />} />

        <Route path="/finance" element={<FinanceOverview />} />
        <Route path="/finance/new" element={<TransactionFormPage />} />
        <Route path="/finance/tx/:id" element={<TransactionFormPage />} />
        <Route path="/finance/balances" element={<BalancesPage />} />
        <Route path="/finance/accounts" element={<AccountsPage />} />
        <Route path="/finance/budgets" element={<BudgetsPage />} />
        <Route path="/finance/fixed" element={<FixedExpenses />} />
        <Route path="/finance/fixed/new" element={<FixedExpenseFormPage />} />
        <Route path="/finance/fixed/:id" element={<FixedExpenseFormPage />} />
        <Route path="/finance/history" element={<History />} />
        <Route path="/finance/week/:start" element={<FinancePeriod type="week" />} />
        <Route path="/finance/day/:start" element={<FinancePeriod type="day" />} />

        <Route path="/diet" element={<DietHome />} />
        <Route path="/diet/meals" element={<Meals />} />
        <Route path="/diet/meals/new" element={<MealFormPage />} />
        <Route path="/diet/meals/:id" element={<MealView />} />
        <Route path="/diet/meals/:id/edit" element={<MealFormPage />} />
        <Route path="/diet/plan" element={<WeekPlan />} />
        <Route path="/diet/plan/random" element={<RandomPlan />} />
        <Route path="/diet/plan/slot" element={<SlotPicker />} />
        <Route path="/diet/water" element={<Water />} />

        <Route path="/workout" element={<WorkoutHome />} />
        <Route path="/workout/timer" element={<WorkoutTimer />} />
        <Route path="/workout/new" element={<WorkoutEntryPage />} />
        <Route path="/workout/exercises" element={<ExercisesPage />} />
        <Route path="/workout/:id" element={<WorkoutView />} />
        <Route path="/workout/:id/edit" element={<WorkoutEntryPage />} />

        <Route path="/programming" element={<ProgrammingHome />} />
        <Route path="/programming/folder/:id" element={<FolderPage area="programming" />} />
        <Route path="/programming/study" element={<StudyPage />} />
        <Route
          path="/notes/:id"
          element={
            <Suspense fallback={null}>
              <NotePage />
            </Suspense>
          }
        />
        <Route path="/notes/:id/move" element={<MoveNote />} />

        <Route path="/jw" element={<JwHome />} />
        <Route path="/jw/service" element={<ServicePage />} />
        <Route path="/jw/reading" element={<ReadingPage />} />
        <Route path="/jw/reading/:book" element={<BookPage />} />
        <Route path="/jw/:section" element={<JwNotes />} />
        <Route path="/jw/:section/folder/:id" element={<JwFolder />} />

        <Route path="/notebook" element={<AreaNotes area="notebook" back="/apps" backLabel="Εφαρμογές" />} />
        <Route path="/notebook/folder/:id" element={<FolderPage area="notebook" />} />

        {MODULES.filter((m) => !BUILT.includes(m.id)).map((m) => (
          <Route key={m.id} path={m.path} element={<ModulePlaceholder module={m} />} />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <TabBar />
      <EdgeSwipeBack />
      <UpdatePrompt />
      <Toaster />
    </AccountsProvider>
  )
}
