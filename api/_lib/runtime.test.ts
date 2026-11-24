// @vitest-environment node
import {
  mkdtemp,
  mkdir,
  readdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { execFile } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import ts from 'typescript'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * The unit tests elsewhere run the TypeScript sources through Vite, which
 * resolves extensionless imports. Vercel does not: it compiles each file to
 * JavaScript, leaves the import specifiers as written, and Node's ES module
 * loader (this package is "type": "module") then needs real file names. A
 * missing extension builds fine and crashes at runtime
 * (ERR_MODULE_NOT_FOUND -> 500 FUNCTION_INVOCATION_FAILED). This test compiles
 * api/ the same way into a temporary folder and imports the result in Node.
 */

const execFileAsync = promisify(execFile)
const API_DIR = join(dirname(fileURLToPath(import.meta.url)), '..')

async function sourceFiles(dir: string): Promise<string[]> {
  const found: string[] = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) found.push(...(await sourceFiles(path)))
    else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) {
      found.push(path)
    }
  }
  return found
}

let tmp = ''
let handlerUrl = ''
let priceUrl = ''

beforeAll(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'snag-api-'))
  await writeFile(join(tmp, 'package.json'), '{ "type": "module" }')
  for (const file of await sourceFiles(API_DIR)) {
    const output = ts.transpileModule(await readFile(file, 'utf8'), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext, // ES modules, specifiers left exactly as written
        verbatimModuleSyntax: true,
      },
      fileName: file,
    }).outputText
    const target = join(tmp, 'api', relative(API_DIR, file)).replace(
      /\.ts$/,
      '.js',
    )
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, output)
  }
  handlerUrl = pathToFileURL(join(tmp, 'api', 'link-preview.js')).href
  priceUrl = pathToFileURL(join(tmp, 'api', 'check-price.js')).href
})

afterAll(async () => {
  await rm(tmp, { recursive: true, force: true })
})

/**
 * Runs `script` in a fresh Node process. A child process is essential: inside
 * Vitest, `import()` goes through Vite's resolver, which forgives the missing
 * extension that Node (and so Vercel) does not.
 */
async function runInNode(
  script: string,
): Promise<{ code: number; out: string; err: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(
      process.execPath,
      ['--input-type=module', '-e', script],
      { cwd: tmp, timeout: 20_000 },
    )
    return { code: 0, out: stdout, err: stderr }
  } catch (error) {
    const e = error as { code?: number; stdout?: string; stderr?: string }
    return { code: e.code ?? 1, out: e.stdout ?? '', err: e.stderr ?? '' }
  }
}

describe('the compiled api/ folder, run the way Vercel runs it (real Node, ES modules)', () => {
  it('loads: every relative import has a real file name', async () => {
    const run = await runInNode(
      `const m = await import(${JSON.stringify(handlerUrl)}); console.log(typeof m.GET)`,
    )
    expect(run.err).not.toMatch(/ERR_MODULE_NOT_FOUND/)
    expect(run.code).toBe(0)
    expect(run.out.trim()).toBe('function')
  })

  it('answers a request with no url as JSON, not a crash', async () => {
    const run = await runInNode(`
      const { GET } = await import(${JSON.stringify(handlerUrl)})
      const r = await GET(new Request('https://snag.example/api/link-preview'))
      console.log(JSON.stringify({ status: r.status, type: r.headers.get('content-type'), body: await r.json() }))
    `)
    expect(run.code, run.err).toBe(0)
    const result = JSON.parse(run.out)
    expect(result.status).toBe(400)
    expect(result.type).toMatch(/^application\/json/)
    expect(result.body).toEqual({ imageUrl: null, reason: expect.any(String) })
  })

  it('answers https://example.com as JSON with imageUrl null when a fake resolver says it is private', async () => {
    const run = await runInNode(`
      const { handleLinkPreview } = await import(${JSON.stringify(handlerUrl)})
      const r = await handleLinkPreview(
        new Request('https://snag.example/api/link-preview?url=' + encodeURIComponent('https://example.com')),
        { resolve: async () => ['10.0.0.1'], fetchOnce: async () => { throw new Error('must not be called') }, allowedHosts: null },
      )
      console.log(JSON.stringify({ status: r.status, type: r.headers.get('content-type'), body: await r.json() }))
    `)
    expect(run.code, run.err).toBe(0)
    const result = JSON.parse(run.out)
    expect(result.status).toBe(200)
    expect(result.type).toMatch(/^application\/json/)
    expect(result.body).toEqual({ imageUrl: null, reason: expect.any(String) })
  })

  it('check-price loads too, and answers a request with no url as typed JSON', async () => {
    const run = await runInNode(`
      const { GET } = await import(${JSON.stringify(priceUrl)})
      const r = await GET(new Request('https://snag.example/api/check-price'))
      console.log(JSON.stringify({ status: r.status, type: r.headers.get('content-type'), body: await r.json() }))
    `)
    expect(run.err).not.toMatch(/ERR_MODULE_NOT_FOUND/)
    expect(run.code, run.err).toBe(0)
    const result = JSON.parse(run.out)
    expect(result.status).toBe(400)
    expect(result.type).toMatch(/^application\/json/)
    expect(result.body).toEqual({
      ok: false,
      kind: 'invalid-url',
      reason: expect.any(String),
    })
  })

  it('check-price reads a price from a page through the compiled code', async () => {
    const run = await runInNode(`
      const { handleCheckPrice } = await import(${JSON.stringify(priceUrl)})
      const { createRateLimiter } = await import(${JSON.stringify(priceUrl.replace('check-price.js', '_lib/rateLimit.js'))})
      const page = '<script type="application/ld+json">{"@type":"Product","offers":{"@type":"Offer","price":"68.00","priceCurrency":"USD"}}</script>'
      const r = await handleCheckPrice(
        new Request('https://snag.example/api/check-price?url=' + encodeURIComponent('https://shop.example.com/p')),
        {
          resolve: async () => ['93.184.216.34'],
          fetchOnce: async (url) => url.pathname === '/robots.txt'
            ? { status: 404, contentType: 'text/plain', location: null, body: '' }
            : { status: 200, contentType: 'text/html', location: null, body: page },
          allowedHosts: null,
        },
        createRateLimiter({ limit: 5, windowMs: 1000 }),
      )
      console.log(JSON.stringify(await r.json()))
    `)
    expect(run.code, run.err).toBe(0)
    expect(JSON.parse(run.out)).toMatchObject({
      ok: true,
      price: { priceCents: 6800, variant: 'not-confirmed' },
    })
  })

  it('uses a throwaway folder outside the repo (removed afterwards)', () => {
    expect(tmp.startsWith(tmpdir())).toBe(true)
    expect(relative(process.cwd(), tmp).startsWith('..')).toBe(true)
  })
})
