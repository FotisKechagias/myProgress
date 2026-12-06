// D1 for tests: the same SQLite, in memory, through Node's own node:sqlite.
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

class Statement {
  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string,
    private readonly params: unknown[] = [],
  ) {}

  bind(...params: unknown[]) {
    return new Statement(this.db, this.sql, params)
  }

  run() {
    const results = this.db.prepare(this.sql).all(...(this.params as never[]))
    const { changes } = this.db.prepare('SELECT changes() AS changes').get() as { changes: number }
    return { results, success: true, meta: { changes } }
  }

  async all() {
    return this.run()
  }

  async first(column?: string) {
    const row = this.run().results[0] as Record<string, unknown> | undefined
    return row && column ? row[column] : (row ?? null)
  }
}

export function testD1(): D1Database & { sqlite: DatabaseSync } {
  const db = new DatabaseSync(':memory:')
  const dir = new URL('../migrations/', import.meta.url)
  for (const file of readdirSync(dir).sort()) db.exec(readFileSync(new URL(file, dir), 'utf8'))
  return {
    sqlite: db,
    prepare: (sql: string) => new Statement(db, sql),
    /** Like D1: all or nothing. */
    async batch(statements: Statement[]) {
      db.exec('BEGIN')
      try {
        const results = statements.map((s) => s.run())
        db.exec('COMMIT')
        return results
      } catch (err) {
        db.exec('ROLLBACK')
        throw err
      }
    },
  } as unknown as D1Database & { sqlite: DatabaseSync }
}
