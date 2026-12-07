import { ApiError } from '../api.js'
import { element } from './dom.js'
import { clearFieldError, setFieldError } from './forms.js'
import { profileError } from './perfil.js'

const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp']
const MAX_FOTO = 5 * 1024 * 1024

export function validarNombre({ nickname }) {
  return nickname.trim() ? {} : { nickname: 'Escribe un nombre de usuario.' }
}

export function validarCorreo(actual) {
  return ({ email }) => {
    const valor = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) return { email: 'Escribe un correo válido.' }
    if (valor === actual.toLowerCase()) return { email: 'Escribe un correo diferente al actual.' }
    return {}
  }
}

export function validarContrasena(valores) {
  const errores = {}
  if (!valores.password_actual) errores.password_actual = 'Escribe tu contraseña actual.'
  if (valores.password.length < 8 || /^\d+$/.test(valores.password)) errores.password = 'Usa al menos 8 caracteres y no solo números.'
  if (!valores.password_confirm || valores.password_confirm !== valores.password) errores.password_confirm = 'Las contraseñas no coinciden.'
  return errores
}

// Valida, desactiva el formulario mientras guarda y pone los errores del servidor en su campo.
// El botón puede estar fuera del formulario: se enlaza con el atributo form.
export function enviar({ form, campos, boton, alerta, validar = () => ({}), accion, alGuardar, ocupado }) {
  form.noValidate = true
  boton.type = 'submit'
  boton.setAttribute('form', form.id)
  form.addEventListener('input', () => { alerta.textContent = '' })
  form.addEventListener('submit', async (evento) => {
    evento.preventDefault()
    if (boton.disabled) return
    alerta.textContent = ''
    for (const { input, error } of Object.values(campos)) clearFieldError(input, error)
    const valores = Object.fromEntries(Object.entries(campos).map(([nombre, { input }]) => [nombre, input.value]))
    const errores = validar(valores)
    if (Object.keys(errores).length) {
      for (const [nombre, mensaje] of Object.entries(errores)) setFieldError(campos[nombre].input, campos[nombre].error, mensaje)
      campos[Object.keys(errores)[0]].input.focus()
      return
    }
    boton.disabled = true
    ocupado(true)
    form.setAttribute('aria-busy', 'true')
    const controles = [...form.querySelectorAll('input, button, textarea, select')]
    controles.forEach((control) => { control.disabled = true })
    let mensaje = null
    try {
      mensaje = await accion(valores)
    } catch (causa) {
      let enCampo = false
      if (causa instanceof ApiError && causa.status === 400) {
        for (const [nombre, { input, error }] of Object.entries(campos)) {
          const texto = causa.data?.[nombre]
          if (texto) { setFieldError(input, error, Array.isArray(texto) ? texto[0] : texto); enCampo = true }
        }
      }
      if (!enCampo) alerta.textContent = profileError(causa)
    } finally {
      controles.forEach((control) => { control.disabled = false })
      boton.disabled = false
      ocupado(false)
      form.setAttribute('aria-busy', 'false')
      const foco = form.querySelector('[aria-invalid="true"]') ?? boton
      foco.focus()
    }
    if (mensaje) alGuardar(mensaje)
  })
}

// Dos entradas de archivo ocultas: cámara y galería. Solo acepta JPEG, PNG o WebP de hasta 5 MB.
export function elegirFoto({ alElegir, alFallar }) {
  function entrada(camara) {
    const input = element('input')
    input.type = 'file'
    input.hidden = true
    input.tabIndex = -1
    input.accept = TIPOS_FOTO.join(',')
    input.setAttribute('aria-label', camara ? 'Foto desde la cámara' : 'Foto de la galería')
    if (camara) input.setAttribute('capture', 'user')
    input.addEventListener('change', () => {
      const archivo = input.files?.[0]
      input.value = ''
      if (!archivo) return
      if (!TIPOS_FOTO.includes(archivo.type) || !archivo.size || archivo.size > MAX_FOTO) {
        alFallar('Elige una imagen JPEG, PNG o WebP de hasta 5 MB.')
        return
      }
      alElegir(archivo, URL.createObjectURL(archivo))
    })
    return input
  }
  const camara = entrada(true)
  const galeria = entrada(false)
  return { entradas: [camara, galeria], hacerFoto: () => camara.click(), elegir: () => galeria.click() }
}
