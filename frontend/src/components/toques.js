import { card } from './card.js'
import { button, element } from './dom.js'
import { fotoAvatar } from './avatar.js'
import { icon } from './icons.js'
import { rememberedSquad } from '../session.js'
import { ApiError } from '../api.js'

export const MENSAJES_TOQUE = [
  { id: 'animo', titulo: '¡Tú puedes!', texto: 'Un pasito más para cumplir tu hábito. ¡Tú puedes!' },
  { id: 'equipo', titulo: 'Vamos, equipo', texto: 'Tu escuadrón está contigo. ¡Vamos a por el hábito de hoy!' },
  { id: 'prueba', titulo: 'Que no se te olvide', texto: '¿Ya has hecho tu hábito? Acuérdate de subir la prueba de hoy.' },
]

let nextId = 0

function pendiente(miembro) {
  return miembro && !miembro.es_usuario && miembro.habito != null
    && [undefined, null, 'pendiente'].includes(miembro.prueba_hoy?.estado)
}

const nombreDe = (miembro) => miembro.nickname || miembro.nombre || `Miembro ${miembro.usuario_id}`

// Texto corto y tono de la insignia de cada compañero.
function estadoDe(miembro) {
  if (miembro.habito == null) return ['Sin hábito', '']
  const estado = miembro.prueba_hoy?.estado
  if (estado === 'cumplido') return ['Cumplido', 'verde']
  if (estado === 'no_cumplido') return ['Día cerrado', '']
  return [miembro.prueba_hoy ? 'Por validar' : 'Sin prueba', 'ambar']
}

function mensajeError(causa) {
  if (causa instanceof ApiError) {
    if (causa.status === 401) return 'Tu sesión ha caducado. Vuelve a iniciar sesión.'
    const datos = causa.data
    const detalle = [datos?.detail, datos?.mensaje, datos?.destinatario_id].flat()
      .find((valor) => typeof valor === 'string' && valor.trim())
    if (detalle) return detalle
  }
  return 'No se ha podido enviar el toque. Conservamos tu selección para que puedas reintentarlo.'
}

// Con `escuadron` (la pestaña Toques de un escuadrón) no se enseña el selector.
export function toquesPanel({ api, demo = false, conectar, escuadron, ahora = () => new Date() } = {}) {
  const prefix = `toques-${++nextId}`
  let miembros = []
  let destinatario = null
  let mensaje = MENSAJES_TOQUE[0]
  let borrador = mensaje.texto
  let enviando = false
  let carga = 0
  const enviados = new Map()
  let conexion = null
  let observador = null
  let refrescando = false
  let refrescoPendiente = false

  const estado = element('p', 'touch-status', 'Cargando tus escuadrones…')
  estado.setAttribute('role', 'status')
  const error = element('p', 'touch-error')
  error.setAttribute('role', 'alert')
  const selector = element('select', 'touch-select')
  selector.id = `${prefix}-escuadron`
  selector.disabled = true
  const etiqueta = element('label', 'touch-label', 'Escuadrón')
  etiqueta.htmlFor = selector.id
  const lista = element('fieldset', 'touch-members')
  const opciones = element('fieldset', 'touch-messages')
  const editor = element('textarea', 'touch-editor')
  editor.id = `${prefix}-texto`
  editor.rows = 3
  editor.value = mensaje.texto
  editor.placeholder = 'Escribe unas palabras de ánimo…'
  const etiquetaEditor = element('label', 'sr-only', 'Tu mensaje')
  etiquetaEditor.htmlFor = editor.id
  const previewNombre = element('p', 'font-black', 'Para tu compañero')
  const previewTexto = element('p', 'mt-1 whitespace-pre-wrap font-semibold leading-relaxed', mensaje.texto)
  const nota = element('p', 'touch-help',
    demo ? 'Modo de ejemplo: los toques no se envían a nadie.'
      : api.sendTouch ? '' : 'El envío de toques estará disponible próximamente.')
  nota.id = `${prefix}-nota`

  // La barra de envío se ve siempre: en el móvil se queda pegada abajo mientras eliges.
  const resultado = element('p', 'touch-result')
  resultado.setAttribute('role', 'status')
  const fallo = element('p', 'touch-error')
  fallo.setAttribute('role', 'alert')
  const enviar = button('squad-action touch-send disabled:cursor-default', darToque, icon('bell'), 'Dar toque')
  enviar.disabled = true
  enviar.setAttribute('aria-describedby', nota.id)
  const barra = element('div', 'touch-bar', resultado, fallo, enviar)

  const campoEscuadron = element('div', '', etiqueta, selector)
  const reintentar = button('touch-retry', () => cargarEscuadrones(), 'Reintentar')
  reintentar.hidden = true
  const compositor = card('touch-composer',
    campoEscuadron, estado, error, reintentar, lista,
    element('div', '', opciones, etiquetaEditor, editor))
  const vistaPrevia = card('touch-preview',
    element('h2', 'touch-eyebrow', icon('bell', 'h-4 w-4'), 'ASÍ LE LLEGARÁ'),
    element('div', 'touch-notification',
      element('span', 'touch-icon', icon('users')),
      element('div', 'min-w-0', element('p', 'text-sm font-extrabold text-accent', 'HabitSquad'), previewNombre, previewTexto)),
    nota)
  const root = element('div', 'touch-grid', compositor, element('div', 'touch-side', vistaPrevia, barra))
  root.dataset.toques = ''

  opciones.append(element('legend', 'touch-label', '¿Qué le dices?'))
  for (const opcion of [...MENSAJES_TOQUE, { id: 'personalizado', titulo: 'Otro' }]) {
    const radio = element('input', 'touch-radio')
    radio.type = 'radio'
    radio.name = `${prefix}-mensaje`
    radio.value = opcion.id
    radio.checked = opcion === mensaje
    radio.addEventListener('change', () => {
      mensaje = opcion.id === 'personalizado' ? { id: opcion.id, texto: borrador } : opcion
      editor.value = mensaje.texto
      fallo.textContent = ''
      avisar('')
      actualizar()
    })
    opciones.append(element('label', 'touch-chip', radio, opcion.titulo))
  }

  editor.addEventListener('input', () => {
    borrador = editor.value
    mensaje = { id: 'personalizado', texto: borrador }
    opciones.querySelectorAll('input').forEach((radio) => { radio.checked = radio.value === mensaje.id })
    fallo.textContent = ''
    avisar('')
    actualizar()
  })

  function fechaHoy() {
    const partes = new Intl.DateTimeFormat('es-ES', {
      timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(ahora())
    const parte = (tipo) => partes.find(({ type }) => type === tipo).value
    return `${parte('year')}-${parte('month')}-${parte('day')}`
  }

  // El límite del backend es global por destinatario y día, no por escuadrón.
  function clave(miembro, fecha = fechaHoy()) { return `${miembro.usuario_id}:${fecha}` }

  // Se le puede dar un toque: tiene la tarea pendiente y hoy no ha recibido ninguno.
  const libre = (miembro) => pendiente(miembro) && !enviados.has(clave(miembro))

  function avisar(texto, tono = '') {
    resultado.textContent = texto
    resultado.dataset.tono = tono
  }

  function actualizar() {
    previewNombre.textContent = `Para ${destinatario ? nombreDe(destinatario) : 'tu compañero'}`
    previewTexto.textContent = mensaje.texto.trim() || 'Tu mensaje aparecerá aquí.'
    enviar.disabled = enviando || !mensaje.texto.trim() || !api.sendTouch || !libre(destinatario)
    enviar.replaceChildren(icon(enviando ? 'clock' : 'bell'),
      enviando ? 'Enviando…' : destinatario ? `Dar toque a ${nombreDe(destinatario)}` : miembros.some(libre) ? 'Elige a quién' : 'Dar toque')
  }

  function fila(miembro) {
    const nombre = nombreDe(miembro)
    const radio = element('input', 'touch-radio')
    radio.type = 'radio'
    radio.name = `${prefix}-miembro`
    radio.value = String(miembro.usuario_id)
    radio.disabled = !libre(miembro) || enviando
    radio.checked = destinatario?.usuario_id === miembro.usuario_id
    radio.addEventListener('change', () => {
      destinatario = miembro
      error.textContent = ''
      fallo.textContent = ''
      avisar('')
      actualizar()
    })
    const avatar = fotoAvatar({ nombre, fotoUrl: miembro.foto_url, className: 'h-10 w-10 rounded-xl bg-accent-soft text-accent font-black' })
    avatar.setAttribute('aria-hidden', 'true')
    const [texto, tono] = enviados.has(clave(miembro)) ? [enviados.get(clave(miembro)), 'verde'] : estadoDe(miembro)
    const insignia = element('span', 'touch-badge', texto)
    insignia.dataset.tono = tono
    const nodo = element('label', 'touch-member', radio, avatar, element('span', 'touch-member-name', nombre), insignia)
    nodo.dataset.libre = String(Boolean(libre(miembro)))
    return nodo
  }

  // Primero, a quién se le puede dar un toque; debajo, el resto con su motivo.
  function pintarMiembros() {
    lista.replaceChildren(element('legend', 'touch-label', '¿A quién le damos un toque?'))
    const otros = miembros.filter((miembro) => !miembro.es_usuario)
    const resto = otros.filter((miembro) => !libre(miembro))
    if (!otros.length) {
      lista.append(element('p', 'touch-empty', 'Cuando haya más personas en tu escuadrón, podrás animarlas desde aquí.'))
    }
    if (otros.length && otros.every((miembro) => miembro.prueba_hoy?.estado === 'cumplido')) {
      lista.append(element('p', 'touch-empty', '¡Todo el equipo ha cumplido! Hoy no hace falta ningún toque.'))
    }
    lista.append(...otros.filter(libre).map(fila))
    if (resto.length) lista.append(element('p', 'touch-sublabel', 'No disponibles hoy'), ...resto.map(fila))
  }

  function cerrarConexion() {
    conexion?.cerrar()
    conexion = null
    observador?.disconnect()
    observador = null
  }

  function conectarGrupo() {
    if (!conectar || !root.isConnected) return
    conexion = conectar(selector.value, { alActualizar: refrescar, alSuscribirse: refrescar })
    observador = new MutationObserver(() => {
      if (root.isConnected) return
      cerrarConexion()
      carga += 1
    })
    observador.observe(document.body, { childList: true, subtree: true })
  }

  // Mantiene el borrador y oculta la acción si el destinatario cumple con la vista abierta.
  async function refrescar() {
    if (enviando || refrescando) { refrescoPendiente = true; return }
    const turno = carga
    refrescando = true
    try {
      const grupo = await api.getSquad(selector.value)
      if (turno !== carga) return
      miembros = grupo.miembros
      const elegido = destinatario
      destinatario = miembros.find((miembro) => miembro.usuario_id === destinatario?.usuario_id) ?? null
      if (!pendiente(destinatario)) destinatario = null
      if (elegido && !destinatario) {
        fallo.textContent = ''
        avisar('Este compañero ya no tiene una tarea pendiente hoy.')
      }
      pintarMiembros()
      actualizar()
    } catch (causa) {
      if (turno !== carga) return
      if (causa instanceof ApiError && [403, 404].includes(causa.status)) {
        miembros = []
        destinatario = null
        cerrarConexion()
        pintarMiembros()
        actualizar()
      }
      error.textContent = 'No se ha podido actualizar el escuadrón. Comprueba la conexión o elige otro.'
    } finally {
      refrescando = false
      if (refrescoPendiente) { refrescoPendiente = false; void refrescar() }
    }
  }

  async function cargarMiembros() {
    cerrarConexion()
    const turno = ++carga
    destinatario = null
    miembros = []
    lista.replaceChildren()
    error.textContent = ''
    fallo.textContent = ''
    avisar('')
    reintentar.hidden = true
    estado.textContent = 'Cargando compañeros…'
    actualizar()
    try {
      const grupo = await api.getSquad(selector.value)
      if (turno !== carga) return
      miembros = grupo.miembros
      estado.textContent = ''
      pintarMiembros()
      actualizar()
      conectarGrupo()
    } catch {
      if (turno !== carga) return
      estado.textContent = ''
      error.textContent = 'No se han podido cargar los compañeros. Vuelve a intentarlo.'
      reintentar.hidden = false
    }
  }

  async function cargarEscuadrones() {
    selector.disabled = true
    reintentar.hidden = true
    error.textContent = ''
    estado.textContent = 'Cargando tus escuadrones…'
    try {
      const grupos = await api.listSquads()
      const anterior = selector.value || String(escuadron ?? '') || rememberedSquad()
      selector.replaceChildren(...grupos.map((grupo) => {
        const opcion = element('option', '', grupo.nombre)
        opcion.value = String(grupo.id)
        return opcion
      }))
      if (!grupos.length) {
        estado.textContent = 'Únete a un escuadrón para empezar a dar toques.'
        lista.replaceChildren()
        destinatario = null
        actualizar()
        return
      }
      if (grupos.some((grupo) => String(grupo.id) === anterior)) selector.value = anterior
      campoEscuadron.hidden = escuadron != null && selector.value === String(escuadron)
      selector.disabled = false
      await cargarMiembros()
    } catch {
      estado.textContent = ''
      error.textContent = 'No se han podido cargar tus escuadrones. Vuelve a intentarlo.'
      reintentar.hidden = false
    }
  }

  async function darToque() {
    if (enviar.disabled || enviando || !destinatario) return
    const receptor = destinatario
    const grupo = selector.value
    const elegido = mensaje.id
    const texto = mensaje.texto.trim()
    enviando = true
    error.textContent = ''
    fallo.textContent = ''
    avisar('')
    selector.disabled = true
    lista.querySelectorAll('input').forEach((radio) => { radio.disabled = true })
    opciones.disabled = true
    editor.disabled = true
    actualizar()
    try {
      // La elegibilidad puede cambiar entre la selección y el clic.
      const actual = await api.getSquad(grupo)
      miembros = actual.miembros
      if (!pendiente(miembros.find((miembro) => miembro.usuario_id === receptor.usuario_id))) {
        destinatario = null
        avisar('Este compañero ya no tiene una tarea pendiente hoy.')
        return
      }
      const respuesta = await api.sendTouch({ squadId: grupo, userId: receptor.usuario_id, messageId: elegido, text: texto })
      enviados.set(clave(receptor, respuesta?.fecha ?? fechaHoy()), demo ? 'Toque de ejemplo' : 'Toque enviado')
      avisar(demo ? `Toque de ejemplo preparado para ${nombreDe(receptor)}. No se ha enviado.`
        : `¡Toque enviado a ${nombreDe(receptor)}!`, 'verde')
      destinatario = null
    } catch (causa) {
      fallo.textContent = mensajeError(causa)
      if (causa instanceof ApiError && causa.status === 409) {
        enviados.set(clave(receptor), 'Ya tiene toque hoy')
        destinatario = null
      } else if (causa instanceof ApiError && [403, 404].includes(causa.status)) {
        miembros = []
        destinatario = null
        cerrarConexion()
      } else if (causa instanceof ApiError && causa.status === 400) {
        // Puede haberse cumplido mientras el servidor procesaba el envío.
        refrescoPendiente = true
      }
    } finally {
      enviando = false
      selector.disabled = false
      opciones.disabled = false
      editor.disabled = false
      pintarMiembros()
      actualizar()
      if (refrescoPendiente) { refrescoPendiente = false; void refrescar() }
    }
  }

  selector.addEventListener('change', cargarMiembros)
  void cargarEscuadrones()
  return root
}
