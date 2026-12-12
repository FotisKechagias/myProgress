import { liveQuery } from 'dexie'
import { Suspense, lazy, useEffect, useLayoutEffect, useRef } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router'
import AppLock from './components/AppLock'
import EdgeSwipeBack from './components/EdgeSwipeBack'
import TabBar from './components/TabBar'
import Toaster from './components/Toaster'
import UpdatePrompt from './components/UpdatePrompt'
import WhatsNew from './components/WhatsNew'
import { PUSH_DEVICE_KEY, db, getMeta } from './db'
import { addDueFixedExpenses } from './finance/fixed'
import { migrateReadBefore } from './jw/bible'
import { toKey } from './lib/date'
import { MODULES, type ModuleId } from './modules'
import Home from './pages/Home'
import ModulePlaceholder from './pages/ModulePlaceholder'
import { watchMilestones } from './lib/milestones'
import Welcome from './pages/Welcome'
import { watchTyping } from './lib/unsaved'
import { AccountsProvider } from './finance/useAccounts'
import { syncNotifications } from './push/client'
import { PREFS_KEY, migratePrefs } from './push/rules'
import { startAutoSync } from './sync/autoSync'
import { whenSynced } from './sync/sync'

/** Modules that have their own screens; the rest show what is coming. */
const BUILT: ModuleId[] = ['finance', 'calendar', 'diet', 'workout', 'programming', 'jw', 'notes']

// Every screen but the home page is its own file, loaded when it is first opened (all are kept offline),
// so the app starts with less to read; once the home page is up, the rest load in the background.
const SCREENS = {
  CalendarDay: () => import('./pages/CalendarDay'),
  CalendarMonth: () => import('./pages/CalendarMonth'),
  DayClose: () => import('./pages/DayClose'),
  SummaryPage: () => import('./pages/SummaryPage'),
  AppsPage: () => import('./pages/AppsPage'),
  HideApps: () => import('./pages/HideApps'),
  Settings: () => import('./pages/Settings'),
  SiriPage: () => import('./pages/SiriPage'),
  GoalsPage: () => import('./pages/GoalsPage'),
  InsightsPage: () => import('./pages/InsightsPage'),
  QuickEntryPage: () => import('./pages/QuickEntryPage'),
  LearnedWordsPage: () => import('./pages/LearnedWordsPage'),
  EncryptionPage: () => import('./pages/EncryptionPage'),
  EventFormPage: () => import('./pages/calendar/EventForm'),
  DietHome: () => import('./pages/diet/DietHome'),
  MealFormPage: () => import('./pages/diet/MealForm'),
  MealView: () => import('./pages/diet/MealView'),
  Meals: () => import('./pages/diet/Meals'),
  RandomPlan: () => import('./pages/diet/RandomPlan'),
  SlotPicker: () => import('./pages/diet/SlotPicker'),
  Water: () => import('./pages/diet/Water'),
  WeekPlan: () => import('./pages/diet/WeekPlan'),
  BookPage: () => import('./pages/jw/BookPage'),
  JwHome: () => import('./pages/jw/JwHome'),
  JwNotes: () => import('./pages/jw/JwNotes'),
  JwFolder: () => import('./pages/jw/JwNotes').then((m) => ({ default: m.JwFolder })),
  AreaNotes: () => import('./pages/notes/AreaNotes'),
  ReadingPage: () => import('./pages/jw/ReadingPage'),
  ServicePage: () => import('./pages/jw/ServicePage'),
  FolderPage: () => import('./pages/notes/FolderPage'),
  MoveNote: () => import('./pages/notes/MoveNote'),
  ProgrammingHome: () => import('./pages/programming/ProgrammingHome'),
  StudyPage: () => import('./pages/programming/StudyPage'),
  ExercisesPage: () => import('./pages/workout/ExercisesPage'),
  WorkoutEntryPage: () => import('./pages/workout/WorkoutEntry'),
  WorkoutHome: () => import('./pages/workout/WorkoutHome'),
  WorkoutTimer: () => import('./pages/workout/WorkoutTimer'),
  WorkoutView: () => import('./pages/workout/WorkoutView'),
  ExercisePage: () => import('./pages/workout/ExercisePage'),
  AccountsPage: () => import('./pages/finance/AccountsPage'),
  BalancesPage: () => import('./pages/finance/Balances'),
  BudgetsPage: () => import('./pages/finance/Budgets'),
  FinanceOverview: () => import('./pages/finance/FinanceOverview'),
  FinancePeriod: () => import('./pages/finance/FinancePeriod'),
  FixedExpenseFormPage: () => import('./pages/finance/FixedExpenseForm'),
  FixedExpenses: () => import('./pages/finance/FixedExpenses'),
  History: () => import('./pages/finance/History'),
  TransactionFormPage: () => import('./pages/finance/TransactionForm'),
  NotePage: () => import('./pages/notes/NotePage'),
}
const CalendarDay = lazy(SCREENS.CalendarDay)
const CalendarMonth = lazy(SCREENS.CalendarMonth)
const DayClose = lazy(SCREENS.DayClose)
const SummaryPage = lazy(SCREENS.SummaryPage)
const AppsPage = lazy(SCREENS.AppsPage)
const HideApps = lazy(SCREENS.HideApps)
const Settings = lazy(SCREENS.Settings)
const SiriPage = lazy(SCREENS.SiriPage)
const GoalsPage = lazy(SCREENS.GoalsPage)
const InsightsPage = lazy(SCREENS.InsightsPage)
const QuickEntryPage = lazy(SCREENS.QuickEntryPage)
const LearnedWordsPage = lazy(SCREENS.LearnedWordsPage)
const EncryptionPage = lazy(SCREENS.EncryptionPage)
const EventFormPage = lazy(SCREENS.EventFormPage)
const DietHome = lazy(SCREENS.DietHome)
const MealFormPage = lazy(SCREENS.MealFormPage)
const MealView = lazy(SCREENS.MealView)
const Meals = lazy(SCREENS.Meals)
const RandomPlan = lazy(SCREENS.RandomPlan)
const SlotPicker = lazy(SCREENS.SlotPicker)
const Water = lazy(SCREENS.Water)
const WeekPlan = lazy(SCREENS.WeekPlan)
const BookPage = lazy(SCREENS.BookPage)
const JwHome = lazy(SCREENS.JwHome)
const JwNotes = lazy(SCREENS.JwNotes)
const JwFolder = lazy(SCREENS.JwFolder)
const AreaNotes = lazy(SCREENS.AreaNotes)
const ReadingPage = lazy(SCREENS.ReadingPage)
const ServicePage = lazy(SCREENS.ServicePage)
const FolderPage = lazy(SCREENS.FolderPage)
const MoveNote = lazy(SCREENS.MoveNote)
const ProgrammingHome = lazy(SCREENS.ProgrammingHome)
const StudyPage = lazy(SCREENS.StudyPage)
const ExercisesPage = lazy(SCREENS.ExercisesPage)
const WorkoutEntryPage = lazy(SCREENS.WorkoutEntryPage)
const WorkoutHome = lazy(SCREENS.WorkoutHome)
const WorkoutTimer = lazy(SCREENS.WorkoutTimer)
const WorkoutView = lazy(SCREENS.WorkoutView)
const ExercisePage = lazy(SCREENS.ExercisePage)
const AccountsPage = lazy(SCREENS.AccountsPage)
const BalancesPage = lazy(SCREENS.BalancesPage)
const BudgetsPage = lazy(SCREENS.BudgetsPage)
const FinanceOverview = lazy(SCREENS.FinanceOverview)
const FinancePeriod = lazy(SCREENS.FinancePeriod)
const FixedExpenseFormPage = lazy(SCREENS.FixedExpenseFormPage)
const FixedExpenses = lazy(SCREENS.FixedExpenses)
const History = lazy(SCREENS.History)
const TransactionFormPage = lazy(SCREENS.TransactionFormPage)
const NotePage = lazy(SCREENS.NotePage)

/** Loads the other screens when the phone is idle, so opening one never waits. */
function usePreloadScreens() {
  useEffect(() => {
    const load = () => {
      for (const screen of Object.values(SCREENS)) void screen().catch(() => {})
    }
    const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 1500))
    const handle = idle(load)
    return () => (window.cancelIdleCallback ?? window.clearTimeout)(handle)
  }, [])
}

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
    document.documentElement.dataset.nav =
      type === 'PUSH' && form ? 'MODAL' : type === 'POP' && leftForm ? 'DISMISS' : type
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
  usePreloadScreens()

  return (
    <AccountsProvider>
      <AppLock />
      <ScrollMemory />
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/welcome" element={<Welcome />} />
          <Route path="/apps" element={<AppsPage />} />
          <Route path="/apps/hide" element={<HideApps />} />
          <Route path="/goals" element={<GoalsPage />} />
          <Route path="/insights" element={<InsightsPage />} />
          <Route path="/quick" element={<QuickEntryPage />} />
          <Route path="/quick/words" element={<LearnedWordsPage />} />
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
          <Route path="/workout/exercise/:id" element={<ExercisePage />} />
          <Route path="/workout/:id" element={<WorkoutView />} />
          <Route path="/workout/:id/edit" element={<WorkoutEntryPage />} />

          <Route path="/programming" element={<ProgrammingHome />} />
          <Route path="/programming/folder/:id" element={<FolderPage area="programming" />} />
          <Route path="/programming/study" element={<StudyPage />} />
          <Route path="/notes/:id" element={<NotePage />} />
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
      </Suspense>
      <TabBar />
      <EdgeSwipeBack />
      <UpdatePrompt />
      <WhatsNew />
      <Toaster />
    </AccountsProvider>
  )
}
