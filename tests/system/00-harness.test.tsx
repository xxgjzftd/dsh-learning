import { describe, expect, it } from 'vitest'
import { installConsoleGuard } from './support/console'
import { createSystemHost } from './support/fake-host'
import { openPage, screen } from './support/harness'

installConsoleGuard()

describe('system harness', () => {
  it('renders the learning page from a real host with empty data', async () => {
    const host = await createSystemHost()
    const page = await openPage(host)

    expect(screen.getByTestId('learning-page').dataset.view).toBe('overview')
    expect(screen.getByTestId('overview-empty')).toBeTruthy()
    expect(screen.getByTestId('overview-tree-count').textContent).toBe('0')
    expect(page.state().snapshot?.revision).toBe(0)

    await host.close()
  })
})
