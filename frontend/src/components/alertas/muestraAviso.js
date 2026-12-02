import { element } from '../dom.js'

export const MENSAJE_PREDETERMINADO = 'Todavía no has subido la prueba de hoy.'

export function muestraAviso({ mensaje = MENSAJE_PREDETERMINADO, className = '' } = {}) {
  const logo = element('img', 'h-9 w-9 shrink-0 rounded-[0.625rem]')
  logo.src = '/icons/icon-192.png'
  logo.alt = ''
  const cuerpo = element('p', 'whitespace-pre-wrap font-extrabold [overflow-wrap:anywhere]', mensaje)
  const root = element(
    'figure',
    `min-w-0 rounded-[1.25rem] bg-[#f3f1f8] p-3 ${className}`.trim(),
    element('figcaption', 'mb-2 text-[0.8125rem] font-extrabold text-ink-muted', 'Así te llegará'),
    element(
      'div',
      'flex gap-3 rounded-2xl bg-white p-3 shadow-[0_1px_2px_rgb(0_0_0/0.06),0_8px_20px_-12px_rgb(60_30_140/0.3)]',
      logo,
      element(
        'div',
        'min-w-0 flex-1',
        element('p', 'flex justify-between gap-2 text-[0.8125rem] font-bold text-ink-muted', 'HabitSquad', element('span', '', 'ahora')),
        cuerpo,
      ),
    ),
  )
  return { root, actualizar: (texto) => { cuerpo.textContent = texto || MENSAJE_PREDETERMINADO } }
}
