import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api.js'
import { controlesAvisos } from './controlesAvisos.js'

function almacenFalso(inicial = {}) {
  const datos = new Map(Object.entries(inicial))
  return {
    getItem: (clave) => datos.get(clave) ?? null,
    setItem: (clave, valor) => datos.set(clave, String(valor)),
    removeItem: (clave) => datos.delete(clave),
    datos,
  }
}

function avisosFalsos(estado = 'desactivado') {
  return {
    consultar: vi.fn().mockResolvedValue(estado),
    activar: vi.fn().mockResolvedValue('activado'),
    desactivar: vi.fn().mockResolvedValue('desactivado'),
  }
}

async function montar({ estado, avisos = avisosFalsos(estado), almacen = almacenFalso() } = {}) {
  const screen = controlesAvisos({ avisos, almacen })
  document.body.replaceChildren(screen)
  await new Promise((resolve) => setTimeout(resolve))
  return { screen, avisos, almacen }
}

const titulo = (screen) => screen.querySelector('[data-avisos] h2').textContent
const botones = (screen) => [...screen.querySelectorAll('[data-avisos] button')].map((boton) => boton.textContent)
const pulsar = (screen, texto) => [...screen.querySelectorAll('[data-avisos] button')].find((boton) => boton.textContent === texto).click()
const estadoTexto = (screen) => screen.querySelector('[data-avisos] [role="status"]').textContent
const errorTexto = (screen) => screen.querySelector('[data-avisos] [role="alert"]').textContent

afterEach(() => {
  document.body.replaceChildren()
})

describe('controlesAvisos', () => {
  it('mientras comprueba los avisos no ofrece acciones', () => {
    const avisos = { ...avisosFalsos(), consultar: vi.fn(() => new Promise(() => {})) }
    const screen = controlesAvisos({ avisos, almacen: almacenFalso() })

    expect(titulo(screen)).toBe('Que no se te pase la prueba')
    expect(screen.textContent).toContain('Comprobando los avisos de este navegador…')
    expect(botones(screen)).toEqual([])
  })

  it('sin avisos ofrece activarlos o dejarlo para luego', async () => {
    const { screen } = await montar({ estado: 'desactivado' })

    expect(titulo(screen)).toBe('Que no se te pase la prueba')
    expect(botones(screen)).toEqual(['Activar avisos', 'Ahora no'])
  })

  it('al activar desactiva los botones mientras tanto y confirma al terminar', async () => {
    let terminar
    const avisos = { ...avisosFalsos('desactivado'), activar: vi.fn(() => new Promise((resolve) => { terminar = resolve })) }
    const { screen } = await montar({ avisos })

    pulsar(screen, 'Activar avisos')
    expect(botones(screen)).toEqual(['Activando…', 'Ahora no'])
    expect([...screen.querySelectorAll('[data-avisos] button')].every((boton) => boton.disabled)).toBe(true)
    screen.querySelector('[data-avisos] button').click()
    expect(avisos.activar).toHaveBeenCalledOnce()

    terminar('activado')
    await vi.waitFor(() => expect(titulo(screen)).toBe('Avisos activados'))
    expect(estadoTexto(screen)).toBe('Avisos activados en este navegador.')
    expect(botones(screen)).toEqual(['Desactivar avisos'])
    expect(document.activeElement).toBe(screen.querySelector('[data-avisos] h2'))
  })

  it('si se cierra la petición de permiso sin elegir no confirma nada', async () => {
    const avisos = avisosFalsos('desactivado')
    avisos.activar.mockResolvedValue('desactivado')
    const { screen } = await montar({ avisos })

    pulsar(screen, 'Activar avisos')
    await vi.waitFor(() => expect(botones(screen)).toEqual(['Activar avisos', 'Ahora no']))
    expect(estadoTexto(screen)).toBe('')
  })

  it('si se bloquea el permiso explica cómo permitirlo y deja volver a comprobar', async () => {
    const avisos = avisosFalsos('desactivado')
    avisos.activar.mockResolvedValue('bloqueado')
    const { screen } = await montar({ avisos })

    pulsar(screen, 'Activar avisos')
    await vi.waitFor(() => expect(titulo(screen)).toBe('Has bloqueado los avisos'))
    expect(screen.textContent).toContain('permite las notificaciones de HabitSquad en los ajustes del navegador')
    expect(botones(screen)).toEqual(['Volver a comprobar'])

    avisos.consultar.mockResolvedValue('activado')
    pulsar(screen, 'Volver a comprobar')
    await vi.waitFor(() => expect(titulo(screen)).toBe('Avisos activados'))
  })

  it('si falla la comprobación sigue bloqueado y lo dice', async () => {
    const avisos = avisosFalsos('bloqueado')
    const { screen } = await montar({ avisos })

    avisos.consultar.mockRejectedValue(new TypeError('Failed to fetch'))
    pulsar(screen, 'Volver a comprobar')
    await vi.waitFor(() => expect(errorTexto(screen)).toBe('No se han podido comprobar los avisos. Comprueba la conexión e inténtalo de nuevo.'))
    expect(titulo(screen)).toBe('Has bloqueado los avisos')
  })

  it('si el servidor no tiene avisos configurados lo explica y sigue sin activar', async () => {
    const avisos = avisosFalsos('desactivado')
    avisos.activar.mockRejectedValue(new ApiError(503, { detail: 'La clave pública VAPID no está configurada.' }))
    const { screen } = await montar({ avisos })

    pulsar(screen, 'Activar avisos')
    await vi.waitFor(() => expect(errorTexto(screen)).toBe('Los avisos no están disponibles ahora mismo. Inténtalo más tarde.'))
    expect(botones(screen)).toEqual(['Activar avisos', 'Ahora no'])
  })

  it('si falla la conexión al activar pide reintentarlo', async () => {
    const avisos = avisosFalsos('desactivado')
    avisos.activar.mockRejectedValue(new TypeError('Failed to fetch'))
    const { screen } = await montar({ avisos })

    pulsar(screen, 'Activar avisos')
    await vi.waitFor(() => expect(errorTexto(screen)).toBe('No se han podido activar los avisos. Comprueba la conexión e inténtalo de nuevo.'))
  })

  it('«Ahora no» se recuerda en este navegador hasta que se activan', async () => {
    const almacen = almacenFalso()
    const primera = await montar({ almacen })

    pulsar(primera.screen, 'Ahora no')
    expect(titulo(primera.screen)).toBe('Sin avisos por ahora')
    expect(botones(primera.screen)).toEqual(['Activar avisos'])
    expect(document.activeElement).toBe(primera.screen.querySelector('[data-avisos] h2'))

    const segunda = await montar({ almacen })
    expect(titulo(segunda.screen)).toBe('Sin avisos por ahora')

    pulsar(segunda.screen, 'Activar avisos')
    await vi.waitFor(() => expect(titulo(segunda.screen)).toBe('Avisos activados'))
    expect(almacen.datos.size).toBe(0)
  })

  it('con los avisos activados deja desactivarlos', async () => {
    const { screen, avisos } = await montar({ estado: 'activado' })

    expect(titulo(screen)).toBe('Avisos activados')
    pulsar(screen, 'Desactivar avisos')
    expect(botones(screen)).toEqual(['Desactivando…'])

    await vi.waitFor(() => expect(estadoTexto(screen)).toBe('Avisos desactivados.'))
    expect(avisos.desactivar).toHaveBeenCalledOnce()
    expect(botones(screen)).toEqual(['Activar avisos', 'Ahora no'])
  })

  it('si no se pueden desactivar siguen activados', async () => {
    const avisos = avisosFalsos('activado')
    avisos.desactivar.mockRejectedValue(new TypeError('Failed to fetch'))
    const { screen } = await montar({ avisos })

    pulsar(screen, 'Desactivar avisos')
    await vi.waitFor(() => expect(errorTexto(screen)).toBe('No se han podido desactivar los avisos. Comprueba la conexión e inténtalo de nuevo.'))
    expect(botones(screen)).toEqual(['Desactivar avisos'])
  })

  it('en un navegador sin Web Push explica cómo recibirlos', async () => {
    const { screen } = await montar({ estado: 'no-soportado' })

    expect(titulo(screen)).toBe('Este navegador no admite avisos')
    expect(screen.textContent).toContain('añade HabitSquad a la pantalla de inicio')
    expect(botones(screen)).toEqual([])
  })

  it('sin service worker indica que no están disponibles', async () => {
    const { screen } = await montar({ estado: 'no-disponible' })

    expect(titulo(screen)).toBe('Los avisos no están disponibles')
    expect(botones(screen)).toEqual([])
  })

  it('si falla la consulta inicial ofrece activarlos', async () => {
    const avisos = avisosFalsos()
    avisos.consultar.mockRejectedValue(new Error('roto'))
    const { screen } = await montar({ avisos })

    await vi.waitFor(() => expect(botones(screen)).toEqual(['Activar avisos', 'Ahora no']))
  })
})
