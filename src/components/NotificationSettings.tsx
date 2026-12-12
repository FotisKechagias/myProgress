import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { getMeta, setMeta } from '../db'
import { WATER_GOALS, type WaterPref } from '../diet/water'
import {
  DEVICE_KEY,
  LOST,
  SYNC_KEY,
  disableNotifications,
  enableNotifications,
  pushSupport,
  sendTestNotification,
  type PushDevice,
  type SyncState,
} from '../push/client'
import { PREFS_KEY, getPrefs, type NotificationPrefs, type TimedPref } from '../push/rules'
import { Icon } from './Icon'

interface Message {
  kind: 'ok' | 'error'
  text: string
}

function PrefRow({ label, pref, onChange }: { label: string; pref: TimedPref; onChange: (pref: TimedPref) => void }) {
  return (
    <div className="pref">
      <label className="pref-main">
        <span>{label}</span>
        <input
          type="checkbox"
          className="switch"
          checked={pref.on}
          onChange={(e) => onChange({ ...pref, on: e.target.checked })}
        />
      </label>
      {pref.on && (
        <label className="pref-time">
          <span>Ώρα</span>
          <input
            type="time"
            className="input"
            value={pref.time}
            onChange={(e) => e.target.value && onChange({ ...pref, time: e.target.value })}
          />
        </label>
      )}
    </div>
  )
}

const WATER_INTERVALS = [30, 45, 60, 90, 120, 180]

function WaterRow({ pref, onChange }: { pref: WaterPref; onChange: (pref: WaterPref) => void }) {
  const invalid = pref.to <= pref.from
  return (
    <div className="pref">
      <label className="pref-main">
        <span>Υπενθύμιση για νερό</span>
        <input
          type="checkbox"
          className="switch"
          checked={pref.on}
          onChange={(e) => onChange({ ...pref, on: e.target.checked })}
        />
      </label>
      {pref.on && (
        <>
          <label className="pref-time">
            <span>Από</span>
            <input
              type="time"
              className="input"
              value={pref.from}
              onChange={(e) => e.target.value && onChange({ ...pref, from: e.target.value })}
            />
          </label>
          <label className="pref-time">
            <span>Έως</span>
            <input
              type="time"
              className="input"
              value={pref.to}
              onChange={(e) => e.target.value && onChange({ ...pref, to: e.target.value })}
            />
          </label>
          <label className="pref-time">
            <span>Κάθε</span>
            <select
              className="input"
              value={pref.every}
              onChange={(e) => onChange({ ...pref, every: Number(e.target.value) })}
            >
              {WATER_INTERVALS.map((m) => (
                <option key={m} value={m}>
                  {m} λεπτά
                </option>
              ))}
            </select>
          </label>
          <label className="pref-time">
            <span>Στόχος</span>
            <select
              className="input"
              value={pref.goal}
              onChange={(e) => onChange({ ...pref, goal: Number(e.target.value) })}
            >
              {WATER_GOALS.map((n) => (
                <option key={n} value={n}>
                  {n ? `${n} «ναι»` : 'Χωρίς στόχο'}
                </option>
              ))}
            </select>
          </label>
          {invalid && <p className="form-note">Το «Έως» πρέπει να είναι μετά το «Από».</p>}
          <p className="form-note">
            Πάτα την ειδοποίηση αφού πιεις και γράφεται «ναι». Αν μόλις ήπιες, η επόμενη παραλείπεται.
            {pref.goal > 0 && ' Μόλις φτάσεις τον στόχο, σταματούν για εκείνη τη μέρα.'}
          </p>
        </>
      )}
    </div>
  )
}

export default function NotificationSettings() {
  const support = pushSupport()
  const device = useLiveQuery(() => getMeta<PushDevice>(DEVICE_KEY).then((d) => d ?? null), [])
  const sync = useLiveQuery(() => getMeta<SyncState>(SYNC_KEY).then((s) => s ?? null), [])
  const prefs = useLiveQuery(getPrefs, [])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Message | null>(null)

  async function run(action: () => Promise<void>, success?: string) {
    setBusy(true)
    setMessage(null)
    try {
      await action()
      if (success) setMessage({ kind: 'ok', text: success })
    } catch (err) {
      setMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : String(err),
      })
    } finally {
      setBusy(false)
    }
  }

  const savePrefs = (change: (p: NotificationPrefs) => NotificationPrefs) => {
    if (prefs) void setMeta(PREFS_KEY, change(prefs))
  }

  if (support === 'needs-install') {
    return (
      <section className="card">
        <p className="card-text">
          Στο iPhone οι ειδοποιήσεις δουλεύουν μόνο όταν το myProgress είναι στην αρχική οθόνη. Πρόσθεσέ το (Κοινοποίηση
          → «Προσθήκη στην οθόνη Αφετηρίας») και άνοιξέ το από εκεί.
        </p>
      </section>
    )
  }
  if (support === 'unsupported') {
    return (
      <section className="card">
        <p className="card-text">Αυτός ο browser δεν υποστηρίζει ειδοποιήσεις.</p>
      </section>
    )
  }
  if (device === undefined || prefs === undefined) return null

  const feedback = message && (
    <p className={`message message--${message.kind}`} role="status">
      {message.text}
    </p>
  )

  if (!device) {
    return (
      <>
        <section className="card">
          <div className="btn-stack btn-stack--flush">
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={() => void run(enableNotifications, 'Οι ειδοποιήσεις ενεργοποιήθηκαν.')}
            >
              <Icon name="bell" size={20} />
              Ενεργοποίηση ειδοποιήσεων
            </button>
          </div>
          {feedback}
        </section>
        <p className="group-footer">
          Η μέρα σου κάθε πρωί, κλείσιμο ημέρας το βράδυ, σύνοψη της εβδομάδας και ειδοποιήσεις για τα συμβάντα σου.
        </p>
      </>
    )
  }

  const blocked = typeof Notification !== 'undefined' && Notification.permission === 'denied'
  const problem = blocked || !!sync?.error

  return (
    <>
      <section className="card">
        <div className="row">
          <span className="row-label">Κατάσταση</span>
          <span className={problem ? 'row-value status-warn' : 'row-value status-ok'}>
            {blocked ? 'Μπλοκαρισμένες' : sync?.error ? 'Χρειάζεται προσοχή' : 'Ενεργές'}
          </span>
        </div>

        <PrefRow
          label="Η μέρα σου (πρωί): ημερολόγιο, φαγητό, πάγια, ανάγνωση, προτεραιότητα"
          pref={prefs.morning}
          onChange={(morning) => savePrefs((p) => ({ ...p, morning }))}
        />
        <PrefRow
          label="Κλείσιμο ημέρας (έξοδα, έργο, νερό)"
          pref={prefs.dayClose}
          onChange={(dayClose) => savePrefs((p) => ({ ...p, dayClose }))}
        />
        {prefs.dayClose.on ? (
          <p className="card-text pref-note">Μία ειδοποίηση το βράδυ, αντί για χωριστές για τα έξοδα και το έργο.</p>
        ) : (
          <PrefRow
            label="Βραδινή υπενθύμιση για τα έξοδα"
            pref={prefs.financeEvening}
            onChange={(financeEvening) => savePrefs((p) => ({ ...p, financeEvening }))}
          />
        )}
        <WaterRow pref={prefs.water} onChange={(water) => savePrefs((p) => ({ ...p, water }))} />
        {!prefs.dayClose.on && (
          <PrefRow
            label="Έργο: βραδινή ερώτηση για τα λεπτά"
            pref={prefs.jwAsk}
            onChange={(jwAsk) => savePrefs((p) => ({ ...p, jwAsk }))}
          />
        )}
        <PrefRow
          label="Σύνοψη εβδομάδας (Κυριακή): έξοδα, μελέτη, έργο"
          pref={prefs.weekSummary}
          onChange={(weekSummary) => savePrefs((p) => ({ ...p, weekSummary }))}
        />
        <PrefRow
          label="Σύνοψη μήνα (την 1η): έργο, μελέτη"
          pref={prefs.monthSummary}
          onChange={(monthSummary) => savePrefs((p) => ({ ...p, monthSummary }))}
        />

        {blocked && (
          <p className="message message--error">
            Το iPhone μπλοκάρει τις ειδοποιήσεις. Άνοιξέ τες από Ρυθμίσεις iPhone → Ειδοποιήσεις → myProgress.
          </p>
        )}
        {!blocked && sync?.error && (
          <p className="message message--error">
            {sync.error === LOST
              ? 'Η σύνδεση για ειδοποιήσεις χάθηκε. Πάτα «Επανασύνδεση».'
              : `Ο συγχρονισμός απέτυχε: ${sync.error}`}
          </p>
        )}

        <div className="btn-stack">
          {sync?.error && (
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={() => void run(enableNotifications, 'Έγινε επανασύνδεση.')}
            >
              Επανασύνδεση
            </button>
          )}
          <button
            className="btn"
            disabled={busy}
            onClick={() => void run(sendTestNotification, 'Στάλθηκε. Θα έρθει σε λίγα δευτερόλεπτα.')}
          >
            <Icon name="bell" size={20} />
            Δοκιμαστική ειδοποίηση
          </button>
          <button className="btn btn-danger" disabled={busy} onClick={() => void run(disableNotifications)}>
            Απενεργοποίηση
          </button>
        </div>
        {feedback}
      </section>
      <p className="group-footer">Για τα συμβάντα του ημερολογίου, την υπενθύμιση τη διαλέγεις μέσα σε κάθε συμβάν.</p>
    </>
  )
}
