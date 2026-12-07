import { afterEach, describe, expect, it, vi } from 'vitest'
import { alertasScreen } from './alertas.js'

afterEach(() => {
  document.body.replaceChildren()
})

describe('alertasScreen', () => {
  it('muestra solo los toques, sin menús de navegación, y permite volver a Mis escuadrones', async () => {
    const screen = alertasScreen({ onLogout: vi.fn(), api: { getProfile: vi.fn().mockResolvedValue({ nickname: 'Ana' }), listSquads: vi.fn().mockResolvedValue([]) } })
    document.body.replaceChildren(screen)
    await new Promise((resolve) => setTimeout(resolve))

    expect(screen.querySelector('h1').textContent).toBe('Alertas y toques')
    expect(screen.querySelector('aside')).toBeNull()
    expect(screen.querySelector('nav[aria-label="Secciones"]')).toBeNull()
    const volver = screen.querySelector('header a[aria-label="Volver a mis escuadrones"]')
    expect(volver.getAttribute('href')).toBe('/escuadrones')
    expect(volver.hasAttribute('data-link')).toBe(true)
    expect(volver.querySelector('svg')).not.toBeNull()
    expect(volver.parentElement.classList.contains('lg:hidden')).toBe(false)
    expect(screen.querySelector('[data-toques]')).not.toBeNull()
    expect(screen.querySelector('[data-avisos]')).toBeNull()
  })
})
