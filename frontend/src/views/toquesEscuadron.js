import '../toques.css'
import { getProfile, getSquad, listSquads, sendTouch } from '../api.js'
import { conectarEscuadron } from '../tiempoReal.js'
import { accountMenu } from '../components/accountMenu.js'
import { appLayout } from '../components/appLayout.js'
import { element } from '../components/dom.js'
import { squadId, squadNavigation } from '../components/panel/navigation.js'
import { toquesPanel } from '../components/toques.js'

// Pestaña «Toques» del escuadrón: el mismo panel de toques, ya con el escuadrón elegido.
export function toquesEscuadronScreen({
  id,
  onLogout,
  api = { getProfile, getSquad, listSquads, sendTouch },
  demo = false,
  conectar = conectarEscuadron,
} = {}) {
  const escuadron = squadId(id)
  return appLayout({
    active: 'toques',
    kicker: demo ? 'Escuadrón de ejemplo' : 'Escuadrón',
    title: 'Toques',
    navItems: squadNavigation(escuadron),
    trailing: accountMenu({ loadProfile: () => api.getProfile(), onLogout }),
    body: element('div', 'alerts-content alerts-content--tabs',
      toquesPanel({ api, demo, conectar: demo ? undefined : conectar, escuadron })),
  })
}
