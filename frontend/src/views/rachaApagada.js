import { getSquad, usarSalvavidas } from '../api.js'
import { appLayout } from '../components/appLayout.js'
import { pillLink } from '../components/buttons.js'
import { element } from '../components/dom.js'
import { squadNavigation } from '../components/panel/navigation.js'
import { salvavidasContenido } from '../components/panel/salvavidas.js'

export function rachaApagadaScreen({ api = { getSquad, usarSalvavidas } } = {}) {
  const id = new URLSearchParams(window.location.search).get('id')
  const valido = /^[1-9]\d*$/.test(id ?? '')
  const volver = pillLink({ href: valido ? `/escuadrones/panel?id=${id}` : '/escuadrones', variant: 'secondary' },
    valido ? 'Volver al panel' : 'Mis escuadrones')
  const { contenido, aviso, cargar } = salvavidasContenido({ id, api })
  const body = element('div', 'mx-4 mt-5 grid max-w-xl gap-4 lg:mx-0', contenido, aviso, volver)
  const root = appLayout({ active: 'escuadron', kicker: 'Escuadrón', title: 'Salvavidas de racha',
    body, navItems: squadNavigation(valido ? id : null) })

  if (valido) void cargar()
  else aviso.textContent = 'Selecciona un escuadrón para consultar su racha.'
  return root
}
