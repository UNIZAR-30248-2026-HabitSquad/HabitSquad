import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearSession, saveSession } from '../session.js'
import { rachaApagadaScreen } from './rachaApagada.js'

const squadPath = '/api/escuadrones/7/'
const salvavidasPath = '/api/escuadrones/7/salvavidas/'
const apagada = {
  id: 7,
  nombre: 'Lectores',
  racha: 0,
  salvavidas_disponible: true,
  salvavidas_racha_recuperable: 6,
  salvavidas_usado_este_mes: false,
  miembros: [],
}
const gastada = { ...apagada, salvavidas_disponible: false, salvavidas_racha_recuperable: null, salvavidas_usado_este_mes: true }
const response = (status, data) => ({ ok: status < 400, status, json: async () => data })

describe('pantalla «Racha apagada»', () => {
  let estado
  let salvavidas
  let fetchMock
  let page

  beforeEach(() => {
    saveSession({ access: 'access', refresh: 'refresh' })
    window.history.replaceState({}, '', '/escuadrones/racha?id=7')
    estado = apagada
    fetchMock = vi.fn(async (path, options = {}) => {
      if (path === squadPath && !options.method) return response(200, estado)
      if (path === salvavidasPath && options.method === 'POST') return salvavidas()
      throw new Error(`Petición inesperada: ${path}`)
    })
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    clearSession()
    document.body.replaceChildren()
    window.history.replaceState({}, '', '/')
    vi.unstubAllGlobals()
  })

  async function mount() {
    page = rachaApagadaScreen()
    document.body.replaceChildren(page)
    await vi.waitFor(() => expect(usar()).toBeDefined())
  }
  const usar = () => [...page.querySelectorAll('button')].find((node) => node.textContent === 'Usar salvavidas')
  const aviso = () => page.querySelector('[role="status"]').textContent
  const posts = () => fetchMock.mock.calls.filter(([, options]) => options?.method === 'POST')
  const gets = () => fetchMock.mock.calls.filter(([path, options]) => path === squadPath && !options?.method)

  it('muestra los días recuperables y los usos que quedan este mes', async () => {
    await mount()

    expect(gets()).toHaveLength(1)
    expect(page.textContent).toContain('Racha apagada')
    expect(page.textContent).toContain('Recupera la racha de 6 días hoy antes de las 23:59 (hora peninsular).')
    expect(page.textContent).toContain('1 de 1 usos disponibles este mes')
    expect(usar().disabled).toBe(false)
  })

  it('sin usos este mes deja «Usar salvavidas» desactivado', async () => {
    estado = gastada
    await mount()

    expect(page.textContent).toContain('0 de 1 usos disponibles este mes')
    expect(page.textContent).toContain('Ahora mismo el escuadrón no puede recuperar la racha.')
    expect(usar().disabled).toBe(true)
  })

  it('«Usar salvavidas» envía el POST, se desactiva mientras espera y muestra la racha recuperada', async () => {
    let responder
    salvavidas = () => new Promise((resolve) => { responder = resolve })
    await mount()

    usar().click()

    expect(usar().disabled).toBe(true)
    expect(aviso()).toBe('Recuperando la racha…')
    expect(posts()).toHaveLength(1)
    const [path, options] = posts()[0]
    expect(path).toBe(salvavidasPath)
    expect(options.body).toBeUndefined()
    expect(options.headers.get('Authorization')).toBe('Bearer access')

    responder(response(200, { racha: 6, salvavidas_disponible: false, salvavidas_racha_recuperable: null, salvavidas_usado_este_mes: true }))
    await vi.waitFor(() => expect(aviso()).toBe('¡Racha recuperada!'))
    expect(page.textContent).toContain('Racha activa')
    expect(page.textContent).toContain('Tu escuadrón lleva 6 días de racha.')
    expect(page.textContent).toContain('0 de 1 usos disponibles este mes')
    expect(usar().disabled).toBe(true)
  })

  it('si otro miembro ya lo ha usado, vuelve a pedir el estado y actualiza los usos del mes', async () => {
    salvavidas = async () => {
      estado = gastada
      return response(409, { detail: 'Este escuadrón ya usó el salvavidas este mes.' })
    }
    await mount()

    usar().click()

    await vi.waitFor(() => expect(aviso()).toBe('Este escuadrón ya usó el salvavidas este mes.'))
    expect(gets()).toHaveLength(2)
    expect(page.textContent).toContain('0 de 1 usos disponibles este mes')
    expect(usar().disabled).toBe(true)
  })
})
