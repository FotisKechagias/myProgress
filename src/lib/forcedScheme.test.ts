import postcss from 'postcss'
import { describe, expect, it } from 'vitest'
import { forcedScheme, scoped } from '../../forcedScheme'

const run = (css: string) => postcss([forcedScheme()]).process(css, { from: undefined }).css.replace(/\s+/g, ' ').trim()

describe('dark rules also answer to Ρυθμίσεις → Εμφάνιση', () => {
  it('scopes a selector without adding specificity', () => {
    expect(scoped('.card .title', '[data-scheme="dark"]')).toBe(':where(:root[data-scheme="dark"]) .card .title')
    expect(scoped(':root', '[data-scheme="dark"]')).toBe(':root:where([data-scheme="dark"])')
    expect(scoped('html.is-locked body', '[data-scheme="dark"]')).toBe('html:where([data-scheme="dark"]).is-locked body')
    expect(scoped(':root-like', '[x]')).toBe(':where(:root[x]) :root-like')
  })

  it('keeps the automatic rule unless light was picked, and adds one for dark whatever the iPhone says', () => {
    const out = run(`
      .a { color: black }
      @media (prefers-color-scheme: dark) {
        :root { --bg: #000 }
        .a, .b:hover { color: white }
      }
      .c { color: red }`)
    expect(out).toBe(
      '.a { color: black } ' +
        '@media (prefers-color-scheme: dark) { ' +
        ':root:where(:not([data-scheme="light"])) { --bg: #000 } ' +
        ':where(:root:not([data-scheme="light"])) .a, :where(:root:not([data-scheme="light"])) .b:hover { color: white } } ' +
        ':root:where([data-scheme="dark"]) { --bg: #000 } ' +
        ':where(:root[data-scheme="dark"]) .a, :where(:root[data-scheme="dark"]) .b:hover { color: white } ' +
        '.c { color: red }',
    )
  })

  it('leaves other media queries and keyframes alone', () => {
    const css = '@media (max-width: 400px) { .a { color: red } } @keyframes spin { from { opacity: 0 } }'
    expect(run(css)).toBe(css)
    expect(run('@media (prefers-color-scheme: dark) { @keyframes glow { to { opacity: 1 } } }')).toContain('to { opacity: 1 }')
  })
})
