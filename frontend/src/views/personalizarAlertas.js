import { getProfile, updateProfile } from '../api.js'
import { accountMenu } from '../components/accountMenu.js'
import { editorMensajeAviso } from '../components/alertas/editorMensajeAviso.js'
import { appLayout } from '../components/appLayout.js'
import { card, cardLabel, pillButtonClass } from '../components/card.js'
import { element } from '../components/dom.js'
import { icon } from '../components/icons.js'
import { profileLink } from '../components/perfil.js'

export function personalizarAlertasScreen({ onLogout, api = { getProfile, updateProfile } } = {}) {
  const cuenta = element('div', '', accountMenu({ onLogout }))
  const mensaje = editorMensajeAviso({
    actualizarPerfil: (cambios) => api.updateProfile(cambios),
    cargarMensaje: async () => {
      const perfil = await api.getProfile()
      cuenta.replaceChildren(accountMenu({ nombre: perfil.nickname, fotoUrl: perfil.foto_url, onLogout }))
      return perfil.mensaje_aviso
    },
  })
  const editor = card('min-w-0 lg:col-span-2',
    cardLabel('A tu manera', { icon: 'pencil' }),
    element('h2', 'mt-3 text-xl font-black', 'Un empujón con tus palabras'),
    element('p', 'mt-2 font-semibold text-ink-muted', 'Escribe lo que te gustaría leer cuando toque subir la prueba. Este mensaje solo cambia tus avisos.'),
    mensaje.root)
  const vistaPrevia = card('min-w-0 self-start',
    cardLabel('Vista previa', { icon: 'bell' }),
    element('div', 'mt-4', mensaje.vistaPrevia),
    element('p', 'mt-4 text-sm font-semibold text-ink-muted', 'La vista previa cambia mientras escribes. Pulsa «Guardar mensaje» para aplicarlo a tus próximos avisos.'),
    profileLink('/alertas', 'Volver a alertas', `${pillButtonClass} mt-4`))
  const volver = profileLink('/alertas', icon('back'), 'glass grid h-11 w-11 shrink-0 place-items-center rounded-full text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent')
  volver.setAttribute('aria-label', 'Volver a alertas')
  const root = appLayout({ active: 'alertas', kicker: 'Tus alertas', title: 'Texto de las alertas',
    body: element('div', 'mt-4 grid items-start gap-3 px-4 lg:mt-6 lg:grid-cols-3 lg:gap-4 lg:px-0', editor, vistaPrevia),
    leading: volver, trailing: cuenta, showSidebar: false, detail: true })

  return root
}
