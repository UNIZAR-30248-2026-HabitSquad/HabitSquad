import '../toques.css'
import { getProfile, getSquad, listSquads, sendTouch } from '../api.js'
import { conectarEscuadron } from '../tiempoReal.js'
import { controlesAvisos } from '../components/alertas/controlesAvisos.js'
import { accountMenu } from '../components/accountMenu.js'
import { MENSAJE_PREDETERMINADO, muestraAviso } from '../components/alertas/muestraAviso.js'
import { appLayout } from '../components/appLayout.js'
import { card, cardLabel, pillButtonClass } from '../components/card.js'
import { element } from '../components/dom.js'
import { icon } from '../components/icons.js'
import { mascota } from '../components/mascota.js'
import { toquesPanel } from '../components/toques.js'

export function alertasScreen({
  onLogout,
  api = { getProfile, getSquad, listSquads, sendTouch },
  avisos,
  almacen,
  demo = false,
  conectar = conectarEscuadron,
} = {}) {
  const perfil = api.getProfile()
  const muestra = muestraAviso({ mensaje: 'Cargando tu mensaje…', className: 'lg:w-72 lg:shrink-0' })

  const permiso = card(
    'lg:col-span-3 flex flex-col gap-5 lg:flex-row lg:items-center',
    controlesAvisos({ avisos, almacen }),
    muestra.root,
  )

  const hora = element('p', 'mt-1 text-[2.5rem] leading-none font-black tabular-nums', '—')
  const notaHora = element('p', 'mt-2 mb-4 text-[0.8125rem] font-bold text-ink-muted', 'Cada uno elige su hora en el perfil.')
  const cambiarHora = element('a', `${pillButtonClass} mt-auto self-start`, icon('pencil', 'h-4 w-4 shrink-0'), 'Cambiar hora')
  cambiarHora.href = '/perfil/editar#recordatorio'
  cambiarHora.dataset.link = ''
  const tuAviso = card('flex flex-col', cardLabel('Tu aviso', { icon: 'clock' }), hora, notaHora, cambiarHora)

  const mensaje = element('p', 'mt-3 whitespace-pre-wrap font-bold [overflow-wrap:anywhere]', 'Cargando tu mensaje…')
  const personalizar = element('a', `${pillButtonClass} mt-4 self-start`, icon('pencil', 'h-4 w-4 shrink-0'), 'Personalizar texto')
  personalizar.href = '/alertas/personalizar'
  personalizar.dataset.link = ''
  const tuMensaje = card('min-w-0 lg:col-span-4', cardLabel('Texto de tus alertas', { icon: 'bell' }), mensaje,
    element('p', 'mt-2 text-sm font-semibold text-ink-muted', 'Elige las palabras que te animen a subir la prueba. Solo cambia tus avisos.'), personalizar)
  const intro = element('div', 'alerts-intro', mascota('alerts-intro-mascot'),
    element('div', 'min-w-0', element('p', 'alerts-intro-title', 'La constancia se contagia'),
      element('p', 'mt-2 font-semibold text-ink-muted', 'Recuerda tu hábito y anima a quienes lo comparten contigo.')))
  const body = element('div', 'alerts-content', intro,
    demo && element('p', 'text-sm font-bold text-accent', 'Vista de ejemplo · Ningún toque ni aviso se envía fuera de esta pantalla.'),
    toquesPanel({ api, demo, conectar: demo ? undefined : conectar }),
    element('div', 'grid gap-4 lg:grid-cols-4', permiso, tuAviso, tuMensaje))
  const cuenta = accountMenu({ loadProfile: () => perfil, onLogout })
  const volver = element('a', 'glass grid h-11 w-11 shrink-0 place-items-center rounded-full text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent', icon('back'))
  volver.href = '/escuadrones'
  volver.dataset.link = ''
  volver.setAttribute('aria-label', 'Volver a mis escuadrones')
  const root = appLayout({ active: 'alertas', kicker: 'Tu cuenta', title: 'Alertas y toques', body, trailing: cuenta,
    leading: volver, showSidebar: false, detail: true })
  root.querySelector('h1').classList.remove('truncate')

  perfil.then(
    (datos) => {
      hora.textContent = datos.hora_aviso
      mensaje.textContent = datos.mensaje_aviso || MENSAJE_PREDETERMINADO
      muestra.actualizar(datos.mensaje_aviso)
    },
    () => {
      notaHora.textContent = 'No se ha podido cargar tu hora. Vuelve a entrar en un rato.'
      mensaje.textContent = 'No se ha podido cargar tu mensaje. Entra en «Personalizar texto» para reintentarlo.'
      muestra.actualizar('No se ha podido cargar tu mensaje.')
    },
  )

  return root
}
