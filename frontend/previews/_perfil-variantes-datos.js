import { ApiError } from '/src/api.js'
import { button, element } from '/src/components/dom.js'
import { clearFieldError, labeledField, passwordField, setFieldError } from '/src/components/forms.js'
import { icon } from '/src/components/icons.js'
import { profileError } from '/src/components/perfil.js'
import { selectorHora } from '/src/components/selectorHora.js'

const params = new URLSearchParams(location.search)
const NOMBRES_USADOS = ['carlos', 'lucia', 'ocupado']
const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp']

export const ESTADO_AVISOS = {
  comprobando: 'Comprobando…',
  desactivado: 'Desactivados',
  activado: 'Activados',
  bloqueado: 'Bloqueados',
  'no-soportado': 'No disponibles',
  'no-disponible': 'No disponibles',
}

export function crearDatos() {
  const datos = {
    fallo: params.has('fallo'),
    racha: params.has('racha') ? Math.max(0, Number.parseInt(params.get('racha'), 10) || 0) : 12,
    perfil: {
      nickname: 'alegarcia',
      email: 'alejandro@example.com',
      email_pendiente: params.has('pendiente') ? 'nuevo@example.com' : null,
      foto_url: null,
      hora_aviso: '20:00',
      mensaje_aviso: null,
    },
    escuadrones: [
      { id: 7, nombre: 'Los Inquebrantables', habito: 'Leer 20 páginas', hoy: 'cumplido' },
      { id: 8, nombre: 'Deportistas', habito: 'Correr 30 minutos', hoy: 'pendiente' },
    ],
    estadoAvisos: 'desactivado',
    alCambiarAvisos: () => {},
  }
  const espera = (ms = 700) => new Promise((ok) => setTimeout(ok, ms))
  async function escribir(cambio) {
    await espera()
    if (datos.fallo) throw new Error('sin conexión')
    return cambio()
  }
  datos.api = {
    updateProfile: (cambios) => escribir(() => {
      if (cambios.nickname && NOMBRES_USADOS.includes(cambios.nickname.toLowerCase())) {
        throw new ApiError(400, { nickname: ['Ese nombre ya lo usa otra persona.'] })
      }
      Object.assign(datos.perfil, cambios)
      return { ...datos.perfil }
    }),
    uploadProfilePhoto: (foto) => escribir(() => {
      datos.perfil.foto_url = URL.createObjectURL(foto)
      return { foto_url: datos.perfil.foto_url }
    }),
    requestProfileEmail: (email) => escribir(() => {
      datos.perfil.email_pendiente = email.trim().toLowerCase()
      return { email_pendiente: datos.perfil.email_pendiente }
    }),
    changeProfilePassword: (valores) => escribir(() => {
      if (valores.password_actual !== 'Anterior123') {
        throw new ApiError(400, { password_actual: ['La contraseña actual no es correcta.'] })
      }
      return {}
    }),
  }
  const cambiarAvisos = (estado) => escribir(() => {
    datos.estadoAvisos = estado
    datos.alCambiarAvisos(estado)
    return estado
  })
  datos.avisos = {
    consultar: async () => { await espera(400); return datos.estadoAvisos },
    activar: () => cambiarAvisos('activado'),
    desactivar: () => cambiarAvisos('desactivado'),
  }
  // «Ahora no» de los avisos se guarda aquí y no en el navegador, para que cada carga empiece igual.
  const recuerdo = new Map()
  datos.almacen = {
    getItem: (clave) => recuerdo.get(clave) ?? null,
    setItem: (clave, valor) => recuerdo.set(clave, valor),
    removeItem: (clave) => recuerdo.delete(clave),
  }
  datos.cerrarSesion = async () => avisoFlotante('En la app, aquí se cierra la sesión.')
  return datos
}

export function recordarSeccion(seccion) {
  const url = new URL(location.href)
  if (seccion) url.searchParams.set('seccion', seccion)
  else url.searchParams.delete('seccion')
  history.replaceState(null, '', url)
}

export function campo(etiqueta, nombre, tipo = 'text', autocompletar = '') {
  return (tipo === 'password' ? passwordField : labeledField)({ label: etiqueta, id: `pv-${nombre}`, name: nombre, type: tipo, autocomplete: autocompletar, placeholder: '' })
}

export function validarNombre({ nickname }) {
  return nickname.trim() ? {} : { nickname: 'Escribe un nombre de usuario.' }
}

export function validarCorreo(actual) {
  return ({ email }) => {
    const valor = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) return { email: 'Escribe un correo válido.' }
    if (valor === actual.toLowerCase()) return { email: 'Escribe un correo diferente al actual.' }
    return {}
  }
}

export function validarContrasena(valores) {
  const errores = {}
  if (!valores.password_actual) errores.password_actual = 'Escribe tu contraseña actual.'
  if (valores.password.length < 8 || /^\d+$/.test(valores.password)) errores.password = 'Usa al menos 8 caracteres y no solo números.'
  if (!valores.password_confirm || valores.password_confirm !== valores.password) errores.password_confirm = 'Las contraseñas no coinciden.'
  return errores
}

// El botón puede vivir fuera del formulario (pie de sección, pie de hoja): se enlaza con el atributo form.
export function enviar({ form, campos, boton, alerta, validar = () => ({}), accion, alGuardar, pendiente = 'Guardando…', ocupado }) {
  form.id ||= `pv-form-${Math.random().toString(36).slice(2, 8)}`
  form.noValidate = true
  boton.type = 'submit'
  boton.setAttribute('form', form.id)
  const texto = boton.textContent
  const marcar = ocupado ?? ((si) => { boton.textContent = si ? pendiente : texto })
  form.addEventListener('input', () => { alerta.textContent = '' })
  form.addEventListener('submit', async (evento) => {
    evento.preventDefault()
    if (boton.disabled) return
    alerta.textContent = ''
    for (const { input, error } of Object.values(campos)) clearFieldError(input, error)
    const valores = Object.fromEntries(Object.entries(campos).map(([nombre, { input }]) => [nombre, input.value]))
    const errores = validar(valores)
    if (Object.keys(errores).length) {
      for (const [nombre, mensaje] of Object.entries(errores)) setFieldError(campos[nombre].input, campos[nombre].error, mensaje)
      campos[Object.keys(errores)[0]].input.focus()
      return
    }
    boton.disabled = true
    marcar(true)
    form.setAttribute('aria-busy', 'true')
    const controles = [...form.querySelectorAll('input, button, textarea, select')]
    controles.forEach((control) => { control.disabled = true })
    let mensaje = null
    try {
      mensaje = await accion(valores)
    } catch (causa) {
      let enCampo = false
      if (causa instanceof ApiError && causa.status === 400) {
        for (const [nombre, { input, error }] of Object.entries(campos)) {
          const texto = causa.data?.[nombre]
          if (texto) { setFieldError(input, error, Array.isArray(texto) ? texto[0] : texto); enCampo = true }
        }
      }
      if (!enCampo) alerta.textContent = profileError(causa)
    } finally {
      controles.forEach((control) => { control.disabled = false })
      boton.disabled = false
      marcar(false)
      form.setAttribute('aria-busy', 'false')
      const foco = form.querySelector('[aria-invalid="true"]') ?? boton
      foco.focus()
    }
    if (mensaje) alGuardar(mensaje)
  })
}

export function alertaFormulario(className = '') {
  const alerta = element('p', `text-sm font-bold text-[#d70015] empty:hidden ${className}`.trim())
  alerta.setAttribute('role', 'alert')
  return alerta
}

export function elegirFoto({ alElegir, alFallar }) {
  function entrada(camara) {
    const input = element('input')
    input.type = 'file'
    input.hidden = true
    input.tabIndex = -1
    input.accept = TIPOS_FOTO.join(',')
    input.setAttribute('aria-label', camara ? 'Foto desde la cámara' : 'Foto de la galería')
    if (camara) input.setAttribute('capture', 'user')
    input.addEventListener('change', () => {
      const archivo = input.files?.[0]
      input.value = ''
      if (!archivo) return
      if (!TIPOS_FOTO.includes(archivo.type) || !archivo.size || archivo.size > 5 * 1024 * 1024) {
        alFallar('Elige una imagen JPEG, PNG o WebP de hasta 5 MB.')
        return
      }
      alElegir(archivo, URL.createObjectURL(archivo))
    })
    return input
  }
  const camara = entrada(true)
  const galeria = entrada(false)
  return { entradas: [camara, galeria], hacerFoto: () => camara.click(), elegir: () => galeria.click() }
}

export function elegirHora(inicial) {
  const input = element('input')
  input.type = 'time'
  input.hidden = true
  input.value = inicial
  const selector = selectorHora(input)
  const etiqueta = element('label', 'font-extrabold', 'Hora del aviso')
  etiqueta.htmlFor = selector.trigger.id
  const atajos = ['19:00', '20:00', '21:00', '22:00'].map((hora) => button(
    'min-h-11 rounded-xl bg-[#f3f1f8] px-2 font-extrabold tabular-nums hover:bg-accent-soft aria-pressed:bg-accent aria-pressed:text-white aria-pressed:shadow-[0_4px_10px_-4px_rgb(91_50_234/0.6)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60 motion-safe:transition-[background-color,scale] motion-safe:active:scale-95',
    () => { input.value = hora; input.dispatchEvent(new Event('input', { bubbles: true })) }, hora))
  const grupo = element('div', 'mt-2 grid grid-cols-4 gap-2', ...atajos)
  grupo.setAttribute('role', 'group')
  grupo.setAttribute('aria-label', 'Horas habituales')
  function pintar() {
    atajos.forEach((atajo) => atajo.setAttribute('aria-pressed', String(atajo.textContent === input.value)))
  }
  input.addEventListener('input', pintar)
  pintar()
  const root = element('div', 'min-w-0',
    element('div', 'flex items-center gap-3 rounded-2xl bg-[#f3f1f8] p-3',
      element('span', 'grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#fff1e6] text-[#c93400]', icon('bell')),
      element('div', 'min-w-0 flex-1', etiqueta, element('p', 'text-sm font-semibold text-[#626168]', 'Por defecto, a las 20:00')),
      input, selector.trigger),
    grupo, selector.dialog)
  return {
    root,
    input,
    poner(valor) { input.value = valor; input.dispatchEvent(new Event('input', { bubbles: true })) },
    desactivar(si) { selector.trigger.disabled = si; atajos.forEach((atajo) => { atajo.disabled = si }) },
  }
}

export function iconoCorreo(className = 'h-5 w-5 shrink-0') {
  const svg = icon('lock', className)
  svg.replaceChildren()
  for (const d of ['M4 6h16v12H4z', 'm4 7 8 6 8-6']) {
    const trazo = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    trazo.setAttribute('d', d)
    svg.append(trazo)
  }
  return svg
}

let flotante
export function avisoFlotante(texto) {
  if (!flotante?.isConnected) {
    flotante = element('p', 'pv-aviso')
    flotante.setAttribute('role', 'status')
    document.body.append(flotante)
  }
  flotante.replaceChildren(icon('check', 'h-5 w-5 shrink-0', 3), texto)
  flotante.dataset.visible = ''
  clearTimeout(flotante.temporizador)
  flotante.temporizador = setTimeout(() => delete flotante.dataset.visible, 3400)
}

export function marcarCambio(nodo) {
  if (!window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return
  nodo.animate([{ backgroundColor: 'rgb(88 204 2 / 0.22)' }, { backgroundColor: 'rgb(88 204 2 / 0)' }], { duration: 1600, easing: 'ease-out' })
}
