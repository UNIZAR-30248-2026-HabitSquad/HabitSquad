// «Editar perfil»: una lista con las piezas de la app (tarjetas, iconos y botones gruesos) y una pantalla por formulario.
// En el escritorio, dos columnas: la tarjeta de perfil a la izquierda.
// Solo la parte de editar: racha, hábitos y cerrar sesión se quedan en Mi perfil.
import '../configuracion.css'
import '../editarPerfil.css'
import { ApiError, changeProfilePassword, getProfile, listSquads, requestProfileEmail, updateProfile, uploadProfilePhoto } from '../api.js'
import { crearAvisos } from '../avisos.js'
import { accountMenu } from '../components/accountMenu.js'
import { MENSAJE_PREDETERMINADO, muestraAviso } from '../components/alertas/muestraAviso.js'
import { fotoAvatar } from '../components/avatar.js'
import { pillClass, pillLink } from '../components/buttons.js'
import { button, element } from '../components/dom.js'
import { clearFieldError, secondaryButtonClass, setFieldError } from '../components/forms.js'
import { elegirFoto, enviar, validarContrasena, validarCorreo, validarNombre } from '../components/formularioPerfil.js'
import { icon } from '../components/icons.js'
import { landingNav } from '../components/landing/landingNav.js'
import { hueco } from '../components/panel/panelCargando.js'
import { profileError } from '../components/perfil.js'

const DETALLES = ['nombre', 'correo', 'contrasena', 'hora', 'texto']
// Mi perfil enlaza con /perfil/editar#foto, #correo, #contrasena y #recordatorio: cada ancla abre su parte.
const ANCLAS = { foto: 'foto', correo: 'correo', contrasena: 'contrasena', recordatorio: 'hora' }
const HORAS = ['19:00', '20:00', '21:00', '22:00']
const MAX_TEXTO = 150
const TEXTO_LARGO = 'El mensaje de aviso admite como máximo 150 caracteres.'
// La misma clave que controlesAvisos.js: «Ahora no» se recuerda en las dos pantallas.
const AHORA_NO = 'habitsquad.avisos'
// El mismo contenedor que Mi perfil (profileShell).
const COLUMNA = 'mx-auto w-full max-w-6xl px-4 pt-6 pb-12 sm:px-8 lg:pt-10'
const animar = () => window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches

// Tonos de .settings-icon (configuracion.css); sin tono, el violeta suave de la app.
const FILAS = {
  nombre: { etiqueta: 'Nombre de usuario', tono: '', glifo: () => element('span', 'text-lg font-black', '@') },
  correo: { etiqueta: 'Correo', tono: 'settings-icon--sky', glifo: () => icon('mail') },
  contrasena: { etiqueta: 'Contraseña', tono: 'settings-icon--green', glifo: () => icon('lock') },
  hora: { etiqueta: 'Hora del aviso', tono: '', glifo: () => icon('clock') },
  texto: { etiqueta: 'Texto del aviso', tono: 'settings-icon--sky', glifo: () => icon('pencil') },
}

// Mismos estados y textos que controlesAvisos.js; el valor se ve en la fila cuando no hay interruptor.
const AVISOS = {
  comprobando: { valor: '', texto: 'Comprobando los avisos de este navegador…' },
  desactivado: { valor: '', texto: 'Si a tu hora aún no has subido la foto, te avisamos aunque tengas HabitSquad cerrado. Si ya la has subido, no te molestamos.' },
  pospuesto: { valor: '', texto: 'Sin avisos por ahora. No te avisaremos fuera de la app. Puedes activarlos cuando quieras.' },
  activado: { valor: '', texto: 'Si a tu hora todavía no has subido la prueba, te avisaremos en este navegador aunque tengas HabitSquad cerrado.' },
  bloqueado: { valor: 'Bloqueados', texto: 'Has bloqueado los avisos. Para recibirlos, permite las notificaciones de HabitSquad en los ajustes del navegador y vuelve a comprobarlo.' },
  'no-soportado': { valor: 'No disponibles', texto: 'Este navegador no admite avisos. En iPhone y iPad, añade HabitSquad a la pantalla de inicio desde Safari y ábrela desde allí. En el ordenador o en Android, usa Chrome, Edge o Firefox.' },
  'no-disponible': { valor: 'No disponibles', texto: 'Los avisos no están disponibles. Esta versión de HabitSquad no puede recibir avisos. Vuelve a abrirla dentro de un rato.' },
}
const CONFIRMACIONES = { activar: { activado: 'Avisos activados en este navegador.' }, desactivar: { desactivado: 'Avisos desactivados.' } }
const SI_FALLA = { activar: 'desactivado', desactivar: 'activado', comprobar: 'bloqueado' }

function errorAvisos(causa, accion) {
  if (causa instanceof ApiError && causa.status === 503) return 'Los avisos no están disponibles ahora mismo. Inténtalo más tarde.'
  return `No se han podido ${accion} los avisos. Comprueba la conexión e inténtalo de nuevo.`
}

// Página con el fondo de la app (access-backdrop) detrás de todo.
function pagina(className, ...hijos) {
  const fondo = element('div', 'access-backdrop pointer-events-none fixed inset-0 -z-10')
  fondo.setAttribute('aria-hidden', 'true')
  return element('div', `editar-perfil ${className} relative isolate flex min-h-dvh flex-col overflow-x-clip font-rounded text-ink antialiased`, fondo, ...hijos)
}

// El icono de las tarjetas y las hojas, más grande. Con utilidades: ganan a h-5 w-5 de icon() y a text-lg del @.
function grande(glifo) {
  if (glifo instanceof SVGElement) glifo.setAttribute('class', 'h-7 w-7 shrink-0')
  else glifo.classList.replace('text-lg', 'text-2xl')
  return glifo
}

function cuadro(tono, glifo) {
  const nodo = element('span', `settings-icon ${tono}`.trim(), glifo)
  nodo.setAttribute('aria-hidden', 'true')
  return nodo
}

function rueda() {
  const nodo = element('span', 'ep-rueda')
  nodo.setAttribute('aria-hidden', 'true')
  return nodo
}

function nota(...hijos) {
  return element('p', 'ep-nota', ...hijos)
}

function correcto() {
  const nodo = element('p', 'ep-ok empty:hidden')
  nodo.setAttribute('role', 'status')
  return nodo
}

function alerta() {
  const nodo = element('p', 'ep-nota-error empty:hidden')
  nodo.setAttribute('role', 'alert')
  return nodo
}

// Tarjeta blanca de Configuración con su título y una línea que la explica.
// «acciones» va debajo de las notas.
function grupo(titulo, celdas, pie = [], { descripcion = '', acciones = null } = {}) {
  return element('section', 'ep-seccion',
    titulo && element('h2', 'ep-encabezado', titulo),
    descripcion && element('p', 'ep-descripcion', descripcion),
    element('div', 'settings-card', element('ul', '', ...celdas.map((celda) => element('li', 'ep-celda', celda)))),
    ...pie,
    acciones)
}

// Una tarjeta blanca por formulario: arriba, el icono grande de su fila y una línea que dice qué cambia.
function tarjeta(id, texto, ...hijos) {
  const { tono, glifo } = FILAS[id]
  return element('section', 'settings-card ep-form',
    element('div', 'ep-form-cabeza', cuadro(`ep-icono-grande ${tono}`, grande(glifo())), element('p', 'ep-form-texto', texto)),
    ...hijos)
}

function errorDe(nombre) {
  const error = element('p', 'ep-error hidden')
  error.id = `ep-${nombre}-error`
  error.setAttribute('role', 'alert')
  return error
}

// Campo como los del acceso a la app: blanco, borde de 2 px, icono al principio y la ayuda y el error debajo.
function campo(nombre, etiqueta, { tipo = 'text', valor = '', autocompletar = 'off', marcador = '', glifo = null, ayuda = '' } = {}) {
  const input = element('input', 'ep-entrada')
  Object.assign(input, { id: `ep-${nombre}`, name: nombre, type: tipo, value: valor, autocomplete: autocompletar, placeholder: marcador, spellcheck: false })
  input.setAttribute('autocapitalize', 'none')
  input.setAttribute('aria-invalid', 'false')
  if (tipo === 'email') input.inputMode = 'email'
  const rotulo = element('label', 'ep-etiqueta', etiqueta)
  rotulo.htmlFor = input.id
  const marca = glifo && element('span', 'ep-caja-icono', glifo)
  marca?.setAttribute('aria-hidden', 'true')
  const caja = element('div', 'ep-caja', marca, input)
  const error = errorDe(nombre)
  return { input, error, caja, fila: element('div', 'ep-campo', rotulo, caja, error, ayuda && element('p', 'ep-ayuda', ayuda)) }
}

function clave(nombre, etiqueta, autocompletar) {
  const nuevo = campo(nombre, etiqueta, { tipo: 'password', autocompletar, glifo: icon('lock') })
  const mostrar = button('ep-mostrar cursor-pointer disabled:cursor-default', () => {
    const ver = nuevo.input.type === 'password'
    nuevo.input.type = ver ? 'text' : 'password'
    mostrar.textContent = ver ? 'Ocultar' : 'Mostrar'
    mostrar.setAttribute('aria-pressed', String(ver))
    mostrar.setAttribute('aria-label', ver ? 'Ocultar la contraseña' : 'Mostrar la contraseña')
    nuevo.input.focus()
  }, 'Mostrar')
  mostrar.setAttribute('aria-pressed', 'false')
  mostrar.setAttribute('aria-label', 'Mostrar la contraseña')
  nuevo.caja.append(mostrar)
  return nuevo
}

function insignia(texto, tono) {
  const nodo = element('span', 'ep-insignia', texto)
  nodo.dataset.tono = tono
  return nodo
}

// Hoja con el estilo de los diálogos de la app (Unirme a un escuadrón): icono, título grueso, texto y botones gruesos.
// En el móvil sube desde abajo; en el escritorio va centrada.
function hoja(id, { titulo, texto = '', glifo = null, tono = '' }, ...cuerpo) {
  const encabezado = element('h2', 'ep-hoja-titulo', titulo)
  encabezado.id = id
  const parrafo = texto && element('p', 'ep-hoja-texto', texto)
  const nodo = element('dialog', 'squad-dialog ep-hoja',
    element('div', 'squad-dialog-content',
      element('div', 'ep-hoja-cabeza', glifo && cuadro(`ep-icono-grande ${tono}`, grande(glifo)), encabezado, parrafo),
      ...cuerpo))
  nodo.setAttribute('aria-labelledby', id)
  if (parrafo) {
    parrafo.id = `${id}-texto`
    nodo.setAttribute('aria-describedby', parrafo.id)
  }
  nodo.addEventListener('click', (evento) => { if (evento.target === nodo) nodo.close() })
  return nodo
}

const principal = (alPulsar, texto) => button('squad-action ep-grande', alPulsar, texto)
const secundario = (alPulsar, texto, clase = '') => button(`squad-cancel ${clase}`.trim(), alPulsar, texto)

// Cabecera de appLayout, como en Configuración: botón redondo de volver, antetítulo y título grande.
function cabecera(atras, antetitulo, texto) {
  const titulo = element('h1', 'text-[1.375rem] leading-tight font-black break-words outline-none lg:text-[2rem]', texto)
  titulo.tabIndex = -1
  const nodo = element('header', 'flex items-center gap-3',
    atras, element('div', 'min-w-0', element('p', 'text-[0.9375rem] font-bold text-ink-muted', antetitulo), titulo))
  return { nodo, titulo }
}

function cabezaLista() {
  const atras = pillLink({ href: '/perfil', variant: 'secondary', className: 'h-11 w-11 shrink-0 px-0' }, icon('back'))
  atras.setAttribute('aria-label', 'Volver a Mi perfil')
  return cabecera(atras, 'Mi perfil', 'Editar perfil')
}

function esqueleto() {
  const fila = () => element('div', 'ep-fila', hueco('ep-hueco-icono', 'rounded-[0.875rem]'), hueco('ep-hueco-texto'))
  const bloque = () => element('section', 'ep-seccion', hueco('ep-hueco-encabezado'), element('div', 'settings-card', fila(), fila(), fila()))
  const perfil = element('div', 'settings-card ep-perfil',
    hueco('ep-hueco-foto'), hueco('ep-hueco-nombre'), hueco('ep-hueco-correo'), hueco('ep-hueco-boton', 'rounded-2xl'))
  const nodo = element('div', 'ep-rejilla', element('div', 'ep-lado', perfil), element('div', 'ep-grupos', bloque(), bloque()))
  nodo.setAttribute('aria-hidden', 'true')
  return nodo
}

export function editarPerfilScreen({
  onLogout,
  avisos = crearAvisos(),
  almacen = window.localStorage,
  api = { getProfile, updateProfile, uploadProfilePhoto, requestProfileEmail, changeProfilePassword, listSquads },
} = {}) {
  const barra = element('div', 'contents')
  const main = element('main', '')
  const anuncio = element('p', 'sr-only')
  anuncio.setAttribute('role', 'status')
  const raiz = pagina('', barra, main, anuncio)
  let firmaBarra = null

  function pintarBarra(perfil = {}) {
    const firma = `${perfil.nickname}|${perfil.foto_url}`
    if (firma === firmaBarra) return
    firmaBarra = firma
    barra.replaceChildren(landingNav({ cuenta: accountMenu({ nombre: perfil.nickname, fotoUrl: perfil.foto_url, onLogout, enPerfil: true }), zona: 'perfil' }))
  }

  async function cargar() {
    const estado = element('p', 'sr-only', 'Cargando tu perfil…')
    estado.setAttribute('role', 'status')
    main.replaceChildren(element('div', COLUMNA, cabezaLista().nodo, estado, esqueleto()))
    try {
      const perfil = await api.getProfile()
      if (raiz.isConnected) montar(perfil)
    } catch (causa) {
      const reintentar = button('ep-fila ep-accion cursor-pointer disabled:cursor-default', cargar, 'Reintentar')
      const fallo = alerta()
      fallo.textContent = profileError(causa)
      main.replaceChildren(element('div', COLUMNA, cabezaLista().nodo, grupo(null, [reintentar], [fallo])))
    }
  }

  function montar(perfil) {
    let actual = null
    let posicion = 0
    let hecho = null
    // Si el detalle abierto tiene cambios sin guardar, al salir se pregunta antes.
    let pendiente = () => false
    let guardando = () => false
    let saliendo = false

    // Tarjeta de perfil: foto, nombre y correo.
    // En el escritorio va a la columna de la izquierda y se queda a la vista.
    const avatar = element('span', 'contents')
    const foto = button('ep-foto', () => abrirHoja(hojaFoto), avatar, element('span', 'ep-foto-camara', icon('camera', 'ep-camara', 2.25)), rueda())
    foto.setAttribute('aria-haspopup', 'dialog')
    const nombre = element('p', 'ep-nombre')
    const correo = element('p', 'ep-perfil-correo')
    const estadoFoto = element('p', 'ep-estado empty:hidden')
    estadoFoto.setAttribute('role', 'status')
    const textoFoto = element('span', '')
    const botonFoto = button(`${secondaryButtonClass} gap-2`, () => abrirHoja(hojaFoto), icon('camera'), textoFoto)
    botonFoto.setAttribute('aria-haspopup', 'dialog')
    const tarjetaPerfil = element('section', 'settings-card ep-perfil', foto, nombre, correo, estadoFoto, botonFoto)
    tarjetaPerfil.setAttribute('aria-label', 'Tu foto y tu nombre')

    function avisarFoto(texto, tono = '') {
      estadoFoto.textContent = texto
      estadoFoto.dataset.tono = tono
      clearTimeout(estadoFoto.temporizador)
      if (tono === 'ok') estadoFoto.temporizador = setTimeout(() => { estadoFoto.textContent = '' }, 3200)
    }

    // Filas que abren su pantalla.
    const filas = {}
    for (const [id, { etiqueta, tono, glifo }] of Object.entries(FILAS)) {
      const valor = element('span', 'ep-valor')
      const guardado = element('span', 'ep-guardado', icon('check', 'ep-guardado-icono', 3), 'Guardado')
      guardado.hidden = true
      const nodo = button('ep-fila', () => abrir(id), cuadro(tono, glifo()),element('span', 'ep-fila-etiqueta', etiqueta), element('span', 'ep-valores', valor, guardado), icon('forward', 'ep-chevron', 2.5))
      filas[id] = { nodo, valor, guardado }
    }

    // Avisos: el interruptor sustituye a «Activar avisos» y «Desactivar avisos».
    let estadoAvisos = 'comprobando'
    let ocupadoAvisos = false
    const interruptor = button('ep-interruptor cursor-pointer aria-busy:cursor-progress', tocarInterruptor)
    interruptor.id = 'ep-avisos'
    interruptor.setAttribute('role', 'switch')
    const valorAvisos = element('span', 'ep-valor')
    const filaAvisos = element('label', 'ep-fila', cuadro('ep-icono--aviso', icon('bell')),element('span', 'ep-fila-etiqueta', 'Avisos'), valorAvisos, interruptor)
    filaAvisos.htmlFor = interruptor.id
    const comprobar = button('ep-fila ep-accion cursor-pointer disabled:cursor-default', () => ejecutar('comprobar', avisos.consultar), 'Volver a comprobar')
    const notaAvisos = nota()
    const okAvisos = correcto()
    const falloAvisos = alerta()
    const okCuenta = correcto()

    const grupos = element('div', 'ep-grupos',
      grupo('Cuenta', [filas.nombre.nodo, filas.correo.nodo, filas.contrasena.nodo], [okCuenta],
        { descripcion: 'Cómo entras y cómo te ven en tus escuadrones.' }),
      grupo('Aviso diario', [filaAvisos, comprobar, filas.hora.nodo, filas.texto.nodo], [falloAvisos, okAvisos, notaAvisos],
        { descripcion: 'Un aviso si aún no has subido la prueba del día.' }))
    const { nodo: cabezaDeLista, titulo: tituloLista } = cabezaLista()
    // La tarjeta de perfil va y vuelve entre la lista y los detalles (en el escritorio, a la izquierda).
    const ladoLista = element('div', 'ep-lado', tarjetaPerfil)
    const lista = element('div', COLUMNA, cabezaDeLista, element('div', 'ep-rejilla', ladoLista, grupos))

    const visible = () => (estadoAvisos === 'desactivado' && almacen.getItem(AHORA_NO) ? 'pospuesto' : estadoAvisos)

    function pintarAvisos(quiero) {
      interruptor.hidden = !['comprobando', 'desactivado', 'activado'].includes(estadoAvisos)
      interruptor.setAttribute('aria-checked', String((quiero ?? estadoAvisos) === 'activado'))
      interruptor.setAttribute('aria-busy', String(Boolean(quiero) || estadoAvisos === 'comprobando'))
      valorAvisos.textContent = AVISOS[estadoAvisos].valor
      comprobar.parentElement.hidden = estadoAvisos !== 'bloqueado'
      notaAvisos.textContent = AVISOS[visible()].texto
    }

    function tocarInterruptor() {
      if (interruptor.hidden) return
      if (ocupadoAvisos || estadoAvisos === 'comprobando') return
      if (estadoAvisos === 'activado') void ejecutar('desactivar', avisos.desactivar)
      else if (visible() === 'pospuesto') void ejecutar('activar', avisos.activar)
      else {
        textoAvisos.textContent = `Si a las ${perfil.hora_aviso} aún no has subido la prueba, te avisamos aunque tengas HabitSquad cerrado. Si ya la has subido, no te molestamos.`
        muestraHoja.actualizar(perfil.mensaje_aviso ?? '')
        abrirHoja(hojaAvisos)
      }
    }

    async function ejecutar(accion, operacion) {
      if (ocupadoAvisos) return
      ocupadoAvisos = true
      okAvisos.textContent = ''
      falloAvisos.textContent = ''
      comprobar.disabled = true
      if (accion === 'comprobar') comprobar.textContent = 'Comprobando…'
      pintarAvisos(accion === 'comprobar' ? undefined : { activar: 'activado', desactivar: 'desactivado' }[accion])
      try {
        estadoAvisos = await operacion()
        if (estadoAvisos === 'activado') almacen.removeItem(AHORA_NO)
        okAvisos.textContent = CONFIRMACIONES[accion]?.[estadoAvisos] ?? ''
      } catch (causa) {
        falloAvisos.textContent = errorAvisos(causa, accion)
        estadoAvisos = SI_FALLA[accion]
      } finally {
        ocupadoAvisos = false
        comprobar.disabled = false
        comprobar.textContent = 'Volver a comprobar'
        pintarAvisos()
      }
    }

    // Antes de pedir permiso al navegador, la app explica para qué son los avisos y enseña uno de muestra.
    const textoAvisos = element('span', '')
    const muestraHoja = muestraAviso({ className: 'ep-hoja-muestra' })
    const hojaAvisos = hoja('ep-hoja-avisos',
      { titulo: 'Que no se te pase la prueba', texto: textoAvisos, glifo: icon('bell'), tono: 'ep-icono--aviso' },
      muestraHoja.root,
      principal(() => { hojaAvisos.close(); void ejecutar('activar', avisos.activar) }, 'Activar avisos'),
      secundario(() => {
        almacen.setItem(AHORA_NO, 'ahora-no')
        hojaAvisos.close()
        pintarAvisos()
        anuncio.textContent = 'Sin avisos por ahora.'
      }, 'Ahora no'))
    hojaAvisos.addEventListener('close', () => { if (interruptor.isConnected) interruptor.focus() })

    // Salir con cambios sin guardar: el botón grueso es seguir y salir va en rojo debajo.
    const hojaSalir = hoja('ep-hoja-salir',
      { titulo: '¿Salir sin guardar?', texto: 'Perderás los cambios de esta pantalla.', glifo: icon('pencil'), tono: 'settings-icon--danger' },
      principal(() => hojaSalir.close(), 'Seguir editando'),
      secundario(() => { hojaSalir.close(); volver() }, 'Salir sin guardar', 'ep-peligro'))

    // Foto: hoja con cámara o galería, vista previa y después Guardar foto.
    // Al cerrar, el foco vuelve al botón que la abrió (la foto o «Cambiar foto»).
    let elegida = null
    let guardarElegida = false
    let origenFoto = foto
    const volverAFoto = () => { const destinoFoco = origenFoto.isConnected ? origenFoto : foto; if (destinoFoco.isConnected) destinoFoco.focus() }
    const selector = elegirFoto({ alFallar: (texto) => avisarFoto(texto, 'error'), alElegir: previsualizar })
    const eleccion = (alPulsar, tono, glifo, texto) => button('ep-eleccion', alPulsar, cuadro(tono, glifo), element('span', '', texto))
    const hojaFoto = hoja('ep-hoja-foto',
      { titulo: 'Foto de perfil', texto: 'JPEG, PNG o WebP. Máximo 5 MB.', glifo: icon('camera') },
      element('div', 'ep-elecciones',
        eleccion(() => { hojaFoto.close(); selector.hacerFoto() }, '', icon('camera'), 'Hacer foto'),
        eleccion(() => { hojaFoto.close(); selector.elegir() }, 'settings-icon--sky', icon('image'), 'Elegir de la galería')),
      secundario(() => hojaFoto.close(), 'Cancelar'),
      ...selector.entradas)
    hojaFoto.addEventListener('close', () => {
      if (destino() === 'foto') quitarDestino()
      if (!hojaVista.open) volverAFoto()
    })
    const vista = element('div', 'ep-vista-caja')
    const hojaVista = hoja('ep-hoja-vista',
      { titulo: 'Vista previa', texto: 'Así te verán en HabitSquad. Pulsa Guardar foto para aplicar el cambio.' },
      vista,
      principal(() => { guardarElegida = true; hojaVista.close() }, 'Guardar foto'),
      secundario(() => hojaVista.close(), 'Descartar foto'))
    hojaVista.addEventListener('close', () => {
      const archivo = elegida
      elegida = null
      vista.replaceChildren()
      volverAFoto()
      if (guardarElegida && archivo) void guardarFoto(archivo.archivo, archivo.url)
      else if (archivo) URL.revokeObjectURL(archivo.url)
      guardarElegida = false
    })

    function previsualizar(archivo, url) {
      avisarFoto('')
      elegida = { archivo, url }
      vista.replaceChildren(fotoAvatar({ nombre: perfil.nickname, fotoUrl: url, className: 'ep-vista' }))
      abrirHoja(hojaVista)
    }

    async function guardarFoto(archivo, url) {
      foto.setAttribute('aria-busy', 'true')
      avatar.replaceChildren(fotoAvatar({ nombre: perfil.nickname, fotoUrl: url, className: 'ep-avatar' }))
      avisarFoto('Subiendo…')
      try {
        Object.assign(perfil, await api.uploadProfilePhoto(archivo))
        refrescar()
        avisarFoto('Foto de perfil actualizada.', 'ok')
      } catch (causa) {
        pintarCuenta()
        avisarFoto(profileError(causa), 'error')
      } finally {
        foto.setAttribute('aria-busy', 'false')
        URL.revokeObjectURL(url)
      }
    }

    function abrirHoja(dialogo) {
      if (foto.getAttribute('aria-busy') === 'true' && dialogo === hojaFoto) return
      if (dialogo === hojaFoto) origenFoto = tarjetaPerfil.contains(document.activeElement) ? document.activeElement : foto
      dialogo.showModal()
    }

    function pintarCuenta() {
      avatar.replaceChildren(fotoAvatar({ nombre: perfil.nickname, fotoUrl: perfil.foto_url, className: 'ep-avatar' }))
      foto.setAttribute('aria-label', perfil.foto_url ? 'Cambiar tu foto de perfil' : 'Añadir una foto de perfil')
      textoFoto.textContent = perfil.foto_url ? 'Cambiar foto' : 'Añadir foto'
      nombre.textContent = perfil.nickname
      correo.textContent = perfil.email
    }

    function pintarFilas() {
      filas.nombre.valor.textContent = perfil.nickname
      filas.correo.valor.textContent = perfil.email_pendiente ? 'Falta confirmarlo' : perfil.email
      filas.correo.valor.toggleAttribute('data-aviso', Boolean(perfil.email_pendiente))
      filas.hora.valor.textContent = perfil.hora_aviso
      filas.texto.valor.textContent = perfil.mensaje_aviso || 'Predeterminado'
    }

    function refrescar() {
      pintarCuenta()
      pintarFilas()
      pintarBarra(perfil)
    }

    function marcarGuardado(id, texto) {
      anuncio.textContent = texto
      const { guardado } = filas[id]
      guardado.hidden = false
      clearTimeout(guardado.temporizador)
      guardado.temporizador = setTimeout(() => { guardado.hidden = true }, 2600)
      const aviso = ['hora', 'texto'].includes(id) ? okAvisos : okCuenta
      aviso.textContent = texto
      clearTimeout(aviso.temporizador)
      aviso.temporizador = setTimeout(() => { if (aviso.textContent === texto) aviso.textContent = '' }, 4000)
    }

    // Cada pantalla de detalle: una tarjeta con su formulario y un solo botón grueso, Guardar cambios.
    // El botón va al final de la tarjeta y, si la tarjeta no cabe, se queda pegado abajo; «atrás» hace de cancelar.
    function detalle(id, { alGuardar, alOcupar, mensaje }) {
      const guardar = element('button', 'squad-action ep-grande ep-guardar', element('span', 'ep-guardar-texto', id === 'correo' ? 'Enviar enlace' : 'Guardar cambios'), rueda())
      // El error general va en la barra, encima del botón: así se ve aunque la barra esté pegada abajo.
      const general = alerta()
      general.className = 'ep-error empty:hidden'
      const barraGuardar = element('div', 'ep-barra', general, guardar)
      const form = element('form', '')
      form.id = `ep-form-${id}`
      let campos
      let validar
      let accion
      let contenido

      if (id === 'nombre') {
        // Sin contador: el servidor no pone un máximo al nombre.
        const nick = campo('nickname', 'Nombre de usuario', { valor: perfil.nickname, autocompletar: 'nickname', glifo: element('span', 'ep-arroba', '@'), ayuda: 'Al guardar comprobamos que nadie más lo use.' })
        campos = { nickname: nick }
        validar = validarNombre
        accion = async ({ nickname }) => {
          Object.assign(perfil, await api.updateProfile({ nickname: nickname.trim() }))
          return 'Nombre de usuario actualizado.'
        }
        const escuadrones = element('span', 'ep-miembro-linea empty:hidden')
        const miembro = element('div', 'ep-miembro')
        const pintarMiembro = () => {
          const visto = nick.input.value.trim() || perfil.nickname
          miembro.replaceChildren(
            fotoAvatar({ nombre: visto, fotoUrl: perfil.foto_url, className: 'ep-miembro-foto' }),
            element('span', 'ep-miembro-texto', element('span', 'ep-fila-etiqueta', visto), escuadrones))
        }
        nick.input.addEventListener('input', pintarMiembro)
        pintarMiembro()
        api.listSquads?.().then((lista) => { escuadrones.textContent = lista.map((escuadron) => escuadron.nombre).join(' · ') }, () => {})
        contenido = [tarjeta('nombre', 'Tus compañeros de escuadrón te ven con este nombre.',
          nick.fila,
          element('figure', 'ep-muestra', element('figcaption', 'ep-muestra-titulo', 'Así te ven en tus escuadrones'), miembro),
          barraGuardar)]
      }

      if (id === 'correo') {
        const pendiente = perfil.email_pendiente
        const nuevo = campo('email', pendiente ? 'Cambiar a otro correo' : 'Correo nuevo', { tipo: 'email', autocompletar: 'email', marcador: 'nombre@correo.com', glifo: icon('mail') })
        campos = { email: nuevo }
        validar = validarCorreo(perfil.email)
        accion = async ({ email }) => {
          Object.assign(perfil, await api.requestProfileEmail(email))
          return 'Enlace enviado al correo nuevo. Confírmalo para aplicar el cambio.'
        }
        const okReenvio = correcto()
        const falloReenvio = alerta()
        const enviado = correcto()
        enviado.textContent = mensaje ?? ''
        const reenviar = button('ep-enlace cursor-pointer disabled:cursor-default', async () => {
          reenviar.disabled = true
          reenviar.textContent = 'Reenviando…'
          enviado.textContent = ''
          okReenvio.textContent = ''
          falloReenvio.textContent = ''
          try {
            await api.requestProfileEmail(pendiente)
            okReenvio.textContent = 'Enlace reenviado. Revisa tu correo.'
          } catch (causa) {
            falloReenvio.textContent = profileError(causa)
          } finally {
            reenviar.disabled = false
            reenviar.textContent = 'Reenviar enlace'
          }
        }, 'Reenviar enlace')
        const correoFila = (etiqueta, valor, marca, ...extra) => element('div', 'ep-correo',
          element('div', 'ep-correo-texto', element('span', 'ep-correo-etiqueta', etiqueta), element('span', 'ep-correo-valor', valor), ...extra), marca)
        contenido = [tarjeta('correo',
          pendiente ? `Abre el enlace que enviamos a ${pendiente}. Hasta entonces entras con ${perfil.email}.` : 'Es el correo con el que entras en HabitSquad.',
          element('div', 'ep-correos',
            correoFila('Correo actual', perfil.email, insignia('Verificado', 'ok')),
            pendiente && correoFila('Sin confirmar', pendiente, insignia('Pendiente', 'aviso'), reenviar)),
          enviado, okReenvio, falloReenvio,
          nuevo.fila,
          element('p', 'squad-notice ep-info', icon('mail'), 'Te enviaremos un enlace. El cambio se aplica cuando lo abras.'),
          barraGuardar)]
      }

      if (id === 'contrasena') {
        campos = {
          password_actual: clave('password_actual', 'Contraseña actual', 'current-password'),
          password: clave('password', 'Nueva contraseña', 'new-password'),
          password_confirm: clave('password_confirm', 'Repite la nueva', 'new-password'),
        }
        validar = validarContrasena
        accion = async (valores) => {
          await api.changeProfilePassword(valores)
          return 'Contraseña actualizada. Usa la nueva la próxima vez que inicies sesión.'
        }
        // Lista que se marca en verde mientras escribes, con las mismas reglas que validarContrasena.
        const reglas = [
          ['Al menos 8 caracteres', (nueva) => nueva.length >= 8],
          ['No solo números', (nueva) => nueva !== '' && !/^\d+$/.test(nueva)],
          ['Las dos coinciden', (nueva, repetida) => nueva !== '' && nueva === repetida],
        ]
        // El lector de pantalla oye «cumplida» o «pendiente»: el verde y la marca no se leen.
        const marcas = reglas.map(([texto]) => element('li', 'ep-regla', element('span', 'ep-regla-marca', icon('check', 'h-3.5 w-3.5', 3.5)), texto, element('span', 'sr-only')))
        const pintarReglas = () => reglas.forEach(([, cumple], indice) => {
          const cumplida = cumple(campos.password.input.value, campos.password_confirm.input.value)
          marcas[indice].toggleAttribute('data-cumple', cumplida)
          marcas[indice].lastElementChild.textContent = cumplida ? ': cumplida' : ': pendiente'
        })
        form.addEventListener('input', pintarReglas)
        pintarReglas()
        const mayusculas = element('p', 'ep-ayuda empty:hidden')
        mayusculas.dataset.tono = 'aviso'
        const lista = Object.values(campos)
        for (const { input } of lista) {
          const revisar = (evento) => { mayusculas.textContent = evento.getModifierState?.('CapsLock') ? 'Tienes activadas las mayúsculas.' : '' }
          input.addEventListener('keydown', revisar)
          input.addEventListener('keyup', revisar)
        }
        contenido = [tarjeta('contrasena', 'Al cambiarla, la anterior deja de servir.',
          ...lista.map(({ fila }) => fila), mayusculas, element('ul', 'ep-reglas', ...marcas), barraGuardar)]
      }

      if (id === 'hora') {
        // Dos ruedas verticales (horas y minutos) dentro de la bandeja: se desliza y la del centro es la elegida.
        // Debajo, las horas habituales mueven las ruedas.
        const input = element('input')
        Object.assign(input, { type: 'time', hidden: true, name: 'hora_aviso', value: perfil.hora_aviso })
        const dos = (numero) => String(numero).padStart(2, '0')
        const partes = () => input.value.split(':')
        const poner = (hora) => {
          if (hora === input.value) return
          input.value = hora
          input.dispatchEvent(new Event('input', { bubbles: true }))
        }
        const tambor = (nombre, cantidad, elegir) => {
          const items = Array.from({ length: cantidad }, (_, numero) => {
            const item = element('div', 'ep-tambor-item', dos(numero))
            item.addEventListener('click', () => elegir(numero))
            return item
          })
          const nodo = element('div', 'ep-tambor', ...items)
          nodo.tabIndex = 0
          nodo.setAttribute('role', 'spinbutton')
          nodo.setAttribute('aria-label', nombre)
          nodo.setAttribute('aria-valuemin', '0')
          nodo.setAttribute('aria-valuemax', String(cantidad - 1))
          // Al dejar de deslizar (y de ajustarse al centro), se elige la fila del centro.
          let espera
          nodo.addEventListener('scroll', () => {
            clearTimeout(espera)
            espera = setTimeout(() => elegir(Math.min(cantidad - 1, Math.max(0, Math.round(nodo.scrollTop / items[0].offsetHeight)))), 120)
          })
          nodo.addEventListener('keydown', (evento) => {
            const paso = { ArrowUp: 1, ArrowDown: -1 }[evento.key]
            if (!paso) return
            evento.preventDefault()
            elegir((Number(nodo.getAttribute('aria-valuenow')) + paso + cantidad) % cantidad)
          })
          const colocar = (indice, suave) => {
            items.forEach((item, numero) => item.toggleAttribute('data-elegido', numero === indice))
            nodo.setAttribute('aria-valuenow', String(indice))
            nodo.setAttribute('aria-valuetext', `${dos(indice)} ${nombre.toLowerCase()}`)
            const destino = indice * items[0].offsetHeight
            if (Math.abs(nodo.scrollTop - destino) > 1) nodo.scrollTo?.({ top: destino, behavior: suave ? 'smooth' : 'instant' })
          }
          return { nodo, colocar }
        }
        const horas = tambor('Horas', 24, (hora) => poner(`${dos(hora)}:${partes()[1]}`))
        const minutos = tambor('Minutos', 60, (minuto) => poner(`${partes()[0]}:${dos(minuto)}`))
        const banda = element('span', 'ep-ruedas-banda')
        const puntos = element('span', 'ep-ruedas-puntos', ':')
        banda.setAttribute('aria-hidden', 'true')
        puntos.setAttribute('aria-hidden', 'true')
        const ruedas = element('div', 'ep-ruedas', banda, horas.nodo, puntos, minutos.nodo)
        const chips = HORAS.map((hora) => button('ep-chip cursor-pointer disabled:cursor-default', () => poner(hora), hora))
        const grupoChips = element('div', 'ep-chips', ...chips)
        grupoChips.setAttribute('role', 'group')
        grupoChips.setAttribute('aria-label', 'Horas habituales')
        const cambio = element('p', 'ep-ayuda')
        const colocarRuedas = (suave) => {
          const [hora, minuto] = partes().map(Number)
          horas.colocar(hora, suave)
          minutos.colocar(minuto, suave)
        }
        const pintar = () => {
          colocarRuedas(true)
          chips.forEach((chip, indice) => chip.setAttribute('aria-pressed', String(HORAS[indice] === input.value)))
          const sinGuardar = input.value !== perfil.hora_aviso
          cambio.textContent = sinGuardar ? `Sin guardar: ahora sigue a las ${perfil.hora_aviso}.` : 'Desliza para cambiar la hora. Por defecto, a las 20:00.'
          cambio.dataset.tono = sinGuardar ? 'aviso' : ''
        }
        input.addEventListener('input', pintar)
        pintar()
        // Las ruedas solo se pueden mover cuando ya están en la página.
        requestAnimationFrame(() => colocarRuedas(false))
        const error = errorDe('hora')
        campos = { hora_aviso: { input, error } }
        validar = ({ hora_aviso }) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(hora_aviso) ? {} : { hora_aviso: 'Elige una hora.' })
        accion = async ({ hora_aviso }) => {
          Object.assign(perfil, await api.updateProfile({ hora_aviso }))
          return 'Hora del aviso guardada.'
        }
        contenido = [tarjeta('hora', 'Si a esta hora aún no has subido la prueba, te avisamos.',
          element('div', 'ep-hora', element('span', 'ep-hora-antes', 'Cada día a las'), ruedas, grupoChips),
          error, cambio, barraGuardar), input]
      }

      if (id === 'texto') {
        const area = element('textarea', 'ep-area')
        Object.assign(area, { id: 'ep-mensaje', name: 'mensaje_aviso', rows: 3, placeholder: MENSAJE_PREDETERMINADO, value: perfil.mensaje_aviso ?? '' })
        area.setAttribute('aria-invalid', 'false')
        const rotulo = element('label', 'ep-etiqueta', 'Tu mensaje')
        rotulo.htmlFor = area.id
        const error = errorDe('mensaje')
        const contador = element('span', 'ep-contador')
        contador.setAttribute('aria-hidden', 'true')
        const cambio = element('p', 'ep-ayuda')
        const predeterminado = button('ep-enlace cursor-pointer disabled:cursor-default', () => {
          area.value = ''
          area.dispatchEvent(new Event('input', { bubbles: true }))
          area.focus()
        }, 'Usar el predeterminado')
        // La muestra de la app (logo, «HabitSquad», «ahora» y el texto) sobre una pantalla de bloqueo con la hora del aviso.
        const muestra = muestraAviso({ mensaje: perfil.mensaje_aviso ?? undefined })
        const bloqueo = element('figure', 'ep-bloqueo',
          element('p', 'ep-bloqueo-hora', perfil.hora_aviso),
          element('figcaption', 'ep-bloqueo-texto', 'Así te llegará'),
          muestra.root.lastElementChild)
        const largo = () => Array.from(area.value.trim()).length
        const pintar = () => {
          const guardado = perfil.mensaje_aviso ?? null
          const sinGuardar = (area.value.trim() || null) !== guardado
          contador.textContent = `${largo()}/${MAX_TEXTO}`
          contador.toggleAttribute('data-pasado', largo() > MAX_TEXTO)
          // Solo al cruzar el límite: si no, el lector de pantalla repite el error con cada tecla.
          const marcado = area.getAttribute('aria-invalid') === 'true'
          if (largo() > MAX_TEXTO && !marcado) setFieldError(area, error, TEXTO_LARGO)
          else if (largo() <= MAX_TEXTO && marcado) clearFieldError(area, error)
          muestra.actualizar(area.value.trim())
          predeterminado.hidden = area.value === ''
          cambio.textContent = sinGuardar ? 'Cambios sin guardar.' : guardado ? 'Este es tu mensaje guardado.' : 'Ahora usas el mensaje predeterminado.'
          cambio.dataset.tono = sinGuardar ? 'aviso' : ''
        }
        area.addEventListener('input', pintar)
        campos = { mensaje_aviso: { input: area, error } }
        validar = () => (largo() > MAX_TEXTO ? { mensaje_aviso: TEXTO_LARGO } : {})
        accion = async ({ mensaje_aviso }) => {
          const texto = mensaje_aviso.trim() || null
          Object.assign(perfil, await api.updateProfile({ mensaje_aviso: texto }))
          return texto ? 'Mensaje de aviso actualizado.' : 'Mensaje predeterminado restaurado.'
        }
        contenido = [tarjeta('texto', 'Lo que dirá el aviso si aún no has subido la prueba. Hasta 150 caracteres.',
          bloqueo,
          element('div', 'ep-campo', rotulo, element('div', 'ep-caja', area, contador), error,
            element('div', 'ep-pie-campo', cambio, predeterminado)),
          barraGuardar)]
        pintar()
      }

      form.append(...contenido)
      enviar({
        form, campos, boton: guardar, alerta: general, validar, accion, alGuardar,
        ocupado: (si) => {
          guardar.toggleAttribute('data-guardando', si)
          guardar.setAttribute('aria-busy', String(si))
          alOcupar(si)
          if (!si) pintarBotones()
        },
      })
      const valores = () => Object.values(campos).map(({ input }) => input.value.trim()).join('\n')
      const inicial = valores()
      const cambiado = () => valores() !== inicial
      // Sin cambios, Guardar se queda apagado.
      const pintarBotones = () => { guardar.disabled = !cambiado() }
      form.addEventListener('input', () => { if (form.getAttribute('aria-busy') !== 'true') pintarBotones() })
      pintarBotones()
      return { titulo: FILAS[id].etiqueta, form, cambiado, guardando: () => form.getAttribute('aria-busy') === 'true' }
    }

    // Navegación: la lista y cada pantalla de detalle, que entra desde la derecha.
    function mostrar(nodo, foco, direccion) {
      if (hojaSalir.open) hojaSalir.close()
      main.replaceChildren(nodo)
      if (!direccion) return
      requestAnimationFrame(() => foco.focus({ preventScroll: true }))
      if (!animar()) return
      nodo.animate(direccion === 'adelante'
        ? [{ transform: 'translateX(100%)' }, { transform: 'none' }]
        : [{ transform: 'translateX(-30%)', opacity: 0.3 }, { transform: 'none', opacity: 1 }],
      { duration: 420, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
    }

    function mostrarLista(direccion) {
      const desde = actual
      actual = null
      pendiente = () => false
      guardando = () => false
      refrescar()
      ladoLista.append(tarjetaPerfil)
      mostrar(lista, tituloLista, direccion)
      window.scrollTo({ top: posicion, behavior: 'instant' })
      if (desde) requestAnimationFrame(() => filas[desde].nodo.focus({ preventScroll: true }))
      if (hecho) {
        marcarGuardado(hecho.id, hecho.texto)
        hecho = null
      }
    }

    function mostrarDetalle(id, direccion, mensaje) {
      actual = id
      const atras = button(`${pillClass('secondary')} h-11 w-11 shrink-0 px-0 disabled:cursor-default disabled:opacity-50`, salir, icon('back'))
      atras.setAttribute('aria-label', 'Volver a Editar perfil')
      const pantalla = detalle(id, {
        mensaje,
        // El correo no cambia hasta que se confirma: se queda en su pantalla y enseña el cambio pendiente.
        // Si el guardado acaba cuando ya estás en otra pantalla, solo se apunta en la lista.
        alGuardar: (texto) => {
          // Un guardado que acaba cuando ya estás en otra pantalla de la app no toca su URL ni su scroll.
          if (!raiz.isConnected) return
          if (actual !== id) { refrescar(); marcarGuardado(id, texto); return }
          if (id === 'correo') {
            anuncio.textContent = texto
            mostrarDetalle('correo', null, texto)
          }
          else volver({ id, texto })
        },
        alOcupar: (si) => { atras.disabled = si },
      })
      pendiente = pantalla.cambiado
      guardando = pantalla.guardando
      const { nodo, titulo } = cabecera(atras, 'Editar perfil', pantalla.titulo)
      // En el escritorio, la tarjeta de perfil sigue a la izquierda; en el móvil se oculta.
      mostrar(element('div', COLUMNA, nodo, element('div', 'ep-rejilla',
        element('div', 'ep-lado ep-lado--detalle', tarjetaPerfil), element('div', 'ep-detalle', pantalla.form))), titulo, direccion)
      window.scrollTo({ top: 0, behavior: 'instant' })
      if (mensaje) requestAnimationFrame(() => titulo.focus({ preventScroll: true }))
    }

    // Cada detalle es una entrada del historial: el gesto de atrás del móvil vuelve a la lista.
    function abrir(id, direccion = 'adelante') {
      posicion = window.scrollY
      const url = new URL(location.href)
      url.searchParams.set('seccion', id)
      url.hash = ''
      history.pushState({ pvEp: id }, '', url)
      mostrarDetalle(id, direccion)
    }

    function salir() {
      if (pendiente()) abrirHoja(hojaSalir)
      else volver()
    }

    function volver(guardado = null) {
      hecho = guardado
      if (history.state?.pvEp) {
        saliendo = true
        history.back()
        return
      }
      quitarDestino()
      mostrarLista('atras')
    }

    function alNavegar() {
      if (!raiz.isConnected) { window.removeEventListener('popstate', alNavegar); return }
      const id = destino()
      // El gesto de atrás con cambios sin guardar: se vuelve a poner el detalle y se pregunta.
      // Mientras guarda, solo se vuelve a poner el detalle.
      if (actual && !DETALLES.includes(id) && !saliendo && (guardando() || pendiente())) {
        const url = new URL(location.href)
        url.searchParams.set('seccion', actual)
        url.hash = ''
        history.pushState({ pvEp: actual }, '', url)
        if (!guardando()) abrirHoja(hojaSalir)
        return
      }
      saliendo = false
      if (DETALLES.includes(id)) mostrarDetalle(id, 'adelante')
      else if (actual) mostrarLista('atras')
    }

    raiz.append(hojaFoto, hojaVista, hojaAvisos, hojaSalir)
    window.addEventListener('popstate', alNavegar)
    refrescar()
    pintarAvisos()
    avisos.consultar().then((estado) => { estadoAvisos = estado }, () => { estadoAvisos = 'desactivado' }).finally(() => pintarAvisos())

    // Un enlace que abre un detalle (#correo, ?seccion=hora) deja la lista debajo en el historial:
    // así «atrás» vuelve a la lista y pregunta si hay cambios sin guardar.
    const id = destino()
    if (DETALLES.includes(id)) {
      // Al recargar, el navegador guarda el estado: el detalle ya tiene su entrada y la lista va debajo.
      if (history.state?.pvEp === id) mostrarDetalle(id)
      else {
        quitarDestino()
        abrir(id, null)
      }
    } else {
      mostrarLista()
      if (id === 'foto') requestAnimationFrame(() => abrirHoja(hojaFoto))
      if (id === 'avisos') requestAnimationFrame(() => { filaAvisos.scrollIntoView?.({ block: 'center' }); interruptor.focus({ preventScroll: true }) })
    }
  }

  pintarBarra()
  void cargar()
  return raiz
}

function destino() {
  const params = new URLSearchParams(location.search)
  return params.get('seccion') ?? ANCLAS[location.hash.slice(1)] ?? null
}

function quitarDestino() {
  const url = new URL(location.href)
  url.searchParams.delete('seccion')
  url.hash = ''
  history.replaceState(history.state, '', url)
}
