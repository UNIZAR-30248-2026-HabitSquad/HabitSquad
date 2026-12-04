import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api.js'
import { MENSAJE_PREDETERMINADO } from '../components/alertas/muestraAviso.js'
import { guard, routes } from '../routes.js'
import { saveSession } from '../session.js'
import { personalizarAlertasScreen } from './personalizarAlertas.js'

const perfil = { id: 1, nickname: 'Ana', foto_url: null, hora_aviso: '21:30', mensaje_aviso: null }
let api

beforeEach(() => {
  api = {
    getProfile: vi.fn().mockResolvedValue({ ...perfil }),
    updateProfile: vi.fn(async (cambios) => ({ ...perfil, ...cambios })),
  }
})

afterEach(() => {
  document.body.replaceChildren()
  localStorage.clear()
  window.history.replaceState({}, '', '/')
  vi.unstubAllGlobals()
})

function iniciar(opciones = {}) {
  const root = personalizarAlertasScreen({ api, ...opciones })
  document.body.replaceChildren(root)
  return root
}

async function montar(mensaje = null) {
  api.getProfile.mockResolvedValue({ ...perfil, mensaje_aviso: mensaje })
  const root = iniciar()
  await vi.waitFor(() => expect(campo(root).disabled).toBe(false))
  return root
}

const campo = (root) => root.querySelector('[name="mensaje_aviso"]')
const guardar = (root) => root.querySelector('button[type="submit"]')
const restablecer = (root) => [...root.querySelectorAll('button')].find((boton) => boton.textContent === 'Usar texto predeterminado')
const estado = (root) => root.querySelector('[role="status"]').textContent
const vistaPrevia = (root) => root.querySelector('figure')

function escribir(root, texto) {
  campo(root).value = texto
  campo(root).dispatchEvent(new Event('input', { bubbles: true }))
}

function enviar(root) {
  root.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }))
}

describe('personalización del texto de las alertas', () => {
  it('protege la ruta y conserva el destino tras iniciar sesión', () => {
    window.history.replaceState({}, '', '/alertas/personalizar')
    const ruta = routes.find(({ path }) => path === '/alertas/personalizar')
    expect(ruta.title).toBe('Texto de las alertas')
    expect(guard(ruta)).toBe('/login?siguiente=%2Falertas%2Fpersonalizar')
    saveSession({ access: 'access', refresh: 'refresh' })
    expect(guard(ruta)).toBeNull()
  })

  it('bloquea la edición hasta cargar el mensaje guardado', async () => {
    let resolver
    api.getProfile.mockImplementation(() => new Promise((resolve) => { resolver = resolve }))
    const root = iniciar()
    expect(estado(root)).toBe('Cargando tu mensaje…')
    expect(campo(root).disabled).toBe(true)
    expect(guardar(root).disabled).toBe(true)
    expect(restablecer(root).disabled).toBe(true)
    expect(root.querySelector('form').getAttribute('aria-busy')).toBe('true')
    enviar(root)
    expect(api.updateProfile).not.toHaveBeenCalled()

    resolver({ ...perfil, mensaje_aviso: '¡Vamos, Ana!' })
    await vi.waitFor(() => expect(campo(root).value).toBe('¡Vamos, Ana!'))
    expect(api.getProfile).toHaveBeenCalledOnce()
    expect(root.querySelector('form').getAttribute('aria-busy')).toBe('false')
  })

  it('muestra el texto predeterminado cuando no hay personalización', async () => {
    const root = await montar()
    expect(root.querySelector('h1').textContent).toBe('Texto de las alertas')
    expect(campo(root).value).toBe('')
    expect(vistaPrevia(root).textContent).toContain(MENSAJE_PREDETERMINADO)
    expect(root.textContent).toContain('Estás usando el mensaje predeterminado.')
    expect(root.querySelector('label').htmlFor).toBe(campo(root).id)
    expect(guardar(root).disabled).toBe(true)
    expect(restablecer(root).disabled).toBe(true)
  })

  it('carga el mensaje personal y la identidad de la cuenta sin peticiones duplicadas', async () => {
    const root = await montar('¡Tu racha te espera!')
    expect(campo(root).value).toBe('¡Tu racha te espera!')
    expect(vistaPrevia(root).textContent).toContain('¡Tu racha te espera!')
    expect(root.textContent).toContain('Este es tu mensaje guardado.')
    expect(root.querySelector('header').textContent).toContain('Ana')
    expect(api.getProfile).toHaveBeenCalledOnce()
    expect(api.updateProfile).not.toHaveBeenCalled()
  })

  it('actualiza vista previa, contador y cambios pendientes sin guardar automáticamente', async () => {
    const root = await montar()
    escribir(root, '  ¡Vamos!  ')
    expect(vistaPrevia(root).textContent).toContain('¡Vamos!')
    expect(root.querySelector('#alertas-mensaje-contador').textContent).toBe('7 / 150 caracteres')
    expect(root.textContent).toContain('Tienes cambios sin guardar.')
    expect(guardar(root).disabled).toBe(false)
    expect(api.updateProfile).not.toHaveBeenCalled()
    expect(campo(root).getAttribute('aria-describedby').split(' ').every((id) => root.querySelector(`#${id}`))).toBe(true)
  })

  it('muestra el texto como contenido, sin interpretar HTML', async () => {
    const root = await montar()
    escribir(root, '<img src=x onerror=alert(1)>')
    expect(vistaPrevia(root).textContent).toContain('<img src=x onerror=alert(1)>')
    expect(vistaPrevia(root).querySelectorAll('img')).toHaveLength(1)
  })

  it('guarda solo el mensaje normalizado y usa la respuesta del servidor', async () => {
    const root = await montar()
    api.updateProfile.mockResolvedValue({ ...perfil, mensaje_aviso: 'Mensaje confirmado' })
    escribir(root, '  ¡Sube tu prueba!  ')
    enviar(root)
    await vi.waitFor(() => expect(estado(root)).toBe('Mensaje de aviso actualizado.'))
    expect(api.updateProfile).toHaveBeenCalledExactlyOnceWith({ mensaje_aviso: '¡Sube tu prueba!' })
    expect(campo(root).value).toBe('Mensaje confirmado')
    expect(vistaPrevia(root).textContent).toContain('Mensaje confirmado')
    expect(guardar(root).disabled).toBe(true)
    expect(root.textContent).not.toContain('Tienes cambios sin guardar.')
  })

  it.each([
    ['letras', 'a'.repeat(150)],
    ['emojis', '🔥'.repeat(150)],
    ['espacios exteriores', `  ${'a'.repeat(150)}  `],
  ])('acepta 150 caracteres tras normalizar: %s', async (_caso, texto) => {
    const root = await montar()
    escribir(root, texto)
    expect(root.querySelector('#alertas-mensaje-contador').textContent).toBe('150 / 150 caracteres')
    enviar(root)
    await vi.waitFor(() => expect(estado(root)).toBe('Mensaje de aviso actualizado.'))
    expect(api.updateProfile).toHaveBeenCalledWith({ mensaje_aviso: texto.trim() })
  })

  it.each([
    ['letras', 'a'.repeat(151)],
    ['emojis', '🔥'.repeat(151)],
  ])('rechaza más de 150 caracteres antes de llamar a la API: %s', async (_caso, texto) => {
    const root = await montar()
    escribir(root, texto)
    enviar(root)
    expect(api.updateProfile).not.toHaveBeenCalled()
    expect(root.querySelector('#alertas-mensaje-error').textContent).toBe('El mensaje de aviso admite como máximo 150 caracteres.')
    expect(campo(root).getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(campo(root))

    escribir(root, 'Texto válido')
    expect(campo(root).getAttribute('aria-invalid')).toBe('false')
    expect(root.querySelector('#alertas-mensaje-error').textContent).toBe('')
  })

  it('restaura la vista previa predeterminada y solo persiste al guardar', async () => {
    const root = await montar('Texto personal')
    restablecer(root).click()
    expect(campo(root).value).toBe('')
    expect(document.activeElement).toBe(campo(root))
    expect(vistaPrevia(root).textContent).toContain(MENSAJE_PREDETERMINADO)
    expect(api.updateProfile).not.toHaveBeenCalled()
    expect(root.textContent).toContain('Tienes cambios sin guardar.')
    enviar(root)
    await vi.waitFor(() => expect(estado(root)).toBe('Mensaje predeterminado restaurado.'))
    expect(api.updateProfile).toHaveBeenCalledWith({ mensaje_aviso: null })
    expect(guardar(root).disabled).toBe(true)
  })

  it.each(['', '   ', '\n\t  '])('envía null al borrar o dejar solo espacios: %j', async (texto) => {
    const root = await montar('Texto personal')
    escribir(root, texto)
    enviar(root)
    await vi.waitFor(() => expect(estado(root)).toBe('Mensaje predeterminado restaurado.'))
    expect(api.updateProfile).toHaveBeenCalledWith({ mensaje_aviso: null })
  })

  it('evita guardar si el mensaje no ha cambiado', async () => {
    const root = await montar('Texto personal')
    escribir(root, '  Texto personal  ')
    expect(guardar(root).disabled).toBe(true)
    enviar(root)
    expect(api.updateProfile).not.toHaveBeenCalled()
  })

  it('bloquea los controles y evita envíos duplicados mientras guarda', async () => {
    let resolver
    api.updateProfile.mockImplementation(() => new Promise((resolve) => { resolver = resolve }))
    const root = await montar()
    escribir(root, 'Nuevo mensaje')
    enviar(root)
    enviar(root)
    expect(api.updateProfile).toHaveBeenCalledOnce()
    expect(guardar(root).textContent).toBe('Guardando…')
    expect(campo(root).disabled).toBe(true)
    expect(restablecer(root).disabled).toBe(true)
    expect(guardar(root).disabled).toBe(true)
    expect(root.querySelector('form').getAttribute('aria-busy')).toBe('true')
    resolver({ ...perfil, mensaje_aviso: 'Nuevo mensaje' })
    await vi.waitFor(() => expect(estado(root)).toBe('Mensaje de aviso actualizado.'))
    expect(campo(root).disabled).toBe(false)
    expect(root.querySelector('form').getAttribute('aria-busy')).toBe('false')
  })

  it('muestra la validación del servidor en el campo y conserva el borrador', async () => {
    api.updateProfile.mockRejectedValue(new ApiError(400, { mensaje_aviso: ['Revisa el mensaje.'] }))
    const root = await montar('Anterior')
    escribir(root, 'Mi borrador')
    enviar(root)
    await vi.waitFor(() => expect(root.querySelector('#alertas-mensaje-error').textContent).toBe('Revisa el mensaje.'))
    expect(campo(root).value).toBe('Mi borrador')
    expect(campo(root).getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(campo(root))
    expect(estado(root)).toBe('')
    expect(guardar(root).disabled).toBe(false)
  })

  it('conserva el borrador tras un fallo de red y permite reintentar el guardado', async () => {
    const root = await montar('Anterior')
    api.updateProfile.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    escribir(root, 'Mi borrador')
    enviar(root)
    await vi.waitFor(() => expect(root.textContent).toContain('Comprueba la conexión e inténtalo de nuevo.'))
    expect(campo(root).value).toBe('Mi borrador')
    expect(campo(root).disabled).toBe(false)
    expect(estado(root)).toBe('')
    enviar(root)
    await vi.waitFor(() => expect(estado(root)).toBe('Mensaje de aviso actualizado.'))
    expect(api.updateProfile).toHaveBeenCalledTimes(2)
    expect(root.querySelectorAll('[role="alert"]:not(:empty)')).toHaveLength(0)
  })

  it('muestra los errores generales del servidor sin anunciar un guardado', async () => {
    const root = await montar()
    api.updateProfile.mockRejectedValue(new ApiError(429))
    escribir(root, 'Mensaje nuevo')
    enviar(root)
    await vi.waitFor(() => expect(root.textContent).toContain('Has hecho demasiados intentos.'))
    expect(estado(root)).toBe('')
    expect(campo(root).value).toBe('Mensaje nuevo')
  })

  it('permite reintentar una carga fallida sin poder sobrescribir el mensaje desconocido', async () => {
    api.getProfile.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const root = iniciar()
    await vi.waitFor(() => expect(root.textContent).toContain('No se ha podido cargar tu mensaje.'))
    expect(campo(root).disabled).toBe(true)
    expect(guardar(root).disabled).toBe(true)
    expect(root.querySelector('form').getAttribute('aria-busy')).toBe('false')
    enviar(root)
    expect(api.updateProfile).not.toHaveBeenCalled()
    api.getProfile.mockResolvedValue({ ...perfil, mensaje_aviso: 'Mensaje recuperado' })
    ;[...root.querySelectorAll('button')].find((boton) => boton.textContent === 'Reintentar').click()
    await vi.waitFor(() => expect(campo(root).disabled).toBe(false))
    expect(campo(root).value).toBe('Mensaje recuperado')
    expect(vistaPrevia(root).textContent).toContain('Mensaje recuperado')
    expect(root.textContent).not.toContain('No se ha podido cargar tu mensaje.')
    expect(root.querySelector('header').textContent).toContain('Ana')
  })

  it('ofrece enlaces de regreso a alertas sin guardar el borrador', async () => {
    const root = await montar()
    escribir(root, 'Sin guardar')
    const enlaces = root.querySelectorAll('a[href="/alertas"][data-link]')
    expect(enlaces).toHaveLength(2)
    expect(enlaces[0].getAttribute('aria-label')).toBe('Volver a alertas')
    expect(api.updateProfile).not.toHaveBeenCalled()
  })

  it('persiste mediante PATCH autenticado y carga el resultado al volver a entrar', async () => {
    saveSession({ access: 'access', refresh: 'refresh' })
    const respuesta = (datos) => ({ ok: true, status: 200, json: async () => datos })
    const actualizado = { ...perfil, mensaje_aviso: 'Mi mensaje persistido' }
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(respuesta(perfil))
      .mockResolvedValueOnce(respuesta(actualizado))
      .mockResolvedValueOnce(respuesta(actualizado)))
    const root = iniciar({ api: undefined })
    await vi.waitFor(() => expect(campo(root).disabled).toBe(false))
    escribir(root, ' Mi mensaje persistido ')
    enviar(root)
    await vi.waitFor(() => expect(estado(root)).toBe('Mensaje de aviso actualizado.'))
    const [ruta, opciones] = fetch.mock.calls[1]
    expect(ruta).toBe('/api/perfil/')
    expect(opciones.method).toBe('PATCH')
    expect(opciones.headers.get('Authorization')).toBe('Bearer access')
    expect(JSON.parse(opciones.body)).toEqual({ mensaje_aviso: 'Mi mensaje persistido' })

    const segunda = iniciar({ api: undefined })
    await vi.waitFor(() => expect(campo(segunda).value).toBe('Mi mensaje persistido'))
    expect(vistaPrevia(segunda).textContent).toContain('Mi mensaje persistido')
    expect(fetch).toHaveBeenCalledTimes(3)
  })
})
