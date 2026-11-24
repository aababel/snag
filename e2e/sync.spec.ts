import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/**
 * Sync UI against a fake backend. The app is started with a placeholder
 * Supabase address (see playwright.config.ts) and every request to it is
 * answered here, so no test ever reaches a real project.
 */
const MOCK = 'https://snag-mock.example.test'
const STORAGE_KEY = 'sb-snag-mock-auth-token'

type Row = Record<string, unknown>

function jwt(): string {
  const b64 = (o: unknown) =>
    Buffer.from(JSON.stringify(o)).toString('base64url')
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
    sub: 'user-e2e',
    role: 'authenticated',
    aud: 'authenticated',
    exp: Math.floor(Date.now() / 1000) + 3600,
  })}.signature`
}

async function signedIn(page: Page) {
  const session = {
    access_token: jwt(),
    refresh_token: 'refresh-e2e',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: 'user-e2e',
      aud: 'authenticated',
      role: 'authenticated',
      email: 'me@example.com',
      app_metadata: {},
      user_metadata: {},
      created_at: '2026-11-01T00:00:00Z',
    },
  }
  await page.addInitScript(
    ([key, value]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, value)
    },
    [STORAGE_KEY, JSON.stringify(session)] as const,
  )
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
}

/** A tiny PostgREST: per-table arrays, upsert, delete, and a request log. */
async function mockBackend(page: Page, initial: Record<string, Row[]> = {}) {
  const tables: Record<string, Row[]> = {}
  for (const [t, rows] of Object.entries(initial)) tables[t] = [...rows]
  const log: string[] = []
  const stray: string[] = []
  let tick = 0

  await page.route(`${MOCK}/**`, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (request.method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: CORS })
    }
    const json = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        headers: { ...CORS, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
    if (url.pathname.startsWith('/auth/v1/otp')) {
      log.push('otp')
      return json({})
    }
    if (url.pathname.startsWith('/auth/v1/')) return json({})
    const match = /^\/rest\/v1\/(\w+)$/.exec(url.pathname)
    if (!match) return json({ message: 'not found' }, 404)
    const table = match[1] as string
    const rows = (tables[table] ??= [])
    if (request.method() === 'GET') {
      log.push(`get:${table}`)
      return json(rows)
    }
    if (request.method() === 'POST') {
      const body = request.postDataJSON() as Row[]
      log.push(`upsert:${table}:${body.length}`)
      const stored: Row[] = []
      for (const row of body) {
        tick += 1
        const next = {
          ...row,
          updated_at: new Date(
            Date.UTC(2026, 10, 23, 12, 0, 0) + tick * 1000,
          ).toISOString(),
        }
        const key = table === 'settings' ? 'user_id' : 'id'
        const at = rows.findIndex((r) => r[key] === row[key])
        if (at >= 0) rows[at] = next
        else rows.push(next)
        stored.push(next)
      }
      return json(stored, 201)
    }
    if (request.method() === 'DELETE') {
      log.push(`delete:${table}`)
      tables[table] = []
      return json([])
    }
    return json({})
  })
  page.on('request', (request) => {
    const { hostname, protocol } = new URL(request.url())
    if (
      protocol.startsWith('http') &&
      hostname !== 'localhost' &&
      hostname !== 'snag-mock.example.test'
    ) {
      stray.push(request.url())
    }
  })
  return { tables, log, stray }
}

const cloudList = (): Row => ({
  user_id: 'user-e2e',
  id: 'list_birthdays',
  name: 'Birthdays',
  occasion: null,
  created_at: '2026-11-01T00:00:00+00:00',
  updated_at: '2026-11-02T00:00:00+00:00',
  schema_version: 6,
})

test('signed out: a gentle prompt, a sign-in form, and the app still fully works', async ({
  page,
}) => {
  const backend = await mockBackend(page)
  await page.goto('/lists')
  await expect(
    page.getByRole('link', { name: /sign in to sync/ }),
  ).toBeVisible()
  await expect(page.getByText('Christmas 2026')).toBeVisible()

  await page.goto('/settings#sync')
  await page.getByLabel('Email').fill('me@example.com')
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click()
  await expect(
    page.getByText(/We sent a sign-in link to me@example.com/),
  ).toBeVisible()
  expect(backend.log).toContain('otp')
  expect(backend.stray).toEqual([])
})

test('signed in with an empty cloud: summary, backup download, then upload', async ({
  page,
}) => {
  await signedIn(page)
  const backend = await mockBackend(page)
  await page.goto('/settings#sync')
  await expect(
    page.getByRole('heading', { name: /Upload this device/ }),
  ).toBeVisible()
  await expect(
    page.getByText('1 list, 7 items, 2 purchases, 0 prices, 0 tasks'),
  ).toBeVisible()
  expect(backend.log.filter((l) => l.startsWith('upsert'))).toEqual([]) // nothing written yet

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /Upload this device/ }).click()
  expect((await download).suggestedFilename()).toMatch(
    /^snag-backup-before-upload-\d{4}-\d{2}-\d{2}\.json$/,
  )
  await expect(page.getByText(/now in the cloud/)).toBeVisible()
  await expect(
    page.getByRole('status').filter({ hasText: 'Up to date' }).first(),
  ).toBeVisible()
  expect(backend.tables.lists).toHaveLength(1)
  expect(backend.tables.products).toHaveLength(7)
  expect(backend.tables.purchases).toHaveLength(2)
  expect(backend.stray).toEqual([])
})

test('signed in with data on both sides: both summaries, no silent merge, safest choice first', async ({
  page,
}) => {
  await signedIn(page)
  const backend = await mockBackend(page, { lists: [cloudList()] })
  await page.goto('/settings#sync')
  await expect(
    page.getByRole('heading', { name: /Choose how to combine/ }),
  ).toBeVisible()
  await expect(page.getByRole('radio', { name: /Use the cloud/ })).toBeChecked() // device has only sample data
  await page.getByRole('radio', { name: /Replace the cloud/ }).check()
  await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled()
  await page.getByLabel(/Type REPLACE CLOUD/).fill('REPLACE CLOUD')
  await expect(page.getByRole('button', { name: 'Continue' })).toBeEnabled()
  expect(
    backend.log.filter((l) => l.startsWith('upsert') || l.startsWith('delete')),
  ).toEqual([])
})

test.describe('narrow screen', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('the sign-in and the setup choice fit at 390px with comfortable controls', async ({
    page,
  }) => {
    await mockBackend(page)
    await page.goto('/settings#sync')
    await expect(page.getByLabel('Email')).toBeVisible()
    const overflow = await page.evaluate<number>(
      'document.documentElement.scrollWidth - document.documentElement.clientWidth',
    )
    expect(overflow).toBeLessThanOrEqual(0)
    const email = await page
      .getByRole('button', { name: 'Email me a sign-in link' })
      .boundingBox()
    // Disabled until an email is typed, but still a full-size target.
    expect(email!.height).toBeGreaterThanOrEqual(44)
  })

  test('the setup panel fits at 390px', async ({ page }) => {
    await signedIn(page)
    await mockBackend(page, { lists: [cloudList()] })
    await page.goto('/settings#sync')
    await expect(
      page.getByRole('heading', { name: /Choose how to combine/ }),
    ).toBeVisible()
    const overflow = await page.evaluate<number>(
      'document.documentElement.scrollWidth - document.documentElement.clientWidth',
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
})

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`axe (${scheme})`, () => {
    test.use({ colorScheme: scheme })
    const scan = async (page: Page) => {
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
      expect(
        results.violations.map((v) => ({
          rule: v.id,
          nodes: v.nodes.map((n) => n.target.join(' ')),
        })),
      ).toEqual([])
    }

    test('signed-out sync section and badge', async ({ page }) => {
      await mockBackend(page)
      await page.goto('/settings#sync')
      await expect(page.getByLabel('Email')).toBeVisible()
      await scan(page)
    })

    test('after sending the link (code field visible)', async ({ page }) => {
      await mockBackend(page)
      await page.goto('/settings#sync')
      await page.getByLabel('Email').fill('me@example.com')
      await page
        .getByRole('button', { name: 'Email me a sign-in link' })
        .click()
      await expect(page.getByLabel(/Code from the email/)).toBeVisible()
      await scan(page)
    })

    test('upload setup panel', async ({ page }) => {
      await signedIn(page)
      await mockBackend(page)
      await page.goto('/settings#sync')
      await expect(
        page.getByRole('heading', { name: /Upload this device/ }),
      ).toBeVisible()
      await scan(page)
    })

    test('choice panel with the replace confirmation', async ({ page }) => {
      await signedIn(page)
      await mockBackend(page, { lists: [cloudList()] })
      await page.goto('/settings#sync')
      await page.getByRole('radio', { name: /Replace the cloud/ }).check()
      await expect(page.getByLabel(/Type REPLACE CLOUD/)).toBeVisible()
      await scan(page)
    })

    test('signed in and up to date', async ({ page }) => {
      await signedIn(page)
      await mockBackend(page)
      await page.goto('/settings#sync')
      await page.getByRole('button', { name: /Upload this device/ }).click()
      await expect(page.getByText(/now in the cloud/)).toBeVisible()
      await scan(page)
    })
  })
}
