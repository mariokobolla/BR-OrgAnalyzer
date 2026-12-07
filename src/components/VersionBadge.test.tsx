// @vitest-environment jsdom
import type { ReactElement } from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BuildInfo } from '../utils/buildInfo.ts'
import { VersionBadge } from './VersionBadge.tsx'

const INFO: BuildInfo = { version: 'v1.2.3', builtAt: '07.12.2026 12:15', note: 'Testfassung' }
const COPY_TEXT = 'BR-OrgBoard v1.2.3 (07.12.2026 12:15)'

describe('VersionBadge', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.useRealTimers()
    Reflect.deleteProperty(navigator, 'clipboard')
    Reflect.deleteProperty(document, 'execCommand')
  })

  const show = (ui: ReactElement = <VersionBadge info={INFO} />) => act(() => root.render(ui))
  const copyButton = () => container.querySelector<HTMLButtonElement>('button[aria-label="Versionsangabe kopieren"]')!
  const statusRegion = () => container.querySelector('[role="status"]')!
  const clickCopy = () =>
    act(async () => {
      copyButton().click()
    })
  const provideClipboard = (writeText: (text: string) => Promise<void>) =>
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

  it('zeigt Version und Zeitpunkt; der Tooltip nennt die Anmerkung', () => {
    show()

    expect(container.textContent).toContain('v1.2.3 · 07.12.2026 12:15')
    expect(container.querySelector('[title*="Testfassung"]')).not.toBeNull()
    expect(statusRegion().getAttribute('aria-live')).toBe('polite')
    expect(statusRegion().textContent).toBe('')
  })

  it('kopiert über die Clipboard-API, meldet "✓ Kopiert!" und blendet die Meldung nach 2,5 s wieder aus', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    provideClipboard(writeText)
    show()

    await clickCopy()
    expect(writeText).toHaveBeenCalledWith(COPY_TEXT)
    expect(statusRegion().textContent).toBe('✓ Kopiert!')
    // Die Versionsangabe bleibt als Platzhalter stehen, damit der Badge nicht schmaler oder breiter wird.
    expect(container.textContent).toContain('v1.2.3 · 07.12.2026 12:15')

    act(() => {
      vi.advanceTimersByTime(2499)
    })
    expect(statusRegion().textContent).toBe('✓ Kopiert!')
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(statusRegion().textContent).toBe('')
  })

  it('kopiert ohne Clipboard-API (z. B. file:///) über ein verstecktes Textfeld und räumt es danach weg', async () => {
    let selectedText: string | undefined
    document.execCommand = vi.fn(() => {
      selectedText = document.querySelector('textarea')?.value
      return true
    })
    show()

    await clickCopy()

    expect(document.execCommand).toHaveBeenCalledWith('copy')
    expect(selectedText).toBe(COPY_TEXT)
    expect(document.querySelector('textarea')).toBeNull()
    expect(statusRegion().textContent).toBe('✓ Kopiert!')
  })

  it('weicht auf das Textfeld aus, wenn die Clipboard-API die Berechtigung verweigert', async () => {
    provideClipboard(vi.fn().mockRejectedValue(new Error('NotAllowedError')))
    document.execCommand = vi.fn(() => true)
    show()

    await clickCopy()

    expect(document.execCommand).toHaveBeenCalledWith('copy')
    expect(statusRegion().textContent).toBe('✓ Kopiert!')
  })

  it('meldet, wenn auch der Rückfall nicht kopieren kann', async () => {
    document.execCommand = vi.fn(() => false)
    show()

    await clickCopy()

    expect(statusRegion().textContent).toBe('Kopieren nicht möglich')
  })

  it('legt das Textfeld in den umgebenden Dialog, weil außerhalb eines modalen Dialogs alles inert ist', async () => {
    let textareaDialog: Element | null | undefined
    document.execCommand = vi.fn(() => {
      textareaDialog = document.querySelector('textarea')?.closest('dialog')
      return true
    })
    show(
      <dialog open>
        <VersionBadge info={INFO} />
      </dialog>,
    )

    await clickCopy()

    expect(textareaDialog).toBe(container.querySelector('dialog'))
  })
})
