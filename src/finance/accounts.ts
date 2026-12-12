// The user's accounts (banks, cash): Revolut, Πειραιώς and Μετρητά until they change them.
import { db } from '../db'
import { namedList } from '../lib/namedList'
import { DEFAULT_ACCOUNTS, type Account, type AccountId } from './model'

export const accountsStore = namedList<Account>('financeAccounts', DEFAULT_ACCOUNTS)
export const getAccounts = accountsStore.get

/** An account with money or entries in it is only hidden when taken out, so its history keeps its name. */
export async function accountUsed(id: AccountId): Promise<boolean> {
  const [tx, fixed, row] = await Promise.all([
    db.transactions.filter((t) => t.account === id || t.toAccount === id).first(),
    db.fixedExpenses.filter((f) => f.account === id).first(),
    db.accounts.get(id),
  ])
  return !!tx || !!fixed || (!!row && row.openingBalance !== 0)
}

/** The accounts to show money for: those in the list, and one taken out that still has money in it. */
export const accountsWithMoney = (accounts: Account[], byAccount: Record<AccountId, number>) =>
  accounts.filter((a) => !a.hidden || (byAccount[a.id] ?? 0) !== 0)

/** The choices in a form: the accounts in the list and, when editing, the one already chosen. */
export const accountChoices = (accounts: Account[], current?: AccountId) =>
  accounts.filter((a) => !a.hidden || a.id === current)

/** `wanted` if it is one of the choices, otherwise the first choice. */
export const pickAccount = (choices: Account[], wanted?: AccountId) =>
  choices.find((a) => a.id === wanted)?.id ?? choices[0]?.id ?? DEFAULT_ACCOUNTS[0].id
