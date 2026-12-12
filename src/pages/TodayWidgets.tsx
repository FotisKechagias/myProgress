import { useLiveQuery } from "dexie-react-hooks";
import {
  useEffect,
  useLayoutEffect,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Link, useNavigate } from "react-router";
import { Art } from "../components/Art";
import type { ArtName } from "../components/artNames";
import { eventStyle } from "../components/EventCard";
import { saveFrequent } from "../components/FrequentExpenses";
import { Icon } from "../components/Icon";
import type { IconName } from "../components/iconNames";
import { FROM_HOME } from "../components/TopBar";
import { answerWater } from "../components/WaterCard";
import { categoryInfo, formatMoney, formatMoneyWhole } from "../finance/model";
import {
  formatChapters,
  formatCount,
  planStatus,
  setRead,
  statusText,
  statusTone,
} from "../jw/bible";
import { decimalHours } from "../jw/service";
import { toKey } from "../lib/date";
import { formatClock, formatHM } from "../lib/duration";
import { showToast } from "../lib/toast";
import { streakLabel, type Streak } from "../lib/streaks";
import { startOn } from "../calendar/events";
import {
  agenda,
  dayLabel,
  eventsLeft,
  loadToday,
  mealNow,
  startsIn,
  type Today,
} from "../lib/today";
import { startStopwatch } from "../lib/stopwatch";
import { useStopwatch } from "../lib/useStopwatch";
import { accentStyle, type ModuleId } from "../modules";
import { clearSets } from "../workout/sets";
import { WORKOUT_TIMER } from "./workout/WorkoutHome";
import { haptic } from "../lib/haptics";

const WATER_STYLE = { "--accent": "var(--water)" } as CSSProperties;

function Head({
  art,
  label,
  streak,
}: {
  art: ArtName;
  label: string;
  streak?: Streak;
}) {
  return (
    <span className="widget-head">
      <Art name={art} size={22} className="widget-art" />
      <span className="widget-head-label">{label}</span>
      {streak && <StreakBadge streak={streak} />}
    </span>
  );
}

/** "🔥 12": days in a row, from two on. Faded while today is still to do. */
function StreakBadge({ streak }: { streak: Streak }) {
  if (streak.current < 2) return null;
  return (
    <span
      className={streak.doneToday ? "streak-badge" : "streak-badge is-pending"}
      role="img"
      aria-label={streakLabel(streak)}
    >
      <Icon name="flame" size={13} />
      {streak.current}
    </span>
  );
}

/** A thin bar along the bottom of a tile: the week's or month's goal. */
function TileProgress({
  progress,
  label,
}: {
  progress: number;
  label: string;
}) {
  return (
    <span className="widget-progress" role="img" aria-label={label}>
      <span style={{ width: `${Math.min(1, progress) * 100}%` }} />
    </span>
  );
}

/** In place of a number that is not there yet: what a tap does ("+ Ώρες", "▶ Έναρξη"). */
function Cta({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <span className="widget-cta">
      <Icon name={icon} size={15} />
      {children}
    </span>
  );
}

/** A number that rolls in when it changes (not when the page opens), like the iPhone's counters. */
function Roll({
  value,
  children,
}: {
  value: string | number;
  children: ReactNode;
}) {
  // A new value is a new element (key), so its animation plays once; the value the page opened with does not roll.
  const [first] = useState(value);
  return (
    <span key={value} className={value === first ? "roll" : "roll is-rolling"}>
      {children}
    </span>
  );
}

/** The home page: what there is to do today, from every section, on one screen. */
export default function TodayWidgets({ now, squeeze = false }: { now: Date; squeeze?: boolean }) {
  const todayKey = toKey(now);
  const navigate = useNavigate();
  const data = useLiveQuery(() => loadToday(todayKey), [todayKey]);
  const workout = useStopwatch(WORKOUT_TIMER);
  if (!data || workout.loading) return <div className="today-grid" />;
  const show = (id: ModuleId) => !data.hidden.includes(id);
  // A half widget left alone, or fewer small tiles, take the whole row between them.
  const halves = [show("diet"), show("finance")].filter(Boolean).length;
  const tiles = [show("jw"), show("workout"), show("finance")].filter(
    Boolean,
  ).length;
  const half = halves === 1 ? 6 : 3;
  const tile = 6 / Math.max(tiles, 1);
  // No workout yet today: the tile starts one, like "Έναρξη" in the section.
  const idleWorkout = !workout.state && data.workoutReps === null;

  async function startWorkout() {
    await clearSets();
    await startStopwatch(WORKOUT_TIMER);
    void navigate("/workout/timer", { state: FROM_HOME });
  }

  return (
    <div className="today-grid">
      {show("jw") && <Reading data={data} todayKey={todayKey} />}
      {show("diet") && <Meals data={data} hour={now.getHours()} />}
      {show("diet") && <Water data={data} span={half} />}
      {show("finance") && <Money data={data} todayKey={todayKey} span={half} />}
      {show("jw") && (
        <Tile
          module="jw"
          art="service"
          label="Έργο"
          to="/jw/service?ask=1"
          value={
            <Roll value={data.serviceMinutes}>
              {data.serviceMinutes ? (
                formatHM(data.serviceMinutes * 60)
              ) : (
                <Cta icon="plus">Ώρες</Cta>
              )}
            </Roll>
          }
          done={data.serviceMinutes > 0}
          span={tile}
          progress={
            data.goals.jwMonthHours > 0 && (
              <TileProgress
                progress={
                  data.monthServiceMinutes / (data.goals.jwMonthHours * 60)
                }
                label={`Τον μήνα ${decimalHours(data.monthServiceMinutes)} από ${decimalHours(data.goals.jwMonthHours * 60)} ώρες`}
              />
            )
          }
        />
      )}
      {show("workout") && (
        <Tile
          module="workout"
          art="workout"
          label="Γυμναστική"
          to={workout.state ? "/workout/timer" : "/workout"}
          onClick={idleWorkout ? () => void startWorkout() : undefined}
          value={
            workout.state ? (
              formatClock(workout.seconds)
            ) : data.workoutReps !== null ? (
              <>
                {data.workoutReps}
                <small>επαν.</small>
              </>
            ) : (
              <Cta icon="play">Έναρξη</Cta>
            )
          }
          done={data.workoutReps !== null}
          live={!!workout.state}
          span={tile}
          streak={data.streaks.workout}
          progress={
            data.goals.workoutsWeek > 0 && (
              <TileProgress
                progress={data.weekWorkouts / data.goals.workoutsWeek}
                label={`Αυτή την εβδομάδα ${data.weekWorkouts} από ${data.goals.workoutsWeek} προπονήσεις`}
              />
            )
          }
        />
      )}
      {show("finance") && (
        <Tile
          module="finance"
          art="wallet"
          label="Χρήματα"
          to={data.balance === null ? "/finance/balances" : "/finance"}
          value={
            data.balance === null ? (
              <Cta icon="plus">Υπόλοιπα</Cta>
            ) : (
              <MoneyValue cents={data.balance} />
            )
          }
          span={tile}
        />
      )}
      <Agenda data={data} now={now} todayKey={todayKey} squeeze={squeeze} />
    </div>
  );
}

/** The widget's width in the six columns, with the section's colour. */
const spanStyle = (
  module: ModuleId | CSSProperties,
  span: number,
): CSSProperties => ({
  ...(typeof module === "string" ? accentStyle(module) : module),
  gridColumn: `span ${span}`,
});

function Reading({ data, todayKey }: { data: Today; todayKey: string }) {
  const style = accentStyle("jw");
  if (!data.plan) {
    return (
      <Link
        to="/jw/reading"
        state={FROM_HOME}
        className="widget widget--row"
        style={style}
      >
        <span className="widget-main">
          <Head art="book" label="Ανάγνωση Γραφής" />
          <span className="widget-title">Φτιάξε πρόγραμμα</span>
        </span>
        <Icon name="chevronRight" size={18} className="chevron" />
      </Link>
    );
  }

  const s = planStatus(data.plan, data.read, todayKey);
  const unread = s.today.filter((c) => !data.read.has(c));
  const title = s.today.length
    ? formatChapters(s.today)
    : s.day < 0
      ? "Δεν ξεκίνησε ακόμα"
      : s.done
        ? "Όλα διαβασμένα"
        : `Έμειναν ${formatCount(s.behind.length)} κεφάλαια`;

  async function markRead() {
    haptic();
    await setRead(unread, true);
    showToast(`Διάβασες: ${formatChapters(unread)}`, {
      action: { label: "Αναίρεση", run: () => void setRead(unread, false) },
      glyph: "book-open-fill",
      color: "var(--c-jw)",
    });
  }

  return (
    <section className="widget widget--row" style={style}>
      <Link to="/jw/reading" state={FROM_HOME} className="widget-main">
        <Head
          art="book"
          label="Ανάγνωση Γραφής"
          streak={data.streaks.reading}
        />
        <span className="widget-title-row">
          <span className="widget-title">{title}</span>
          {s.day >= 0 && (
            <span className={`widget-status is-${statusTone(s)}`}>
              {statusText(s)}
            </span>
          )}
        </span>
      </Link>
      {s.today.length > 0 &&
        (unread.length ? (
          <button
            type="button"
            className="widget-check"
            aria-label="Διάβασα τα σημερινά"
            onClick={() => void markRead()}
          >
            <Icon name="check" size={24} />
          </button>
        ) : (
          <span
            className="widget-check is-done"
            role="img"
            aria-label="Διάβασες τα σημερινά"
          >
            <Icon name="check" size={24} />
          </span>
        ))}
    </section>
  );
}

function Meals({ data, hour }: { data: Today; hour: number }) {
  const current = mealNow(hour);
  if (!data.meals.length) {
    return (
      <Link
        to="/diet/plan"
        state={FROM_HOME}
        className="widget"
        style={accentStyle("diet")}
      >
        <Head art="meal" label="Φαγητό σήμερα" />
        <span className="widget-text">
          Δεν έχεις πρόγραμμα φαγητού για σήμερα.
        </span>
        <Cta icon="plus">Φτιάξε πρόγραμμα</Cta>
      </Link>
    );
  }
  return (
    <Link
      to="/diet"
      state={FROM_HOME}
      className="widget"
      style={accentStyle("diet")}
    >
      <Head art="meal" label="Φαγητό σήμερα" />
      <ul className="widget-meals">
        {data.meals.map((m) => (
          <li
            key={m.slot}
            className={m.slot === current ? "is-now" : undefined}
          >
            <span className="widget-meal-slot">{m.label}</span>
            <span className="widget-meal-name">{m.name ?? "—"}</span>
          </li>
        ))}
      </ul>
    </Link>
  );
}

function Water({ data, span }: { data: Today; span: number }) {
  const reached = data.waterGoal > 0 && data.waterYes >= data.waterGoal;
  return (
    <section
      className={
        reached ? "widget widget--half is-reached" : "widget widget--half"
      }
      style={spanStyle(WATER_STYLE, span)}
    >
      <Link to="/diet/water" state={FROM_HOME} className="widget-main">
        <Head art="water" label="Νερό" streak={data.streaks.water} />
        <span className="widget-value">
          <Roll value={data.waterYes}>{data.waterYes}</Roll>
          {data.waterGoal > 0 && <small>από {data.waterGoal}</small>}
          {reached && <Icon name="check" size={18} />}
        </span>
        {data.waterGoal > 0 && (
          <WaterGlasses yes={data.waterYes} goal={data.waterGoal} />
        )}
      </Link>
      <div className="widget-actions">
        <button
          type="button"
          className={reached ? "widget-btn widget-btn--soft" : "widget-btn"}
          onClick={() => void answerWater(true)}
        >
          <Icon name="drop" size={17} />
          Ήπια
        </button>
      </div>
    </section>
  );
}

const MAX_GLASSES = 12;

/** One segment per glass of the goal (a plain bar for a goal of more than twelve). */
function WaterGlasses({ yes, goal }: { yes: number; goal: number }) {
  const label = `${yes} από ${goal} ποτήρια`;
  if (goal > MAX_GLASSES) {
    return (
      <span className="water-glasses is-bar" role="img" aria-label={label}>
        <span style={{ width: `${Math.min(1, yes / goal) * 100}%` }} />
      </span>
    );
  }
  return (
    <span className="water-glasses" role="img" aria-label={label}>
      {Array.from({ length: goal }, (_, i) => (
        <span key={i} className={i < yes ? "is-on" : undefined} />
      ))}
    </span>
  );
}

function Money({
  data,
  todayKey,
  span,
}: {
  data: Today;
  todayKey: string;
  span: number;
}) {
  const f = data.frequent;
  const info = f ? categoryInfo(f.category) : null;
  return (
    <section className="widget widget--half" style={spanStyle("finance", span)}>
      <Link to="/finance" state={FROM_HOME} className="widget-main">
        <Head art="expense" label="Έξοδα σήμερα" />
        <span className="widget-value">
          <Roll value={data.spent}>{formatMoney(data.spent)}</Roll>
        </span>
      </Link>
      <div className="widget-actions">
        <Link
          to={`/finance/new?kind=expense&date=${todayKey}`}
          state={FROM_HOME}
          className={f ? "widget-btn widget-btn--icon" : "widget-btn"}
          aria-label="Νέο έξοδο"
        >
          <Icon name="plus" size={18} />
          {!f && "Έξοδο"}
        </Link>
        {f && info && (
          <button
            type="button"
            className="widget-btn widget-btn--soft"
            aria-label={`${f.note ?? info.label} ${formatMoney(f.amount)}, με ένα πάτημα`}
            onClick={() => void saveFrequent(f, todayKey)}
          >
            <Art name={info.art} size={22} className="btn-art" />
            {formatMoney(f.amount)}
          </button>
        )}
      </div>
    </section>
  );
}

interface TileProps {
  module: ModuleId;
  art: ArtName;
  label: string;
  to: string;
  value: ReactNode;
  /** Something was done today: a check in the corner. */
  done?: boolean;
  /** A stopwatch is running. */
  live?: boolean;
  /** Columns out of six. */
  span: number;
  streak?: Streak;
  /** A TileProgress, for a goal. */
  progress?: ReactNode;
  /** Does something right away (starts a workout) instead of opening `to`. */
  onClick?: () => void;
}

function Tile({
  module,
  art,
  label,
  to,
  value,
  done,
  live,
  span,
  streak,
  progress,
  onClick,
}: TileProps) {
  const className = live ? "widget widget--tile is-live" : "widget widget--tile";
  const content = (
    <>
      <span className="widget-tile-top">
        <Art name={art} size={28} className="widget-art widget-art--tile" />
        <span className="widget-tile-marks">
          {streak && <StreakBadge streak={streak} />}
          {live ? (
            <span className="widget-live" aria-label="Σε εξέλιξη" />
          ) : (
            done && <Icon name="check" size={16} className="widget-done" />
          )}
        </span>
      </span>
      <span className="widget-value">{value}</span>
      <span className="widget-label">{label}</span>
      {progress}
    </>
  );
  return onClick ? (
    <button
      type="button"
      className={className}
      style={spanStyle(module, span)}
      onClick={onClick}
    >
      {content}
    </button>
  ) : (
    <Link
      to={to}
      state={FROM_HOME}
      className={className}
      style={spanStyle(module, span)}
    >
      {content}
    </Link>
  );
}

/** All the money in whole euros ("1.235 €"), so it fits a small tile. */
function MoneyValue({ cents }: { cents: number }) {
  return (
    <span className={cents < 0 ? "widget-money is-neg" : "widget-money"}>
      <Roll value={cents}>{formatMoneyWhole(cents)}</Roll>
    </span>
  );
}

const AGENDA_ROWS = 5;

/**
 * Today's events (work, errands…): up to five, with "+" to add one for today, and how soon the next one starts.
 * When nothing is left today, the next one after today too ("Αύριο 09:00 …").
 * Shows fewer when the home page would otherwise need scrolling (a smaller iPhone, bigger text),
 * down to none: then only the count, and a tap on the title opens the day.
 */
function Agenda({
  data,
  now,
  todayKey,
  squeeze,
}: {
  data: Today;
  now: Date;
  todayKey: string;
  /** The home page is at its tightest step (useHomeFit) and still too tall: rows may go. */
  squeeze: boolean;
}) {
  const [max, setMax] = useState(AGENDA_ROWS);
  const [, setMeasure] = useState(0);
  const [count, setCount] = useState(data.events.length);
  // Back to every row while the page tries its looser steps again.
  if (!squeeze && max !== AGENDA_ROWS) setMax(AGENDA_ROWS);
  if (count !== data.events.length) {
    // Other events: measure again from five.
    setCount(data.events.length);
    setMax(AGENDA_ROWS);
  }
  // Before the screen is painted: one row fewer while the page is taller than the screen.
  useLayoutEffect(() => {
    if (
      squeeze &&
      max > 0 &&
      document.documentElement.scrollHeight > window.innerHeight
    )
      setMax(max - 1);
  });
  // A new screen size, or the iPhone's text size changed while the app was in the background (main.tsx):
  // measure again from five.
  useEffect(() => {
    const again = () => {
      setMax(AGENDA_ROWS);
      setMeasure((n) => n + 1);
    };
    window.addEventListener("resize", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.removeEventListener("resize", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, []);

  // Nothing left today: the next one after today takes the last row.
  const upcoming = eventsLeft(data.events, now).length ? null : data.upcoming;
  const { rows, more } = agenda(
    data.events,
    now,
    upcoming ? Math.max(0, max - 1) : max,
  );
  const day = `/calendar/${todayKey}`;
  const open = rows.length || !upcoming ? day : `/calendar/${upcoming.date}`;
  return (
    <section className="widget widget--agenda" style={accentStyle("calendar")}>
      <div className="widget-agenda-head">
        <Link to={day} state={FROM_HOME} className="widget-main">
          <Head art="calendar" label="Ημερολόγιο σήμερα" />
        </Link>
        {more > 0 && <span className="widget-more">+{more}</span>}
        <Link
          to={`/calendar/event/new?date=${todayKey}`}
          state={FROM_HOME}
          className="widget-add"
          aria-label="Νέο συμβάν για σήμερα"
        >
          <Icon name="plus" size={18} />
        </Link>
      </div>
      {max > 0 && (
        <Link to={open} state={FROM_HOME} className="widget-agenda">
          {!data.events.length && (
            <span className="widget-text">
              {upcoming ? "Τίποτα σήμερα." : "Τίποτα στο ημερολόγιο σήμερα."}
            </span>
          )}
          {(rows.length > 0 || upcoming) && (
            <ul className="widget-agenda-list">
              {rows.map(({ event, date, past, next }) => {
                const soon =
                  next && !event.allDay
                    ? startsIn(startOn(event, date), now)
                    : null;
                return (
                  <li
                    key={event.id}
                    className={past ? "is-past" : next ? "is-next" : undefined}
                    style={eventStyle(event)}
                  >
                    <i className="agenda-bar" aria-hidden="true" />
                    <span className="agenda-time">
                      {event.allDay ? "Όλη μέρα" : event.time}
                    </span>
                    <span className="agenda-title">{event.title}</span>
                    {soon && <span className="agenda-when">{soon}</span>}
                  </li>
                );
              })}
              {upcoming && (
                <li className="is-upcoming" style={eventStyle(upcoming.event)}>
                  <i className="agenda-bar" aria-hidden="true" />
                  <span className="agenda-time">
                    {dayLabel(upcoming.date, todayKey)}
                  </span>
                  <span className="agenda-title">
                    {!upcoming.event.allDay && upcoming.event.time && (
                      <>
                        <span className="agenda-at">{upcoming.event.time}</span>{" "}
                      </>
                    )}
                    {upcoming.event.title}
                  </span>
                </li>
              )}
            </ul>
          )}
        </Link>
      )}
    </section>
  );
}
