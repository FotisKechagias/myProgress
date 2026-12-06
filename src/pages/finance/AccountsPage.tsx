import { useLiveQuery } from 'dexie-react-hooks'
import ListEditor from '../../components/ListEditor'
import TopBar from '../../components/TopBar'
import { accountUsed, accountsStore } from '../../finance/accounts'
import { getBalances } from '../../finance/data'
import { formatMoney } from '../../finance/model'
import { accentStyle } from '../../modules'

/** /finance/accounts: the banks and the cash you keep money in. */
export default function AccountsPage() {
  const accounts = useLiveQuery(accountsStore.get, [])
  const balances = useLiveQuery(getBalances, [])
  if (!accounts || !balances) return null

  return (
    <main className="page" style={accentStyle('finance')}>
      <TopBar back="/finance" backLabel="Οικονομικά" />
      <h1 className="large-title">Λογαριασμοί</h1>
      <p className="page-intro">
        Οι τράπεζες και τα μετρητά σου. Πάτα έναν για να τον μετονομάσεις ή να τον μετακινήσεις, σύρε τον αριστερά για να
        τον βγάλεις.
      </p>
      <ListEditor
        items={accounts}
        words={{
          add: 'Νέος λογαριασμός',
          last: 'Χρειάζεται τουλάχιστον ένας λογαριασμός.',
          hiddenTitle: 'οι κινήσεις τους μένουν',
          hiddenToast: 'κρύφτηκε· οι κινήσεις του μένουν',
        }}
        meta={(a) => (balances.isSetUp ? formatMoney(balances.byAccount[a.id] ?? 0) : undefined)}
        isUsed={accountUsed}
        onSave={accountsStore.save}
      />
    </main>
  )
}
