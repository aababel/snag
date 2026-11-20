import { fireEvent, screen, waitFor } from '@testing-library/react'
import { DATA_KEY } from '../../data/DataProvider'
import { createSeedData, parseSnagData } from '../../domain'
import { fixedClock } from '../../shared/test/factories'
import { renderApp } from '../../shared/test/renderApp'
import { createExport, parseImport } from './backup'

function chooseFile(contents: string, name = 'backup.json') {
  const input = screen.getByLabelText('Import a backup') as HTMLInputElement
  const file = new File([contents], name, { type: 'application/json' })
  fireEvent.change(input, { target: { files: [file] } })
}

async function storedLists(store: ReturnType<typeof renderApp>['store']) {
  const read = await store.read(DATA_KEY, parseSnagData)
  return read.ok && read.value ? read.value.lists.map((l) => l.name) : null
}

describe('export', () => {
  it('downloads a backup that can be imported again', async () => {
    renderApp('/settings')
    await screen.findByRole('heading', { name: 'Your data' })

    let blob: Blob | undefined
    const create = vi.fn((b: Blob) => {
      blob = b
      return 'blob:test'
    })
    URL.createObjectURL = create
    URL.revokeObjectURL = vi.fn()
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined)

    fireEvent.click(screen.getByRole('button', { name: 'Export a backup' }))

    expect(click).toHaveBeenCalledOnce()
    expect(blob).toBeDefined()
    const parsed = parseImport(await (blob as Blob).text(), '2026-11-19')
    expect(parsed.ok && parsed.value.data.products).toHaveLength(7)
    click.mockRestore()
  })
})

describe('import', () => {
  it('asks for confirmation and then replaces the data', async () => {
    const { store } = renderApp('/settings')
    await screen.findByRole('heading', { name: 'Your data' })

    const backup = createSeedData(fixedClock)
    const [first] = backup.lists
    if (!first) throw new Error('seed has a list')
    backup.lists[0] = { ...first, name: 'From a backup' }
    chooseFile(createExport(backup, '2026-11-01T10:00:00.000Z'))

    expect(await screen.findByText(/made on Nov 1, 2026/)).toBeInTheDocument()
    expect(
      screen.getByText(/replaces everything currently on this device/),
    ).toBeInTheDocument()
    // Nothing changed yet.
    expect(await storedLists(store)).toEqual(['Christmas 2026'])

    fireEvent.click(screen.getByRole('button', { name: 'Replace my data' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/replaced/i)
    await waitFor(async () =>
      expect(await storedLists(store)).toEqual(['From a backup']),
    )
  })

  it('cancelling leaves the data alone', async () => {
    const { store } = renderApp('/settings')
    await screen.findByRole('heading', { name: 'Your data' })
    chooseFile(
      createExport(createSeedData(fixedClock), '2026-11-01T10:00:00.000Z'),
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('button', { name: 'Replace my data' })).toBeNull()
    expect(await storedLists(store)).toEqual(['Christmas 2026'])
  })

  it.each([
    ['not json at all', /not valid JSON/],
    ['{"app":"snag"}', /not a Snag backup/],
  ])('rejects %s and keeps the current data', async (contents, message) => {
    const { store } = renderApp('/settings')
    await screen.findByRole('heading', { name: 'Your data' })
    chooseFile(contents)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(message)
    expect(alert).toHaveTextContent(/has not been changed/)
    expect(screen.queryByRole('button', { name: 'Replace my data' })).toBeNull()
    expect(await storedLists(store)).toEqual(['Christmas 2026'])
  })
})
