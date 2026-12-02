import { ApiError, getProfile, updateProfile } from '../api.js'
import { accountMenu } from '../components/accountMenu.js'
import { MENSAJE_PREDETERMINADO, muestraAviso } from '../components/alertas/muestraAviso.js'
import { appLayout } from '../components/appLayout.js'
import { card, cardLabel, pillButtonClass } from '../components/card.js'
import { button, element } from '../components/dom.js'
import { icon } from '../components/icons.js'
import { PROFILE_BUTTON, profileError, profileLink } from '../components/perfil.js'

const MAX_CARACTERES = 150
const MENSAJE_LARGO = 'El mensaje de aviso admite como máximo 150 caracteres.'

export function personalizarAlertasScreen({ onLogout, api = { getProfile, updateProfile } } = {}) {
  let cargando = false
  let cargado = false
  let guardando = false
  let guardado = null

  const campo = element('textarea', [
    'mt-2 min-h-36 w-full min-w-0 resize-y rounded-2xl border-2 border-hairline bg-surface p-4',
    'font-bold text-ink outline-none placeholder:font-semibold placeholder:text-ink-muted/70',
    'focus:border-accent-line focus:ring-4 focus:ring-accent/15',
    'aria-invalid:border-red-400 aria-invalid:focus:ring-red-500/15 disabled:opacity-60',
  ].join(' '))
  campo.id = 'alertas-mensaje'
  campo.name = 'mensaje_aviso'
  campo.rows = 4
  campo.placeholder = MENSAJE_PREDETERMINADO
  campo.setAttribute('aria-describedby', 'alertas-mensaje-ayuda alertas-mensaje-contador alertas-mensaje-error')
  campo.setAttribute('aria-invalid', 'false')
  const etiqueta = element('label', 'font-extrabold', 'Texto del aviso')
  etiqueta.htmlFor = campo.id
  const ayuda = element('p', 'mt-2 text-sm font-semibold text-ink-muted', 'Hasta 150 caracteres. Si lo dejas vacío, usaremos el mensaje predeterminado.')
  ayuda.id = 'alertas-mensaje-ayuda'
  const contador = element('p', 'mt-2 text-right text-sm font-extrabold tabular-nums text-ink-muted', '0 / 150 caracteres')
  contador.id = 'alertas-mensaje-contador'
  const errorCampo = element('p', 'mt-2 text-sm font-bold text-danger empty:hidden')
  errorCampo.id = 'alertas-mensaje-error'
  errorCampo.setAttribute('role', 'alert')
  const estado = element('p', 'mt-4 text-sm font-bold text-ink-muted empty:hidden', 'Cargando tu mensaje…')
  estado.setAttribute('role', 'status')
  const error = element('p', 'mt-3 text-sm font-bold text-danger empty:hidden')
  error.setAttribute('role', 'alert')
  const cambios = element('p', 'mt-4 text-sm font-bold text-ink-muted')
  const guardar = element('button', PROFILE_BUTTON, 'Guardar mensaje')
  guardar.type = 'submit'
  const restablecer = button(pillButtonClass, () => {
    campo.value = ''
    editar()
    campo.focus()
  }, 'Usar texto predeterminado')
  const reintentar = button(`${pillButtonClass} mt-3`, cargar, 'Reintentar')
  reintentar.hidden = true
  const formulario = element('form', 'mt-5', etiqueta, campo, ayuda, contador, errorCampo, cambios,
    element('div', 'mt-5 flex flex-wrap gap-3', guardar, restablecer))
  formulario.noValidate = true
  const editor = card('min-w-0 lg:col-span-2',
    cardLabel('A tu manera', { icon: 'pencil' }),
    element('h2', 'mt-3 text-xl font-black', 'Un empujón con tus palabras'),
    element('p', 'mt-2 font-semibold text-ink-muted', 'Escribe lo que te gustaría leer cuando toque subir la prueba. Este mensaje solo cambia tus avisos.'),
    estado, error, reintentar, formulario)
  const muestra = muestraAviso({ mensaje: 'Cargando tu mensaje…' })
  const vistaPrevia = card('min-w-0 self-start',
    cardLabel('Vista previa', { icon: 'bell' }),
    element('div', 'mt-4', muestra.root),
    element('p', 'mt-4 text-sm font-semibold text-ink-muted', 'La vista previa cambia mientras escribes. Pulsa «Guardar mensaje» para aplicarlo a tus próximos avisos.'),
    profileLink('/alertas', 'Volver a alertas', `${pillButtonClass} mt-4`))
  const cuenta = element('div', '', accountMenu({ onLogout }))
  const volver = profileLink('/alertas', icon('back'), 'glass grid h-11 w-11 shrink-0 place-items-center rounded-full text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent')
  volver.setAttribute('aria-label', 'Volver a alertas')
  const root = appLayout({ active: 'alertas', kicker: 'Tus alertas', title: 'Texto de las alertas',
    body: element('div', 'mt-4 grid items-start gap-3 px-4 lg:mt-6 lg:grid-cols-3 lg:gap-4 lg:px-0', editor, vistaPrevia),
    leading: volver, trailing: cuenta, showSidebar: false, detail: true })

  const valor = () => campo.value.trim() || null
  // El servidor cuenta caracteres Unicode, no las unidades UTF-16 de maxlength.
  const longitud = () => Array.from(campo.value.trim()).length

  function mostrarErrorCampo(mensaje = '') {
    errorCampo.textContent = mensaje
    campo.setAttribute('aria-invalid', String(Boolean(mensaje)))
  }

  function actualizar() {
    const ocupado = cargando || guardando
    campo.disabled = !cargado || ocupado
    guardar.disabled = !cargado || ocupado || valor() === guardado
    restablecer.disabled = !cargado || ocupado || campo.value === ''
    guardar.textContent = guardando ? 'Guardando…' : 'Guardar mensaje'
    formulario.setAttribute('aria-busy', String(ocupado))
    contador.textContent = `${longitud()} / ${MAX_CARACTERES} caracteres`
    cambios.textContent = !cargado ? '' : valor() !== guardado ? 'Tienes cambios sin guardar.' : guardado ? 'Este es tu mensaje guardado.' : 'Estás usando el mensaje predeterminado.'
  }

  function editar() {
    estado.textContent = ''
    error.textContent = ''
    mostrarErrorCampo(longitud() > MAX_CARACTERES ? MENSAJE_LARGO : '')
    muestra.actualizar(valor())
    actualizar()
  }

  async function cargar() {
    if (cargando) return
    cargando = true
    error.textContent = ''
    estado.textContent = 'Cargando tu mensaje…'
    reintentar.hidden = true
    actualizar()
    try {
      const perfil = await api.getProfile()
      guardado = perfil.mensaje_aviso ?? null
      campo.value = guardado ?? ''
      muestra.actualizar(guardado)
      cuenta.replaceChildren(accountMenu({ nombre: perfil.nickname, fotoUrl: perfil.foto_url, onLogout }))
      cargado = true
      estado.textContent = ''
    } catch (causa) {
      estado.textContent = ''
      error.textContent = `No se ha podido cargar tu mensaje. ${profileError(causa)}`
      reintentar.hidden = false
    } finally {
      cargando = false
      actualizar()
    }
  }

  campo.addEventListener('input', editar)
  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault()
    if (!cargado || cargando || guardando) return
    estado.textContent = ''
    error.textContent = ''
    if (longitud() > MAX_CARACTERES) {
      mostrarErrorCampo(MENSAJE_LARGO)
      campo.focus()
      return
    }
    if (valor() === guardado) return
    mostrarErrorCampo()
    guardando = true
    actualizar()
    try {
      const perfil = await api.updateProfile({ mensaje_aviso: valor() })
      guardado = perfil.mensaje_aviso ?? null
      campo.value = guardado ?? ''
      muestra.actualizar(guardado)
      estado.textContent = guardado ? 'Mensaje de aviso actualizado.' : 'Mensaje predeterminado restaurado.'
    } catch (causa) {
      const mensaje = causa instanceof ApiError && causa.status === 400 && causa.data?.mensaje_aviso
      if (mensaje) mostrarErrorCampo(Array.isArray(mensaje) ? mensaje[0] : mensaje)
      else error.textContent = profileError(causa)
    } finally {
      guardando = false
      actualizar()
      if (errorCampo.textContent) campo.focus()
    }
  })

  void cargar()
  return root
}
