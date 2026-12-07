import { getSquad, usarSalvavidas } from '../../api.js'
import { pillClass } from '../buttons.js'
import { card, cardLabel, cardValue } from '../card.js'
import { button, element } from '../dom.js'
import { icon } from '../icons.js'
import { hueco } from './panelCargando.js'

// Estado y botón del salvavidas; lo usan la pantalla de racha y el modal del panel.
export function salvavidasContenido({ id, api = { getSquad, usarSalvavidas }, alRecuperar, className = 'flex flex-col items-start gap-4' } = {}) {
  const contenido = card(className)
  const aviso = element('p', 'font-bold text-ink-muted')
  aviso.setAttribute('role', 'status')

  function pintar(estado) {
    const dias = estado.racha || estado.salvavidas_racha_recuperable
    const unidad = dias === 1 ? 'día' : 'días'
    const disponible = estado.salvavidas_disponible === true
    const titulo = estado.racha > 0 ? 'Racha activa' : 'Racha apagada'
    const cupo = estado.salvavidas_usado_este_mes ? '0 de 1 usos disponibles este mes' : '1 de 1 usos disponibles este mes'
    const detalle = estado.racha > 0 ? `Tu escuadrón lleva ${dias} ${unidad} de racha.`
      : disponible ? `Recupera la racha de ${dias} ${unidad} hoy antes de las 23:59 (hora peninsular).`
        : 'Ahora mismo el escuadrón no puede recuperar la racha.'
    const usar = button(`${pillClass()} disabled:cursor-default disabled:opacity-50`, async () => {
      usar.disabled = true
      aviso.textContent = 'Recuperando la racha…'
      try {
        pintar(await api.usarSalvavidas(id))
        aviso.textContent = '¡Racha recuperada!'
        alRecuperar?.()
      } catch (error) {
        await cargar(error.data?.detail || 'No se ha podido confirmar la recuperación. Revisa el estado de la racha.')
      }
    }, 'Usar salvavidas')
    usar.disabled = !disponible
    contenido.replaceChildren(cardLabel(titulo, { icon: 'flame' }), cardValue(detalle), element('p', 'font-semibold', cupo), usar)
  }

  async function cargar(mensaje = '') {
    const esqueleto = element('div', 'grid w-full gap-3', hueco('h-3.5 w-24'), hueco('h-6 w-4/5', 'rounded-lg'), hueco('h-3.5 w-40'), hueco('h-11 w-40'))
    esqueleto.setAttribute('aria-hidden', 'true')
    contenido.replaceChildren(esqueleto)
    aviso.textContent = 'Consultando la racha…'
    try {
      const estado = await api.getSquad(id)
      if (typeof estado.salvavidas_disponible !== 'boolean') {
        aviso.textContent = 'El salvavidas todavía no está disponible para este escuadrón.'
        return
      }
      pintar(estado)
      aviso.textContent = mensaje
    } catch (error) {
      aviso.textContent = error.data?.detail || 'No se ha podido consultar la racha.'
      contenido.append(button(pillClass('secondary'), () => cargar(), 'Reintentar'))
    }
  }

  return { contenido, aviso, cargar }
}

// Modal nativo: mantiene el foco dentro y hace inerte el fondo.
export function salvavidasDialog({ id, api, alRecuperar }) {
  const dialog = element('dialog', 'squad-dialog')
  dialog.setAttribute('aria-label', 'Salvavidas de racha')
  const { contenido, aviso, cargar } = salvavidasContenido({ id, api, alRecuperar, className: 'flex flex-col items-start gap-4 !p-0 !shadow-none' })
  const cerrar = button('squad-dismiss', () => dialog.close(), icon('close'))
  cerrar.setAttribute('aria-label', 'Cerrar')
  dialog.append(element('div', 'squad-dialog-content',
    element('div', 'flex items-center justify-between gap-3', element('h2', 'text-xl font-black', 'Salvavidas de racha'), cerrar),
    element('div', 'mt-4 grid gap-3', contenido, aviso)))
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close() })
  dialog.addEventListener('close', () => dialog.remove())
  return { abrir() { document.body.append(dialog); dialog.showModal(); void cargar() } }
}
