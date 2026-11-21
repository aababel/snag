import '@testing-library/jest-dom/vitest'

// No test may reach the network. The image finder calls `/api/link-preview`;
// by default it gets a 404, which it treats as "not available" and ignores.
// Tests that care replace this with their own stub.
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('', { status: 404 })),
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
})
