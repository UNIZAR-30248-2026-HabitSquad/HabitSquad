import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api.js'
import { MENSAJE_PREDETERMINADO } from '../components/alertas/muestraAviso.js'
import { guard, routes } from '../routes.js'
import { perfilScreen } from './perfil.js'
import { editarPerfilScreen } from './editarPerfil.js'
import { confirmarCorreoPerfilScreen } from './confirmarCorreoPerfil.js'

const profile = { id: 1, nickname: 'Ana', email: 'ana@example.com', email_pendiente: null, foto_url: null, hora_aviso: '20:00' }
let api
beforeEach(() => {
  api = {
    getProfile: vi.fn(async () => ({ ...profile })),
    updateProfile: vi.fn(async (changes) => ({ ...profile, ...changes })),
    uploadProfilePhoto: vi.fn(async () => ({ foto_url: 'https://example.com/foto.png' })),
    requestProfileEmail: vi.fn(async (email) => ({ email_pendiente: email.trim().toLowerCase() })),
    changeProfilePassword: vi.fn(async () => ({})),
    listSquads: vi.fn(async () => []),
    getSquad: vi.fn(),
  }
  URL.createObjectURL = vi.fn(() => 'blob:foto')
  URL.revokeObjectURL = vi.fn()
  window.scrollTo = vi.fn()
})
afterEach(() => { document.body.replaceChildren(); localStorage.clear(); vi.restoreAllMocks() })

// La pantalla usa <dialog>: jsdom no abre ni cierra diálogos.
function dialogos() {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.open = true } })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value() {
    if (!this.open) return
    this.open = false
    this.dispatchEvent(new Event('close'))
  } })
}
function memoria() {
  const datos = new Map()
  return { getItem: (clave) => datos.get(clave) ?? null, setItem: (clave, valor) => datos.set(clave, valor), removeItem: (clave) => datos.delete(clave) }
}
function avisosFalsos(estado = 'desactivado') {
  return { consultar: vi.fn().mockResolvedValue(estado), activar: vi.fn().mockResolvedValue('activado'), desactivar: vi.fn().mockResolvedValue('desactivado') }
}
const fila = (root, etiqueta) => [...root.querySelectorAll('.ep-fila')].find((nodo) => nodo.querySelector('.ep-fila-etiqueta')?.textContent === etiqueta)
const boton = (root, texto) => [...root.querySelectorAll('button')].find((control) => control.textContent.trim() === texto)
async function edit(options) {
  const root = editarPerfilScreen({ api, avisos: avisosFalsos(), almacen: memoria(), ...options })
  document.body.replaceChildren(root)
  await vi.waitFor(() => expect(fila(root, 'Nombre de usuario')).toBeDefined())
  return root
}
// Abre el formulario de una fila de la lista.
async function abrir(root, etiqueta) {
  fila(root, etiqueta).click()
  await vi.waitFor(() => expect(root.querySelector('main form')).not.toBeNull())
  return root.querySelector('main form')
}
function submit(root) {
  root.querySelector('main form').dispatchEvent(new Event('submit', { cancelable: true }))
}
function fill(root, name, value) {
  const input = root.querySelector(`[name="${name}"]`)
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
const enLista = (root) => vi.waitFor(() => expect(root.querySelector('main form')).toBeNull())

describe('perfil conectado', () => {
  it('protege perfil y edición; la confirmación es pública', () => {
    for (const path of ['/perfil', '/perfil/editar']) expect(guard(routes.find((route) => route.path === path))).toContain('/login')
    expect(guard(routes.find((route) => route.path === '/perfil/email/confirmar'))).toBeNull()
    expect(guard(routes.find((route) => route.path === '/perfil/confirmar-email'))).toBeNull()
  })
  it('muestra identidad real y hábitos sin inventar estadísticas', async () => {
    api.listSquads.mockResolvedValue([{ id: 7, nombre: 'Lectores' }])
    api.getSquad.mockResolvedValue({ id: 7, nombre: 'Lectores', miembros: [{ es_usuario: true, habito: { opcion: 'leer' }, prueba_hoy: { estado: 'cumplido' } }] })
    const root = perfilScreen({ api })
    document.body.replaceChildren(root)
    await vi.waitFor(() => expect(root.textContent).toContain('Cumplido hoy'))
    expect(root.textContent).toContain('ana@example.com')
    expect(root.querySelector('a[href="/perfil/editar"]')).not.toBeNull()
  })
  it('resume los hábitos cumplidos hoy sin contar los escuadrones sin hábito', async () => {
    api.listSquads.mockResolvedValue([{ id: 1, nombre: 'Lectores' }, { id: 2, nombre: 'Runners' }, { id: 3, nombre: 'Club' }])
    const own = (habito, estado) => ({ miembros: [{ es_usuario: true, habito, prueba_hoy: estado ? { estado } : null }] })
    const details = { 1: own({ opcion: 'leer' }, 'cumplido'), 2: own({ opcion: 'correr' }, 'pendiente'), 3: own(null, null) }
    api.getSquad.mockImplementation(async (id) => ({ id, nombre: `Escuadrón ${id}`, ...details[id] }))
    const root = perfilScreen({ api })
    document.body.replaceChildren(root)
    await vi.waitFor(() => expect(root.textContent).toContain('Hoy: 1 de 2 cumplidos'))
  })
  it('permite reintentar tras un 501 sin mostrar la lista vacía', async () => {
    api.getProfile.mockRejectedValueOnce(new ApiError(501))
    const root = editarPerfilScreen({ api, avisos: avisosFalsos(), almacen: memoria() })
    document.body.replaceChildren(root)
    await vi.waitFor(() => expect(root.textContent).toContain('El perfil todavía no está disponible'))
    expect(fila(root, 'Nombre de usuario')).toBeUndefined()
    boton(root, 'Reintentar').click()
    await vi.waitFor(() => expect(fila(root, 'Nombre de usuario')).toBeDefined())
  })
  it('separa los fallos de los hábitos de la carga del perfil', async () => {
    api.listSquads.mockRejectedValue(new Error('offline'))
    const root = perfilScreen({ api })
    document.body.replaceChildren(root)
    await vi.waitFor(() => expect(root.textContent).toContain('No se han podido cargar tus hábitos.'))
    expect(root.textContent).toContain('ana@example.com')
  })
  it('el menú de la cuenta marca el perfil también después de cargar la foto, y en la edición', async () => {
    window.history.replaceState(null, '', '/perfil')
    const root = perfilScreen({ api: { ...api, getProfile: vi.fn(async () => ({ ...profile, foto_url: 'https://example.com/ana.png' })) } })
    document.body.replaceChildren(root)
    await vi.waitFor(() => expect(root.querySelector('header img[src="https://example.com/ana.png"]')).not.toBeNull())
    expect(root.querySelectorAll('header')).toHaveLength(1)
    expect(root.querySelector('header [aria-label="Tu cuenta"]').className).toContain('ring-accent')
    expect([...root.querySelectorAll('header [aria-current]')].map((node) => node.textContent)).toEqual(['Ver perfil'])
    expect(root.querySelector('header a[data-zona="escuadrones"]')).not.toBeNull()

    window.history.replaceState(null, '', '/perfil/editar')
    const edicion = await edit()
    expect(edicion.querySelector('header [aria-current="true"]').textContent).toBe('Ver perfil')
    window.history.replaceState(null, '', '/')
  })
})

describe('edición de perfil', () => {
  beforeEach(() => {
    dialogos()
    window.history.replaceState(null, '', '/perfil/editar')
  })
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('enseña la lista con los valores guardados y abre cada formulario en su propia entrada del historial', async () => {
    const root = await edit()
    expect(fila(root, 'Nombre de usuario').textContent).toContain('Ana')
    expect(fila(root, 'Correo').textContent).toContain('ana@example.com')
    expect(fila(root, 'Hora del aviso').textContent).toContain('20:00')
    expect(fila(root, 'Texto del aviso').textContent).toContain('Predeterminado')
    await abrir(root, 'Hora del aviso')
    expect(new URLSearchParams(window.location.search).get('seccion')).toBe('hora')
    window.history.back()
    await enLista(root)
    expect(document.activeElement).toBe(fila(root, 'Hora del aviso'))
  })
  it('abre el formulario de un enlace de Mi perfil (#correo)', async () => {
    window.history.replaceState(null, '', '/perfil/editar#correo')
    const root = editarPerfilScreen({ api, avisos: avisosFalsos(), almacen: memoria() })
    document.body.replaceChildren(root)
    await vi.waitFor(() => expect(root.querySelector('main form [name="email"]')).not.toBeNull())
    expect(window.location.search).toBe('?seccion=correo')
    expect(window.location.hash).toBe('')
  })
  it('no guarda automáticamente y envía solo el nombre normalizado', async () => {
    const root = await edit()
    await abrir(root, 'Nombre de usuario')
    expect(boton(root, 'Guardar cambios').disabled).toBe(true)
    fill(root, 'nickname', '  OtraAna  ')
    expect(api.updateProfile).not.toHaveBeenCalled()
    submit(root)
    await enLista(root)
    expect(api.updateProfile).toHaveBeenCalledWith({ nickname: 'OtraAna' })
    expect(fila(root, 'Nombre de usuario').textContent).toContain('OtraAna')
    expect(root.textContent).toContain('Nombre de usuario actualizado.')
  })
  it('conserva el nombre guardado si está ocupado', async () => {
    api.updateProfile.mockRejectedValue(new ApiError(400, { nickname: ['Ese nombre ya lo usa otra persona.'] }))
    const root = await edit()
    await abrir(root, 'Nombre de usuario')
    fill(root, 'nickname', 'Ocupado')
    submit(root)
    await vi.waitFor(() => expect(root.textContent).toContain('Ese nombre ya lo usa otra persona.'))
    expect(root.querySelector('[name="nickname"]').getAttribute('aria-invalid')).toBe('true')
    expect(root.querySelector('.ep-perfil .ep-nombre').textContent).toBe('Ana')
  })
  it('rechaza el nombre vacío antes de llamar a la API', async () => {
    const root = await edit()
    await abrir(root, 'Nombre de usuario')
    fill(root, 'nickname', '   ')
    submit(root)
    expect(api.updateProfile).not.toHaveBeenCalled()
    expect(root.textContent).toContain('Escribe un nombre de usuario.')
  })
  it('pregunta antes de salir con cambios sin guardar, también con atrás del navegador', async () => {
    const root = await edit()
    await abrir(root, 'Nombre de usuario')
    fill(root, 'nickname', 'OtraAna')
    root.querySelector('[aria-label="Volver a Editar perfil"]').click()
    const salir = root.querySelector('#ep-hoja-salir').closest('dialog')
    expect(salir.open).toBe(true)
    boton(salir, 'Seguir editando').click()
    expect(root.querySelector('[name="nickname"]').value).toBe('OtraAna')

    window.history.back()
    await vi.waitFor(() => expect(salir.open).toBe(true))
    expect(root.querySelector('[name="nickname"]').value).toBe('OtraAna')
    boton(salir, 'Salir sin guardar').click()
    await enLista(root)
    expect(api.updateProfile).not.toHaveBeenCalled()
  })
  it('las horas habituales no se guardan hasta pulsar Guardar cambios', async () => {
    const root = await edit()
    await abrir(root, 'Hora del aviso')
    boton(root, '21:00').click()
    expect(root.textContent).toContain('Sin guardar: ahora sigue a las 20:00.')
    expect(api.updateProfile).not.toHaveBeenCalled()
    submit(root)
    await enLista(root)
    expect(api.updateProfile).toHaveBeenCalledWith({ hora_aviso: '21:00' })
    expect(fila(root, 'Hora del aviso').textContent).toContain('21:00')
  })
  it('activa y desactiva los avisos con el interruptor, después de explicar para qué son', async () => {
    const avisos = avisosFalsos()
    const almacen = memoria()
    const root = await edit({ avisos, almacen })
    const interruptor = root.querySelector('[role="switch"]')
    await vi.waitFor(() => expect(interruptor.getAttribute('aria-busy')).toBe('false'))
    interruptor.click()
    const hoja = root.querySelector('#ep-hoja-avisos').closest('dialog')
    expect(hoja.open).toBe(true)
    expect(hoja.textContent).toContain('a las 20:00')
    boton(hoja, 'Activar avisos').click()
    await vi.waitFor(() => expect(interruptor.getAttribute('aria-checked')).toBe('true'))
    expect(avisos.activar).toHaveBeenCalledOnce()

    interruptor.click()
    await vi.waitFor(() => expect(interruptor.getAttribute('aria-checked')).toBe('false'))
    expect(avisos.desactivar).toHaveBeenCalledOnce()

    interruptor.click()
    boton(hoja, 'Ahora no').click()
    expect(almacen.getItem('habitsquad.avisos')).toBe('ahora-no')
    expect(root.textContent).toContain('Sin avisos por ahora.')
    expect(api.updateProfile).not.toHaveBeenCalled()
  })
  it('enseña los avisos bloqueados sin interruptor y deja volver a comprobar', async () => {
    const avisos = avisosFalsos('bloqueado')
    const root = await edit({ avisos })
    await vi.waitFor(() => expect(root.textContent).toContain('Has bloqueado los avisos.'))
    expect(root.querySelector('[role="switch"]').hidden).toBe(true)
    root.querySelector('label[for="ep-avisos"]').click()
    expect(root.querySelector('#ep-hoja-avisos').closest('dialog').open).toBeFalsy()
    boton(root, 'Volver a comprobar').click()
    await vi.waitFor(() => expect(avisos.consultar).toHaveBeenCalledTimes(2))
  })
  it('no pinta el perfil que llega cuando ya has salido de la pantalla', async () => {
    let cargar
    api.getProfile.mockReturnValue(new Promise((ok) => { cargar = ok }))
    const root = editarPerfilScreen({ api, avisos: avisosFalsos(), almacen: memoria() })
    document.body.replaceChildren(root)
    document.body.replaceChildren()
    cargar({ ...profile })
    await new Promise((ok) => setTimeout(ok, 0))
    expect(fila(root, 'Nombre de usuario')).toBeUndefined()
    expect(window.scrollTo).not.toHaveBeenCalled()
  })
  it('personaliza el texto del aviso y restaura el predeterminado', async () => {
    api.getProfile.mockResolvedValue({ ...profile, mensaje_aviso: 'Mensaje anterior' })
    const root = await edit()
    const form = await abrir(root, 'Texto del aviso')
    const muestra = form.querySelector('figure')
    expect(muestra.textContent).toContain('Mensaje anterior')
    fill(root, 'mensaje_aviso', '  Hoy sumas un día más.  ')
    expect(muestra.textContent).toContain('Hoy sumas un día más.')
    submit(root)
    await enLista(root)
    expect(api.updateProfile).toHaveBeenCalledExactlyOnceWith({ mensaje_aviso: 'Hoy sumas un día más.' })
    expect(root.textContent).toContain('Mensaje de aviso actualizado.')

    const otra = await abrir(root, 'Texto del aviso')
    boton(root, 'Usar el predeterminado').click()
    expect(otra.querySelector('figure').textContent).toContain(MENSAJE_PREDETERMINADO)
    submit(root)
    await enLista(root)
    expect(api.updateProfile).toHaveBeenLastCalledWith({ mensaje_aviso: null })
    expect(fila(root, 'Texto del aviso').textContent).toContain('Predeterminado')
  })
  it('no envía un texto de más de 150 caracteres', async () => {
    const root = await edit()
    await abrir(root, 'Texto del aviso')
    fill(root, 'mensaje_aviso', 'a'.repeat(151))
    expect(root.textContent).toContain('151/150')
    submit(root)
    expect(api.updateProfile).not.toHaveBeenCalled()
    expect(root.querySelector('[name="mensaje_aviso"]').getAttribute('aria-invalid')).toBe('true')
  })
  it('no cambia el email de login hasta que se confirme', async () => {
    const root = await edit()
    await abrir(root, 'Correo')
    fill(root, 'email', 'nuevo@example.com')
    submit(root)
    await vi.waitFor(() => expect(root.textContent).toContain('Pendiente'))
    expect(root.textContent).toContain('Hasta entonces entras con ana@example.com.')
    expect(root.textContent).toContain('nuevo@example.com')
    boton(root, 'Reenviar enlace').click()
    await vi.waitFor(() => expect(api.requestProfileEmail).toHaveBeenCalledTimes(2))
    expect(api.requestProfileEmail).toHaveBeenLastCalledWith('nuevo@example.com')
    await vi.waitFor(() => expect(root.textContent).toContain('Enlace reenviado.'))
  })
  it('no envía contraseñas distintas', async () => {
    const root = await edit()
    await abrir(root, 'Contraseña')
    fill(root, 'password_actual', 'Anterior123')
    fill(root, 'password', 'Nueva123456')
    fill(root, 'password_confirm', 'Diferente123')
    submit(root)
    expect(api.changeProfilePassword).not.toHaveBeenCalled()
    expect(root.textContent).toContain('Las contraseñas no coinciden.')
  })
  it('evita envíos duplicados y no recorta la contraseña', async () => {
    let resolve
    api.changeProfilePassword.mockReturnValue(new Promise((ok) => { resolve = ok }))
    const root = await edit()
    await abrir(root, 'Contraseña')
    for (const name of ['password_actual', 'password', 'password_confirm']) fill(root, name, ' Con espacios 123 ')
    submit(root)
    submit(root)
    expect(api.changeProfilePassword).toHaveBeenCalledOnce()
    expect(api.changeProfilePassword.mock.calls[0][0].password).toBe(' Con espacios 123 ')
    resolve({})
    await enLista(root)
    expect(root.textContent).toContain('Contraseña actualizada.')
  })
  it('valida la foto, muestra vista previa y solo la sube al guardar', async () => {
    const root = await edit()
    boton(root, 'Añadir foto').click()
    const hojaFoto = root.querySelector('#ep-hoja-foto').closest('dialog')
    expect(hojaFoto.open).toBe(true)
    const input = hojaFoto.querySelector('input[type="file"]')
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['bad'], 'foto.svg', { type: 'image/svg+xml' })] })
    input.dispatchEvent(new Event('change'))
    expect(root.textContent).toContain('Elige una imagen JPEG, PNG o WebP de hasta 5 MB.')
    const photo = new File(['png'], 'foto.png', { type: 'image/png' })
    Object.defineProperty(input, 'files', { configurable: true, value: [photo] })
    input.dispatchEvent(new Event('change'))
    const vista = root.querySelector('#ep-hoja-vista').closest('dialog')
    expect(vista.open).toBe(true)
    expect(vista.querySelector('img[src="blob:foto"]')).not.toBeNull()
    expect(api.uploadProfilePhoto).not.toHaveBeenCalled()
    boton(vista, 'Guardar foto').click()
    await vi.waitFor(() => expect(root.textContent).toContain('Foto de perfil actualizada.'))
    expect(api.uploadProfilePhoto).toHaveBeenCalledWith(photo)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:foto')
  })
  it('rechaza fotos mayores de 5 MB', async () => {
    const root = await edit()
    const photo = new File(['x'], 'foto.jpg', { type: 'image/jpeg' })
    Object.defineProperty(photo, 'size', { value: 5 * 1024 * 1024 + 1 })
    const input = root.querySelector('input[type="file"]')
    Object.defineProperty(input, 'files', { value: [photo] })
    input.dispatchEvent(new Event('change'))
    expect(api.uploadProfilePhoto).not.toHaveBeenCalled()
    expect(root.textContent).toContain('hasta 5 MB')
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })
})

describe('confirmación de correo nuevo', () => {
  it('no consume enlaces incompletos', () => {
    const onConfirm = vi.fn()
    const root = confirmarCorreoPerfilScreen({ uid: 'MQ', onConfirm })
    expect(root.textContent).toContain('incompleto')
    expect(root.querySelector('form')).toBeNull()
    expect(onConfirm).not.toHaveBeenCalled()
  })
  it('envía uid y token y muestra el correo confirmado', async () => {
    const onConfirm = vi.fn(async () => ({ email: 'nuevo@example.com' }))
    const root = confirmarCorreoPerfilScreen({ uid: 'MQ', token: 'token', onConfirm })
    root.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }))
    await vi.waitFor(() => expect(root.textContent).toContain('Ya puedes iniciar sesión con nuevo@example.com.'))
    expect(onConfirm).toHaveBeenCalledWith({ uid: 'MQ', token: 'token' })
  })
})
