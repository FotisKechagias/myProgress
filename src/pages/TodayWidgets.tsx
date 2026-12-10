import { useLiveQuery } from "dexie-react-hooks";
import {
  useEffect,
  useLayoutEffect,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Link } from "react-router";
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
import { agenda, loadToday, mealNow, type Today } from "../lib/today";
import { useStopwatch } from "../lib/useStopwatch";
import { accentStyle, type ModuleId } from "../modules";
import { WORKOUT_TIMER } from "./workout/WorkoutHome";

const WATER_STYLE = { "--accent": "var(--water)" } as CSSProperties;

function Head({
  icon,
  label,
  streak,
}: {
  icon: IconName;
  label: string;
  streak?: Streak;
}) {
  return (
    <span className="widget-head">
      <span className="widget-icon">
        <Icon name={icon} size={14} />
      </span>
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
export default function TodayWidgets() {
  const todayKey = toKey(new Date());
  const data = useLiveQuery(() => loadToday(todayKey), [todayKey]);
  const workout = useStopwatch(WORKOUT_TIMER);
  if (!data || workout.loading) return <div className="today-grid" />;
  const now = new Date();
  const show = (id: ModuleId) => !data.hidden.includes(id);
  // A half widget left alone, or fewer small tiles, take the whole row between them.
  const halves = [show("diet"), show("finance")].filter(Boolean).length;
  const tiles = [show("jw"), show("workout"), show("finance")].filter(
    Boolean,
  ).length;
  const half = halves === 1 ? 6 : 3;
  const tile = 6 / Math.max(tiles, 1);

  return (
    <div className="today-grid">
      {show("jw") && <Reading data={data} todayKey={todayKey} />}
      {show("diet") && <Meals data={data} hour={now.getHours()} />}
      {show("diet") && <Water data={data} span={half} />}
      {show("finance") && <Money data={data} todayKey={todayKey} span={half} />}
      {show("jw") && (
        <Tile
          module="jw"
          icon="clock"
          label="Έργο"
          to="/jw/service?ask=1"
          value={
            <Roll value={data.serviceMinutes}>
              {data.serviceMinutes ? formatHM(data.serviceMinutes * 60) : "—"}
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
          icon="dumbbell"
          label="Γυμναστική"
          to={workout.state ? "/workout/timer" : "/workout"}
          value={
            workout.state ? (
              formatClock(workout.seconds)
            ) : data.workoutReps !== null ? (
              <>
                {data.workoutReps}
                <small>επαν.</small>
              </>
            ) : (
              "—"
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
          icon="wallet"
          label="Χρήματα"
          to={data.balance === null ? "/finance/balances" : "/finance"}
          value={
            data.balance === null ? "—" : <MoneyValue cents={data.balance} />
          }
          span={tile}
        />
      )}
      <Agenda data={data} now={now} todayKey={todayKey} />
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
          <Head icon="book" label="Ανάγνωση Γραφής" />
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
    await setRead(unread, true);
    showToast(`📖 ${formatChapters(unread)} ✓`, {
      label: "Αναίρεση",
      run: () => void setRead(unread, false),
    });
  }

  return (
    <section className="widget widget--row" style={style}>
      <Link to="/jw/reading" state={FROM_HOME} className="widget-main">
        <Head
          icon="book"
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
  return (
    <Link
      to="/diet"
      state={FROM_HOME}
      className="widget"
      style={accentStyle("diet")}
    >
      <Head icon="bowl" label="Φαγητό σήμερα" />
      {data.meals.length ? (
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
      ) : (
        <span className="widget-text">
          Δεν έχεις πρόγραμμα φαγητού για σήμερα.
        </span>
      )}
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
        <Head icon="drop" label="Νερό" streak={data.streaks.water} />
        <span className="widget-value">
          <Roll value={data.waterYes}>{data.waterYes}</Roll>
          {data.waterGoal > 0 && <small>από {data.waterGoal}</small>}
          {reached && <Icon name="check" size={18} />}
        </span>
      </Link>
      <div className="widget-actions">
        <button
          type="button"
          className="widget-btn"
          onClick={() => void answerWater(true)}
        >
          <Icon name="drop" size={17} />
          Ήπια
        </button>
      </div>
    </section>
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
        <Head icon="wallet" label="Έξοδα σήμερα" />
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
            <Icon name={info.icon} size={16} />
            {formatMoney(f.amount)}
          </button>
        )}
      </div>
    </section>
  );
}

interface TileProps {
  module: ModuleId;
  icon: IconName;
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
}

function Tile({
  module,
  icon,
  label,
  to,
  value,
  done,
  live,
  span,
  streak,
  progress,
}: TileProps) {
  return (
    <Link
      to={to}
      state={FROM_HOME}
      className={live ? "widget widget--tile is-live" : "widget widget--tile"}
      style={spanStyle(module, span)}
    >
      <span className="widget-tile-top">
        <span className="widget-icon">
          <Icon name={icon} size={14} />
        </span>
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

const AGENDA_ROWS = 3;

/**
 * Today's events (work, errands…): up to three, with "+" to add one for today.
 * Shows fewer when the home page would otherwise need scrolling (a smaller iPhone, bigger text),
 * down to none: then only the count, and a tap on the title opens the day.
 */
function Agenda({
  data,
  now,
  todayKey,
}: {
  data: Today;
  now: Date;
  todayKey: string;
}) {
  const [max, setMax] = useState(AGENDA_ROWS);
  const [, setMeasure] = useState(0);
  const [count, setCount] = useState(data.events.length);
  if (count !== data.events.length) {
    // Other events: measure again from three.
    setCount(data.events.length);
    setMax(AGENDA_ROWS);
  }
  // Before the screen is painted: one row fewer while the page is taller than the screen.
  useLayoutEffect(() => {
    if (
      max > 0 &&
      document.documentElement.scrollHeight > window.innerHeight + 1
    )
      setMax(max - 1);
  });
  // A new screen size, or the iPhone's text size changed while the app was in the background (main.tsx):
  // measure again from three.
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

  const { rows, more } = agenda(data.events, now, max);
  const day = `/calendar/${todayKey}`;
  return (
    <section className="widget widget--agenda" style={accentStyle("calendar")}>
      <div className="widget-agenda-head">
        <Link to={day} state={FROM_HOME} className="widget-main">
          <Head icon="calendar" label="Ημερολόγιο σήμερα" />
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
        <Link to={day} state={FROM_HOME} className="widget-agenda">
          {rows.length ? (
            <ul className="widget-agenda-list">
              {rows.map(({ event, past, next }) => (
                <li
                  key={event.id}
                  className={past ? "is-past" : next ? "is-next" : undefined}
                >
                  <span className="agenda-time">
                    {event.allDay ? "Όλη μέρα" : event.time}
                  </span>
                  <span className="agenda-title">{event.title}</span>
                </li>
              ))}
            </ul>
          ) : (
            <span className="widget-text">Τίποτα στο ημερολόγιο σήμερα.</span>
          )}
        </Link>
      )}
    </section>
  );
}
