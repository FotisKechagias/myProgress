import { useLiveQuery } from 'dexie-react-hooks'
import { Fragment, useState } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { MODULES, accentStyle } from '../modules'
import { searchAll } from '../search/search'

export default function SearchPage() {
  const [query, setQuery] = useState('')
  const q = query.trim()
  const hits = useLiveQuery(() => (q.length >= 2 ? searchAll(q) : Promise.resolve(null)), [q])

  return (
    <main className="page">
      <h1 className="large-title tab-title">Αναζήτηση</h1>
      <label className="search-field">
        <Icon name="search" size={18} />
        <input
          type="search"
          className="input"
          placeholder="Σημειώσεις, events, γεύματα, έξοδα…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Αναζήτηση σε όλη την εφαρμογή"
          autoFocus
        />
      </label>

      {hits && hits.length === 0 && <p className="card-text">Δεν βρέθηκε τίποτα για «{q}».</p>}
      {hits &&
        MODULES.map((m) => {
          const group = hits.filter((h) => h.module === m.id)
          if (group.length === 0) return null
          return (
            <Fragment key={m.id}>
              <h2 className="section-title">{m.title}</h2>
              <section className="card list-card" style={accentStyle(m.id)}>
                {group.map((h) => (
                  <Link key={`${h.to}-${h.id}`} to={h.to} className="list-row">
                    <span className="module-icon module-icon--sm">
                      <Icon name={m.icon} size={18} />
                    </span>
                    <span className="list-text">
                      <span className="list-title">{h.title}</span>
                      <span className="list-meta">{h.meta}</span>
                    </span>
                    <Icon name="chevronRight" size={18} className="chevron" />
                  </Link>
                ))}
              </section>
            </Fragment>
          )
        })}
      {!hits && <p className="card-text">Γράψε τουλάχιστον 2 γράμματα. Οι τόνοι και τα κεφαλαία δεν μετράνε.</p>}
    </main>
  )
}
