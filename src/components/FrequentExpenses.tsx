import { useLiveQuery } from 'dexie-react-hooks'
import { limitText, monthAlerts } from '../finance/budget'
import { tint } from '../finance/components'
import { deleteTransaction, newId, recentFrequentExpenses, saveTransaction, type FrequentExpense } from '../finance/data'
import { accountLabel, categoryInfo, formatMoney } from '../finance/model'
import { useAccounts } from '../finance/useAccounts'
import { fromKey, nowTime } from '../lib/date'
import { showToast } from '../lib/toast'
import { ArtBadge } from './Art'
import { haptic } from '../lib/haptics'

interface Props {
  /** 'YYYY-MM-DD' the expense is saved on. */
  date: string
  /** 'HH:MM'; now if left out. */
  time?: string
  onSaved?: () => void
}

/** Saves a frequent expense again, with "Αναίρεση" in the message, and its category's limit once close to it. */
export async function saveFrequent(f: FrequentExpense, date: string, time = nowTime()): Promise<void> {
  haptic()
  const id = newId()
  await saveTransaction({
    id,
    kind: 'expense',
    amount: f.amount,
    category: f.category,
    account: f.account,
    date,
    time,
    note: f.note,
    createdAt: Date.now(),
  })
  const alert = (await monthAlerts(fromKey(date) ?? new Date())).find((a) => a.category === f.category)
  showToast(`${f.note ?? categoryInfo(f.category).label} ${formatMoney(f.amount)}${alert ? ` · ${limitText(alert)}` : ''}`, {
    label: 'Αναίρεση',
    run: () => void deleteTransaction(id),
  })
}

/** The expenses you enter most often, saved with one tap (and undone from the message). */
export default function FrequentExpenses({ date, time, onSaved }: Props) {
  const list = useLiveQuery(() => recentFrequentExpenses(), [])
  const accounts = useAccounts()
  if (!list?.length) return null

  async function add(f: FrequentExpense) {
    await saveFrequent(f, date, time)
    onSaved?.()
  }

  return (
    <div className="field">
      <span className="field-label">Συχνά (ένα πάτημα)</span>
      <div className="freq-grid">
        {list.map((f) => {
          const info = categoryInfo(f.category)
          return (
            <button
              key={`${f.category}|${f.account}|${f.amount}|${f.note ?? ''}`}
              type="button"
              className="freq-chip"
              style={tint(info.color)}
              onClick={() => void add(f)}
            >
              <ArtBadge name={info.art} size={30} />
              <span className="freq-text">
                <span className="freq-title">{f.note ?? info.label}</span>
                <span className="freq-meta">
                  {formatMoney(f.amount)} · {accountLabel(f.account, accounts)}
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
