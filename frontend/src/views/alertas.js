import '../toques.css'
import { getProfile, getSquad, listSquads, sendTouch } from '../api.js'
import { conectarEscuadron } from '../tiempoReal.js'
import { accountMenu } from '../components/accountMenu.js'
import { appLayout } from '../components/appLayout.js'
import { element } from '../components/dom.js'
import { icon } from '../components/icons.js'
import { toquesPanel } from '../components/toques.js'

export function alertasScreen({
  onLogout,
  api = { getProfile, getSquad, listSquads, sendTouch },
  demo = false,
  conectar = conectarEscuadron,
} = {}) {
  const body = element('div', 'alerts-content', toquesPanel({ api, demo, conectar: demo ? undefined : conectar }))
  const cuenta = accountMenu({ loadProfile: () => api.getProfile(), onLogout })
  const volver = element('a', 'glass grid h-11 w-11 shrink-0 place-items-center rounded-full text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent', icon('back'))
  volver.href = '/escuadrones'
  volver.dataset.link = ''
  volver.setAttribute('aria-label', 'Volver a mis escuadrones')
  const root = appLayout({ active: 'alertas', kicker: 'Tu cuenta', title: 'Alertas y toques', body, trailing: cuenta,
    leading: volver, showSidebar: false, detail: true })
  root.querySelector('h1').classList.remove('truncate')
  return root
}
