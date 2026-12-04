import { Icon } from '../components/Icon'
import TopBar from '../components/TopBar'
import { accentStyle, type AppModule } from '../modules'

export default function ModulePlaceholder({ module: m }: { module: AppModule }) {
  return (
    <main className="page" style={accentStyle(m.id)}>
      <TopBar back="/apps" backLabel="Εφαρμογές" />
      <div className="title-row">
        <span className="module-icon module-icon--lg">
          <Icon name={m.icon} size={26} />
        </span>
        <h1 className="large-title">{m.title}</h1>
      </div>

      <section className="card">
        <span className="badge">
          <Icon name="clock" size={15} />
          Έρχεται στη φάση {m.phase}
        </span>
        <p className="card-lead">Τι θα υπάρχει εδώ:</p>
        <ul className="plan-list">
          {m.planned.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </main>
  )
}
