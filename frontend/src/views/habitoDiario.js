import { ApiError, getDailyHabit, getSquad, saveDailyHabit } from '../api.js'
import { appLayout } from '../components/appLayout.js'
import { element } from '../components/dom.js'
import { icon } from '../components/icons.js'
import { hueco } from '../components/panel/panelCargando.js'
import { squadNavigation } from '../components/panel/navigation.js'
import mascotUrl from '../assets/mascota.webp'

const HABIT_MAX_LENGTH = 60
const PREDEFINED = { gimnasio: 'Ir al gimnasio', leer: 'Leer', estudiar: 'Estudiar' }
const SUGGESTIONS = [
  ['Leer 20 minutos', 'book', 'bg-[#efeaff] text-[#5b32ea]'],
  ['Ir al gimnasio', 'dumbbell', 'bg-[#fff1e6] text-[#c93400]'],
  ['Meditar 10 minutos', 'leaf', 'bg-[#e8f5ec] text-[#248a3d]'],
  ['Caminar 8.000 pasos', 'route', 'bg-[#e6f3ff] text-[#0878c9]'],
  ['Sin móvil en la cama', 'moon', 'bg-[#efeaff] text-[#5b32ea]'],
  ['Estudiar 1 hora', 'pencil', 'bg-[#fff1e6] text-[#c93400]'],
]

export function habitText(habit) {
  if (!habit) return null
  return habit.opcion === 'otro' ? habit.texto_personalizado : PREDEFINED[habit.opcion]
}

export function habitPayload(text) {
  const value = text.trim()
  const option = Object.keys(PREDEFINED).find((key) => PREDEFINED[key] === value)
  return { opcion: option ?? 'otro', texto_personalizado: option ? '' : value }
}

function errorMessage(error) {
  if (error instanceof ApiError) {
    if (error.status === 400) {
      const errors = error.data ?? {}
      const value = errors.texto_personalizado ?? errors.opcion ?? errors.detail
      if (Array.isArray(value)) return value.join(' ')
      if (typeof value === 'string') return value
      return 'Revisa la opción y el texto del hábito.'
    }
    if (error.status === 401) return 'Tu sesión ha caducado. Vuelve a iniciar sesión.'
    if (error.status === 403) return 'No tienes permiso para modificar el hábito de este escuadrón.'
    if (error.status === 404) return 'El escuadrón ya no existe. Vuelve a cargar tus escuadrones.'
  }
  return 'No se ha podido conectar. Comprueba tu conexión e inténtalo de nuevo.'
}

export function habitoDiarioScreen({ navigate, api = { getSquad, getDailyHabit, saveDailyHabit } } = {}) {
  const squadId = new URLSearchParams(window.location.search).get('escuadron')
  const validSquadId = Boolean(squadId && /^[1-9]\d*$/.test(squadId))
  const squadName = element('span', '', 'Mi hábito diario')
  const body = element('div', 'habit-detail mt-4 px-4 lg:mt-6 lg:px-0')
  const form = element('form', 'grid gap-4')
  form.noValidate = true
  const intro = element('aside', 'relative min-w-0 overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#6a45f0] to-[#4c28cc] p-5 text-white shadow-sm lg:p-6')
  const mascot = element('img', 'absolute right-3 -bottom-4 h-32 w-28 object-contain lg:right-8')
  mascot.src = mascotUrl
  mascot.alt = ''
  const preview = element('p', 'mt-1 pr-28 text-2xl leading-tight font-black break-words lg:text-3xl', 'Elige tu hábito')
  const previewHueco = hueco('mt-2 h-8 w-56 max-w-full bg-white/25', 'rounded-lg')
  previewHueco.setAttribute('aria-hidden', 'true')
  intro.append(mascot, element('p', 'text-xs font-extrabold tracking-wide text-white/75 uppercase', 'Cada día'), preview, previewHueco,
    element('ul', 'mt-4 flex flex-col gap-2 pr-28 text-sm font-bold text-white/90 lg:flex-row lg:gap-6',
      element('li', 'flex items-center gap-2', icon('camera', 'h-4 w-4 shrink-0'), 'Una foto antes de las 23:59'),
      element('li', 'flex items-center gap-2', icon('users', 'h-4 w-4 shrink-0'), 'Tu escuadrón la vota'),
      element('li', 'flex items-center gap-2', icon('flame', 'h-4 w-4 shrink-0'), 'Si fallas, la racha del escuadrón vuelve a cero')))
  const customLabel = element('label', 'block text-sm font-extrabold text-[#6e6e73]', '¿Qué harás cada día?')
  const custom = element('input', 'mt-2 h-12 w-full min-w-0 rounded-xl border-2 border-transparent bg-[#f2f2f7] px-3 font-semibold text-[#1d1d1f] outline-none focus:border-accent aria-invalid:border-red-600 disabled:opacity-60')
  custom.id = 'habito-texto'
  custom.name = 'habito'
  custom.maxLength = HABIT_MAX_LENGTH
  custom.placeholder = 'Ej. Leer 20 minutos'
  custom.autocomplete = 'off'
  customLabel.htmlFor = custom.id
  const counter = element('p', 'mt-2 text-right text-xs font-bold text-[#6e6e73]', '0/60')
  counter.id = 'habito-contador'
  custom.setAttribute('aria-describedby', counter.id)
  const customArea = element('div', 'min-w-0', customLabel, custom, counter)
  // Esqueleto mientras llega el hábito guardado, para que el campo no salte.
  const esqueleto = element('div', 'grid gap-3', hueco('h-3.5 w-36'), hueco('h-12 w-full', 'rounded-xl'), hueco('mt-2 h-3 w-28'),
    element('div', 'grid grid-cols-2 gap-2 lg:grid-cols-3', ...Array.from({ length: 6 }, () => hueco('h-11 w-full'))), hueco('mt-3 h-[3.25rem] w-full'))
  esqueleto.setAttribute('aria-hidden', 'true')
  const choices = element('fieldset', 'mt-1 min-w-0')
  choices.append(element('legend', 'mb-2 text-xs font-bold text-[#6e6e73]', 'Ideas para empezar'))
  const suggestions = element('div', 'flex flex-wrap gap-2 lg:grid lg:grid-cols-3')
  const radios = SUGGESTIONS.map(([value, glyph, color]) => {
    const radio = element('input', 'sr-only peer')
    radio.type = 'radio'
    radio.name = 'idea-habito'
    radio.value = value
    radio.setAttribute('aria-label', value)
    const check = element('span', 'hidden text-accent peer-checked:block', '✓')
    check.setAttribute('aria-hidden', 'true')
    const choice = element('label', 'inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border-2 border-transparent bg-[#f2f2f7] py-1.5 pr-3.5 pl-1.5 text-sm font-extrabold text-[#1d1d1f] has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent', radio,
      element('span', `grid h-8 w-8 shrink-0 place-items-center rounded-full ${color}`, icon(glyph, 'h-4 w-4 shrink-0')),
      value, check)
    suggestions.append(choice)
    return radio
  })
  choices.append(suggestions)
  const status = element('p', 'text-sm font-semibold text-[#6e6e73]')
  status.setAttribute('role', 'status')
  status.setAttribute('aria-live', 'polite')
  const error = element('p', 'text-sm font-bold text-red-700')
  error.id = 'habito-error'
  error.setAttribute('role', 'alert')
  const retry = element('button', 'min-h-11 font-bold text-accent underline', 'Reintentar')
  retry.type = 'button'
  retry.hidden = true
  const save = element('button', 'mt-5 flex min-h-[3.25rem] w-full items-center justify-center rounded-full bg-accent px-6 text-[1.0625rem] font-extrabold text-white disabled:opacity-50', 'Guardar hábito')
  save.type = 'submit'
  const back = element('a', 'glass grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink')
  back.href = '/escuadrones'
  back.dataset.link = ''
  back.setAttribute('aria-label', 'Volver al panel')
  back.append(icon('back'))
  const chooseSquad = element('a', 'inline-flex min-h-11 items-center font-bold text-accent', 'Ir a Mis escuadrones')
  chooseSquad.href = '/escuadrones'
  chooseSquad.dataset.link = ''
  chooseSquad.hidden = true
  const notices = element('div', 'mb-4 space-y-2', status, error, retry, chooseSquad)
  form.append(intro, element('section', 'min-w-0 rounded-[1.75rem] bg-white p-5 shadow-sm lg:p-6', esqueleto, customArea, choices, save))
  body.append(notices, form)

  let loading = true
  let saving = false
  let ready = false
  let edited = false
  let requestVersion = 0
  function sync() {
    // Preparar un hábito no requiere red; solo guardarlo requiere un escuadrón validado.
    choices.disabled = saving
    custom.disabled = saving
    counter.textContent = `${custom.value.length}/${HABIT_MAX_LENGTH}`
    preview.textContent = custom.value.trim() || 'Elige tu hábito'
    const cargando = loading && !edited
    esqueleto.hidden = !cargando
    customArea.hidden = choices.hidden = save.hidden = cargando
    preview.hidden = cargando
    previewHueco.hidden = !cargando
    save.disabled = loading || saving || !ready
    save.textContent = saving ? 'Guardando…' : 'Guardar hábito'
    form.setAttribute('aria-busy', String(loading || saving))
    radios.forEach((radio) => { radio.checked = radio.value === custom.value })
  }
  function populate(habit) {
    custom.value = habit?.opcion === 'otro' ? habit.texto_personalizado : PREDEFINED[habit?.opcion] ?? ''
    custom.removeAttribute('aria-invalid')
  }
  async function loadHabit() {
    if (!validSquadId) {
      loading = false
      status.textContent = 'Elige primero un escuadrón en Mis escuadrones para guardar tu hábito.'
      chooseSquad.hidden = false
      sync()
      return
    }
    const version = ++requestVersion
    loading = true
    ready = false
    retry.hidden = true
    chooseSquad.hidden = true
    error.textContent = ''
    status.textContent = 'Cargando hábito…'
    back.href = `/escuadrones/panel?id=${squadId}`
    sync()
    try {
      const squad = await api.getSquad(squadId)
      if (version !== requestVersion) return
      squadName.textContent = squad.nombre
      const habit = await api.getDailyHabit(squadId)
      if (version !== requestVersion) return
      // Una respuesta lenta no debe borrar lo que el usuario acaba de escribir.
      if (!edited) populate(habit)
      ready = true
      status.textContent = edited ? 'Tu hábito está listo para guardar.' : habit ? 'Hábito cargado.' : 'Todavía no has elegido un hábito en este escuadrón.'
    } catch (cause) {
      if (version !== requestVersion) return
      status.textContent = ''
      error.textContent = errorMessage(cause)
      retry.hidden = false
      chooseSquad.hidden = !(cause instanceof ApiError && [403, 404].includes(cause.status))
    } finally {
      if (version === requestVersion) { loading = false; sync() }
    }
  }
  choices.addEventListener('change', () => {
    edited = true
    custom.value = radios.find((radio) => radio.checked)?.value ?? custom.value
    if (ready) { error.textContent = ''; status.textContent = '' }
    custom.removeAttribute('aria-invalid'); sync()
  })
  custom.addEventListener('input', () => {
    edited = true
    if (ready) { error.textContent = ''; status.textContent = '' }
    custom.removeAttribute('aria-invalid'); sync()
  })
  retry.addEventListener('click', loadHabit)
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (loading || saving || !ready) return
    const text = custom.value.trim()
    error.textContent = ''
    status.textContent = ''
    if (!text || text.length > HABIT_MAX_LENGTH) {
      error.textContent = 'Elige una idea o escribe un hábito de entre 1 y 60 caracteres.'
      custom.setAttribute('aria-invalid', 'true')
      custom.focus()
      return
    }
    saving = true
    sync()
    try {
      const habit = await api.saveDailyHabit(squadId, habitPayload(text))
      populate(habit)
      status.textContent = 'Hábito guardado en tu escuadrón.'
      navigate?.(`/escuadrones/panel?id=${squadId}`)
    } catch (cause) {
      error.textContent = errorMessage(cause)
    } finally {
      saving = false
      sync()
    }
  })
  sync()
  void loadHabit()
  const page = appLayout({ active: 'habito', kicker: squadName, title: 'Tu hábito diario', leading: back, body, detail: true,
    navItems: squadNavigation(squadId) })
  if (validSquadId) {
    for (const link of page.querySelectorAll('a[href="/habito"]')) {
      link.href = `/habito?escuadron=${squadId}`
    }
  }
  return page
}
