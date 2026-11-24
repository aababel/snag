/**
 * A small, pure robots.txt reader (RFC 9309 rules: the group for the most
 * specific matching user-agent, else `*`; the longest matching rule wins, and
 * `Allow` wins a tie; `*` and a trailing `$` work in paths). Nothing here
 * fetches anything.
 */

interface Rule {
  allow: boolean
  pattern: string
}

interface Group {
  agents: string[]
  rules: Rule[]
}

function parseGroups(text: string): Group[] {
  const groups: Group[] = []
  let current: Group | null = null
  let lastWasAgent = false
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim()
    if (line === '') continue
    const colon = line.indexOf(':')
    if (colon < 0) continue
    const field = line.slice(0, colon).trim().toLowerCase()
    const value = line.slice(colon + 1).trim()
    if (field === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] }
        groups.push(current)
      }
      current.agents.push(value.toLowerCase())
      lastWasAgent = true
      continue
    }
    lastWasAgent = false
    if ((field === 'allow' || field === 'disallow') && current) {
      // An empty Disallow means "nothing is disallowed"; an empty Allow is a no-op.
      if (value !== '')
        current.rules.push({ allow: field === 'allow', pattern: value })
    }
  }
  return groups
}

function patternToRegExp(pattern: string): RegExp {
  const anchored = pattern.endsWith('$')
  const body = anchored ? pattern.slice(0, -1) : pattern
  const source = body
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*')
  return new RegExp(`^${source}${anchored ? '$' : ''}`)
}

/**
 * Whether `userAgentToken` (e.g. "SnagPriceCheck") may fetch `pathAndQuery`.
 * An empty or rule-less file allows everything.
 */
export function isAllowedByRobots(
  robotsTxt: string,
  userAgentToken: string,
  pathAndQuery: string,
): boolean {
  const groups = parseGroups(robotsTxt)
  const token = userAgentToken.toLowerCase()
  const specific = groups.filter((g) =>
    g.agents.some((a) => a !== '*' && a !== '' && token.includes(a)),
  )
  const chosen =
    specific.length > 0
      ? specific
      : groups.filter((g) => g.agents.includes('*'))
  // Several groups for the same agent are combined, as the RFC requires.
  const rules = chosen.flatMap((g) => g.rules)
  let best: { allow: boolean; length: number } | null = null
  for (const rule of rules) {
    if (!patternToRegExp(rule.pattern).test(pathAndQuery)) continue
    const length = rule.pattern.length
    if (
      best === null ||
      length > best.length ||
      (length === best.length && rule.allow && !best.allow)
    ) {
      best = { allow: rule.allow, length }
    }
  }
  return best === null ? true : best.allow
}
