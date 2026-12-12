import type { AtRule, Container, Plugin } from 'postcss'

/**
 * Lets Ρυθμίσεις → Εμφάνιση pick light or dark instead of following the iPhone (src/lib/scheme.ts sets
 * <html data-scheme="light|dark">), without writing every dark rule twice. Each
 *   @media (prefers-color-scheme: dark) { .x { … } }
 * in the CSS becomes
 *   @media (prefers-color-scheme: dark) { :where(:root:not([data-scheme="light"])) .x { … } }   Αυτόματο
 *   :where(:root[data-scheme="dark"]) .x { … }                                                  Σκούρο
 * :where() adds no specificity, so every rule wins and loses exactly as before.
 */
const DARK = /^\(\s*prefers-color-scheme\s*:\s*dark\s*\)$/

export function scoped(selector: string, condition: string): string {
  const root = /^(:root|html)(?![\w-])/.exec(selector)
  if (root) return `${root[1]}:where(${condition})${selector.slice(root[1].length)}`
  return `:where(:root${condition}) ${selector}`
}

function rescope(container: Container, condition: string) {
  container.walkRules((rule) => {
    const parent = rule.parent as AtRule | undefined
    if (parent?.type === 'atrule' && parent.name.endsWith('keyframes')) return
    rule.selectors = rule.selectors.map((s) => scoped(s, condition))
  })
}

export function forcedScheme(): Plugin {
  return {
    postcssPlugin: 'forced-scheme',
    OnceExit(root) {
      root.walkAtRules('media', (media) => {
        if (!DARK.test(media.params.trim())) return
        const forced = media.clone()
        rescope(media, ':not([data-scheme="light"])')
        rescope(forced, '[data-scheme="dark"]')
        media.after(forced.nodes)
      })
    },
  }
}
forcedScheme.postcss = true as const
