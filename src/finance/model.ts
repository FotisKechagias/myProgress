import type { ArtName } from '../components/artNames'
import type { IconName } from '../components/iconNames'
import type { NamedItem } from '../lib/namedList'

/** The app's own accounts are 'revolut', 'piraeus' and 'cash'; the user can add, rename and take out accounts. */
export type AccountId = string
/** A transfer moves money between two of the user's accounts: neither spent nor earned. */
export type TxKind = 'expense' | 'income' | 'transfer'
export type ExpenseCategory = 'fixed' | 'entertainment' | 'coffee' | 'food' | 'supermarket' | 'other'

/** Amounts are stored in cents (integers) to avoid rounding errors. */
export interface Transaction {
  id: string
  kind: TxKind
  amount: number
  /** Only for expenses. */
  category?: ExpenseCategory
  /** Where it was paid from or went into; for a transfer, where it came from. */
  account: AccountId
  /** Transfers only: where the money went. */
  toAccount?: AccountId
  /** 'YYYY-MM-DD' */
  date: string
  /** 'HH:MM' */
  time: string
  note?: string
  /** Set when it was added automatically from a fixed expense (or fixed income). */
  fixedId?: string
  createdAt: number
}

export interface FixedExpense {
  id: string
  /** Income that comes every month (a salary); without it, an expense. */
  kind?: 'income'
  name: string
  amount: number
  account: AccountId
  /** 1–31. In shorter months it falls on the month's last day. */
  dayOfMonth: number
  /** Last month ('YYYY-MM') for which the expense has been added. */
  lastMonth: string
  createdAt: number
}

export interface AccountRow {
  id: AccountId
  /** Chosen so that opening balance + income − expenses = the balance the user entered. */
  openingBalance: number
}

export type Account = NamedItem

/** The accounts until the user changes them (finance/accounts.ts). */
export const DEFAULT_ACCOUNTS: Account[] = [
  { id: 'revolut', label: 'Revolut' },
  { id: 'piraeus', label: 'Πειραιώς' },
  { id: 'cash', label: 'Μετρητά' },
]

export interface CategoryInfo {
  id: ExpenseCategory
  label: string
  icon: IconName
  /** Its coloured icon, on a round badge (components/artNames). */
  art: ArtName
  color: string
}

export const EXPENSE_CATEGORIES: CategoryInfo[] = [
  { id: 'fixed', label: 'Πάγια', icon: 'repeat', art: 'receipt', color: 'var(--cat-fixed)' },
  { id: 'entertainment', label: 'Ψυχαγωγία', icon: 'ticket', art: 'tickets', color: 'var(--cat-entertainment)' },
  { id: 'coffee', label: 'Καφές', icon: 'coffee', art: 'coffee', color: 'var(--cat-coffee)' },
  { id: 'food', label: 'Φαγητό', icon: 'utensils', art: 'food', color: 'var(--cat-food)' },
  { id: 'supermarket', label: 'Σούπερ μάρκετ', icon: 'cart', art: 'cart', color: 'var(--cat-supermarket)' },
  { id: 'other', label: 'Άλλα έξοδα', icon: 'dots', art: 'package', color: 'var(--cat-other)' },
]

/** For choosing a category (new expense, limits): everyday ones first, fixed expenses last. */
export const CATEGORY_ORDER: ExpenseCategory[] = ['coffee', 'food', 'supermarket', 'entertainment', 'other', 'fixed']

const INCOME_INFO = { label: 'Έσοδο', icon: 'banknote' as IconName, art: 'euro' as ArtName, color: 'var(--pos)' }
const TRANSFER_INFO = { label: 'Μεταφορά', icon: 'transfer' as IconName, art: 'transfer' as ArtName, color: '#8e8e93' }

export const accountLabel = (id: AccountId, accounts: Account[]) => accounts.find((a) => a.id === id)?.label ?? id

export const categoryInfo = (id: ExpenseCategory | undefined) =>
  EXPENSE_CATEGORIES.find((c) => c.id === id) ?? EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1]

/** Label, icon and colour for a transaction. */
export const txInfo = (t: Pick<Transaction, 'kind' | 'category'>) =>
  t.kind === 'income' ? INCOME_INFO : t.kind === 'transfer' ? TRANSFER_INFO : categoryInfo(t.category)

const eur = new Intl.NumberFormat('el-GR', { style: 'currency', currency: 'EUR' })

/** 1250 → "12,50 €" */
export const formatMoney = (cents: number) => eur.format(cents / 100)

const eurWhole = new Intl.NumberFormat('el-GR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })

/** Rounded to whole euros, for small spaces: 360930 → "3.609 €". */
export const formatMoneyWhole = (cents: number) => eurWhole.format(Math.round(cents / 100) || 0)

/** For limits and differences: 4000 → "40 €", 350 → "3,50 €". */
export const formatMoneyShort = (cents: number) => (cents % 100 === 0 ? eurWhole.format(cents / 100) : formatMoney(cents))

/** "+12,50 €", "−3,00 €", "0,00 €" */
export function formatSigned(cents: number) {
  const sign = cents > 0 ? '+' : cents < 0 ? '−' : ''
  return sign + eur.format(Math.abs(cents) / 100)
}

/** For editing: 123450 → "1234,50" */
export const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')

/**
 * Reads amounts typed as "12,50", "12.50", "12", "1.234,50" or "1,234.50".
 * Returns cents, or null if the text isn't a valid amount.
 */
export function parseMoney(input: string, allowNegative = false): number | null {
  let s = input.replace(/[\s€]/g, '')
  let negative = false
  if (allowNegative && /^[-−]/.test(s)) {
    negative = true
    s = s.slice(1)
  }
  const sep = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'))
  const intPart = (sep === -1 ? s : s.slice(0, sep)).replace(/[.,]/g, '') || '0'
  const fracPart = sep === -1 ? '' : s.slice(sep + 1)
  if (!/^\d+$/.test(intPart) || !/^\d{0,2}$/.test(fracPart) || s === '') return null
  const cents = Number(intPart) * 100 + Number(fracPart.padEnd(2, '0'))
  return negative ? -cents : cents
}
