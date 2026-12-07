import { afterEach, describe, expect, it, vi } from 'vitest'
import { toquesEscuadronScreen } from './toquesEscuadron.js'

afterEach(() => { document.body.replaceChildren(); sessionStorage.clear() })

describe('toquesEscuadronScreen', () => {
  it('es la pestaña Toques del escuadrón: marca la sección y carga ese escuadrón sin selector', async () => {
    const api = {
      getProfile: vi.fn().mockResolvedValue({ nickname: 'Ana' }),
      listSquads: vi.fn().mockResolvedValue([{ id: 7, nombre: 'Imparables' }, { id: 8, nombre: 'Lectores' }]),
      getSquad: vi.fn().mockResolvedValue({ miembros: [{ usuario_id: 2, nickname: 'Álex', habito: { opcion: 'leer' } }] }),
      sendTouch: vi.fn(),
    }
    const screen = toquesEscuadronScreen({ id: '8', api, conectar: () => ({ cerrar: vi.fn() }) })
    document.body.replaceChildren(screen)

    expect(screen.querySelector('h1').textContent).toBe('Toques')
    const actual = screen.querySelector('aside [aria-current="page"]')
    expect(actual.textContent).toBe('Toques')
    expect(actual.getAttribute('href')).toBe('/escuadrones/toques?id=8')
    await vi.waitFor(() => expect(screen.querySelector('input[value="2"]')).not.toBeNull())
    expect(api.getSquad).toHaveBeenCalledExactlyOnceWith('8')
    expect(screen.querySelector('select').closest('div').hidden).toBe(true)
  })
})
