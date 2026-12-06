import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, type ReactNode } from 'react'
import { getAccounts } from './accounts'
import { DEFAULT_ACCOUNTS, type Account } from './model'

const AccountsContext = createContext<Account[]>(DEFAULT_ACCOUNTS)

/** Reads the user's accounts once for the whole app, so every row can show an account's name. */
export function AccountsProvider({ children }: { children: ReactNode }) {
  const accounts = useLiveQuery(getAccounts, [])
  return <AccountsContext.Provider value={accounts ?? DEFAULT_ACCOUNTS}>{children}</AccountsContext.Provider>
}

/** The user's accounts, those taken out of the list too (they are marked hidden). */
export const useAccounts = () => useContext(AccountsContext)
