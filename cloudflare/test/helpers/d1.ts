// D1 mínimo sobre node:sqlite para os testes: aplica as migrations reais e expõe
// prepare/bind/first/all/run/batch com a mesma forma do D1.

import { DatabaseSync } from 'node:sqlite'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const MIGRATIONS = join(import.meta.dirname, '..', '..', 'migrations')

class Statement {
  params: unknown[] = []
  constructor (private readonly db: DatabaseSync, readonly sql: string) {}

  bind (...params: unknown[]) {
    const next = new Statement(this.db, this.sql)
    next.params = params
    return next
  }

  // node:sqlite não aceita "?1": troca por ":p1" e passa os valores nomeados.
  private exec<K extends 'get' | 'all' | 'run'> (method: K) {
    const stmt = this.db.prepare(this.sql.replace(/\?(\d+)/g, ':p$1'))
    if (/\?\d/.test(this.sql)) {
      const named: Record<string, unknown> = {}
      this.params.forEach((value, index) => { named[`p${index + 1}`] = value ?? null })
      return (stmt[method] as (...a: unknown[]) => unknown).call(stmt, named)
    }
    return (stmt[method] as (...a: unknown[]) => unknown).call(stmt, ...this.params.map(value => value ?? null))
  }

  async first<T> (): Promise<T | null> {
    return (this.exec('get') as T) ?? null
  }

  async all<T> (): Promise<{ results: T[] }> {
    return { results: this.exec('all') as T[] }
  }

  runSync () {
    const info = this.exec('run') as { changes: number | bigint }
    return { success: true, meta: { changes: Number(info.changes) } }
  }

  async run () {
    return this.runSync()
  }
}

export function createTestD1 () {
  const db = new DatabaseSync(':memory:')
  for (const file of readdirSync(MIGRATIONS).filter(f => f.endsWith('.sql')).sort()) {
    db.exec(readFileSync(join(MIGRATIONS, file), 'utf8'))
  }

  const d1 = {
    raw: db,
    prepare: (sql: string) => new Statement(db, sql),
    // Síncrono de propósito: como no D1, o batch é atômico e não intercala com outros.
    async batch (statements: Statement[]) {
      db.exec('BEGIN')
      try {
        const results = []
        for (const statement of statements) results.push(statement.runSync())
        db.exec('COMMIT')
        return results
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    }
  }
  return d1 as unknown as D1Database & { raw: DatabaseSync }
}
