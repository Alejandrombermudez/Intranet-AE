/**
 * PANEL DIRECTIVO — tipos y reglas compartidas entre la pantalla y la API.
 *
 * El contenido de los proyectos NO va en el código: este repositorio es
 * público. Vive en `ejecutivo.*` y los archivos en el bucket privado «directivo».
 */

export const BUCKET_DIRECTIVO = 'directivo'
/** El mismo tope que `file_size_limit` del bucket en la migración. */
export const TAMANO_MAXIMO = 50 * 1024 * 1024

export type SeccionPuntos = 'consiste' | 'requiere' | 'estado' | 'corregir' | 'falta' | 'orden'
export type Seccion = SeccionPuntos | 'documentos'

/** Los botones del proyecto, en el orden en que se leen. */
export const SECCIONES: { id: Seccion; nombre: string; que: string }[] = [
  { id: 'consiste',   nombre: 'En qué consiste',       que: 'De qué se trata y por qué es importante.' },
  { id: 'requiere',   nombre: 'Qué requiere',          que: 'Lo que pide la norma y la autoridad ambiental.' },
  { id: 'estado',     nombre: 'En qué estamos',        que: 'Lo que ya existe y hasta dónde llega.' },
  { id: 'corregir',   nombre: 'Qué hay que corregir',  que: 'Datos y documentos que hoy no cuadran.' },
  { id: 'documentos', nombre: 'Documentos y anexos',   que: 'Todo lo que sustenta el proyecto, para verlo aquí mismo.' },
  { id: 'falta',      nombre: 'Qué falta',             que: 'Lo que todavía no existe o no se ha conseguido.' },
  { id: 'orden',      nombre: 'Orden a seguir',        que: 'Los pasos, uno detrás de otro, y quién responde por cada uno.' },
]
export const SECCIONES_PUNTOS = SECCIONES.map((s) => s.id).filter((s) => s !== 'documentos') as SeccionPuntos[]

export const ESTADOS = {
  pendiente:     { nombre: 'Pendiente',     color: 'var(--color-tenue)' },
  en_curso:      { nombre: 'En curso',      color: 'var(--color-ambar)' },
  por_confirmar: { nombre: 'Por confirmar', color: 'var(--color-red-600)' },
  listo:         { nombre: 'Listo',         color: 'var(--color-bosque)' },
} as const
export type EstadoPunto = keyof typeof ESTADOS
export const IDS_ESTADO = Object.keys(ESTADOS) as EstadoPunto[]

export const TIPOS_DOCUMENTO = {
  norma:       'Normas',
  tecnico:     'Documentos técnicos',
  cartografia: 'Cartografía',
  anexo:       'Anexos',
} as const
export type TipoDocumento = keyof typeof TIPOS_DOCUMENTO
export const IDS_TIPO = Object.keys(TIPOS_DOCUMENTO) as TipoDocumento[]

export interface Observacion {
  id: string
  texto: string
  autor: string | null
  fecha: string | null
  fuente: string | null
}

export interface Punto {
  id: string
  seccion: SeccionPuntos
  orden: number
  titulo: string
  detalle: string | null
  estado: EstadoPunto | null
  responsable: string | null
  observaciones: Observacion[]
  documentos: { id: string; parte: string | null }[]
}

export interface Version {
  id: string
  nombre: string
  tamano: number | null
  created_at: string
}

export interface Documento {
  id: string
  tipo: TipoDocumento
  nombre: string
  descripcion: string | null
  fecha_documento: string | null
  fuente_url: string | null
  /** De la más reciente a la más antigua. Vacío: falta subir el archivo. */
  versiones: Version[]
}

export interface ProyectoResumen {
  slug: string
  nombre: string
  resumen: string | null
  puntos: number
  listos: number
  documentos: number
  sin_archivo: number
}

export interface ProyectoCompleto {
  id: string
  slug: string
  nombre: string
  resumen: string | null
  puntos: Punto[]
  documentos: Documento[]
}

// ─── Archivos que se pueden ver en el navegador ───────────────────────────────

export type ClaseArchivo = 'pdf' | 'imagen' | 'word' | 'excel' | 'texto' | 'mapa'

/**
 * Solo lo que el visor sabe mostrar. Fuera a propósito: HTML y SVG (pueden
 * traer código) y los .doc y .ppt viejos (ningún navegador los abre).
 */
const EXTENSIONES: Record<string, { clase: ClaseArchivo; mime: string }> = {
  pdf:  { clase: 'pdf',    mime: 'application/pdf' },
  png:  { clase: 'imagen', mime: 'image/png' },
  jpg:  { clase: 'imagen', mime: 'image/jpeg' },
  jpeg: { clase: 'imagen', mime: 'image/jpeg' },
  webp: { clase: 'imagen', mime: 'image/webp' },
  docx: { clase: 'word',   mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  xlsx: { clase: 'excel',  mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  xls:  { clase: 'excel',  mime: 'application/vnd.ms-excel' },
  csv:  { clase: 'excel',  mime: 'text/csv' },
  txt:  { clase: 'texto',  mime: 'text/plain' },
  zip:  { clase: 'mapa',   mime: 'application/zip' },
}
export const ACEPTA = Object.keys(EXTENSIONES).map((e) => `.${e}`).join(',')

export function tipoDeArchivo(nombre: string): { clase: ClaseArchivo; mime: string } | null {
  const punto = nombre.lastIndexOf('.')
  if (punto < 1) return null
  const ext = nombre.slice(punto + 1).toLowerCase()
  return Object.hasOwn(EXTENSIONES, ext) ? EXTENSIONES[ext] : null
}

export function fechaCorta(fecha: string): string {
  // Una fecha sin hora se lee a mediodía: a medianoche UTC en Colombia sería el día anterior.
  const d = new Date(fecha.length === 10 ? `${fecha}T12:00:00` : fecha)
  return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' })
}
