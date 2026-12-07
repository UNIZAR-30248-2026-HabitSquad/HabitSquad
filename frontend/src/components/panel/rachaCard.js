import mascotUrl from '../../assets/mascota.webp'
import cintaAzul from '../../assets/mascota-cinta-azul.webp'
import cintaBlanca from '../../assets/mascota-cinta-blanca.webp'
import cintaMorada from '../../assets/mascota-cinta-morada.webp'
import cintaNegra from '../../assets/mascota-cinta-negra.webp'
import { card, cardLabel } from '../card.js'
import { element } from '../dom.js'

// De mayor a menor: gana el primer nivel que la racha alcanza.
const NIVELES = [
  {
    desde: 100,
    id: 'negra',
    nombre: 'Cinta negra',
    imagen: cintaNegra,
    fondo: 'from-[#2a2533] to-[#0f0c15] ring-2 ring-[#f2b630]/55 ring-inset',
    pastilla: 'bg-[#f2b630]/15 text-[#ffd76a] ring-1 ring-[#f2b630]/60 ring-inset',
  },
  { desde: 30, id: 'morada', nombre: 'Cinta morada', imagen: cintaMorada, fondo: 'from-[#7a3ae0] to-[#40188f]' },
  { desde: 7, id: 'azul', nombre: 'Cinta azul', imagen: cintaAzul, fondo: 'from-[#1f6fd6] to-[#0b3f94]' },
  { desde: 1, id: 'blanca', nombre: 'Cinta blanca', imagen: cintaBlanca, fondo: 'from-streak-ink to-[#9c3200]' },
  { desde: 0, id: 'apagada', imagen: mascotUrl, fondo: 'from-[#6f6a7a] to-[#4a4656]' },
]

export function rachaCard({ racha = 0, className = 'row-span-2' } = {}) {
  const nivel = NIVELES.find(({ desde }) => racha >= desde)
  const mascot = element('img', 'block h-24 w-auto select-none lg:h-36')
  mascot.src = nivel.imagen
  mascot.alt = ''
  mascot.draggable = false
  const llama = element(
    'span',
    `racha-llama -mb-1 mt-auto self-end ${nivel.id === 'apagada' ? '' : 'motion-safe:animate-bob'}`,
    mascot,
  )
  llama.dataset.nivel = nivel.id

  return card(
    `${className} flex flex-col overflow-hidden bg-gradient-to-br ${nivel.fondo} text-white`,
    cardLabel('Racha', { icon: 'flame', className: 'text-white' }),
    element('p', 'mt-1 text-[3.75rem] leading-none font-black lg:text-[5rem]', String(racha)),
    element('p', 'font-extrabold', racha === 1 ? 'día seguido' : 'días seguidos'),
    nivel.nombre &&
      element(
        'p',
        `mt-2 w-fit rounded-full px-2.5 py-0.5 text-[0.8125rem] font-extrabold ${nivel.pastilla ?? 'bg-black/15'}`,
        nivel.nombre,
      ),
    llama,
  )
}
