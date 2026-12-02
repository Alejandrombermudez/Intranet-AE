/**
 * AVANCE DE LEY DEL ÁRBOL POR PREDIO — lo que ve Directivo
 * ─────────────────────────────────────────────────────────
 * Las mismas columnas que el Excel «Ley del Árbol_avances» de SharePoint, pero
 * calculadas de la base cada vez que se abre: así los reportes salen solos y,
 * si algo no cuadra con el Excel, es que falta actualizar la información o
 * subir un archivo, no que alguien se olvidó de copiarlo.
 *
 * Qué predios entran: los que jurídica clasificó como Ley del Árbol
 * (`core.predios.tipo_proyecto`) y los que tienen algún sitio que campo o la
 * carga de elegibilidad marcó como Ley del Árbol.
 */

/**
 * Los predios priorizados por Natalia en el Excel «Ley del Árbol_avances» (29 filas
 * al 2-dic-2026; dos propietarios —Carlos Julio Suárez y Emilia Silva— no tienen
 * predio en la base). Filtro MANUAL y provisional, a pedido del usuario: cuando la
 * priorización viva en la base, esta lista sobra. El orden es el del Excel.
 * Entran aunque la base todavía no los tenga clasificados como Ley del Árbol.
 */
export const PRIORIZADOS_EXCEL: string[] = [
  '83c74d23-b969-497a-a5d5-6cccdf8205cb', 'd63d3607-7f0a-4a96-b727-7b9a7fac63bd', 'a78616f4-58eb-47d0-a662-f138dc238c26',
  '9d522ae0-1e46-44d4-a2bd-67535029e06f', 'b5570e51-8b2e-4f35-9e0a-bc2ddd2e23a5', 'eec3f6a3-4a6d-4052-b067-cb1208280380',
  '0c087a52-81d2-402b-a492-2b53fecc0d45', '3ee9f399-0d21-4c9a-ad10-ecdc425dd328', '49f8e054-4f43-44e0-9c54-44f135d4247b',
  '90a981ff-a79d-498c-ab68-6cd8b2ab83d8', '7447c4b8-c90f-4b1b-8c57-1598ac135582', 'db675391-af5a-402d-88b7-76d77a6ae007',
  '7bb3bcf5-910c-416d-8cc7-817e7d097034', '4517638e-d056-4153-a67a-483ba9fa673b', '8d3fba60-701c-40ac-be5e-4fa5dd177e06',
  '6d7b0d60-f93c-4997-ac1f-8af16efc32b0', '053076b5-749e-4d16-868b-1a4866a3a769', '8de9482e-7973-4a20-84ed-2f47731954d4',
  'b35b71c8-3aed-47c0-8560-78850760135e', '16190627-ec70-4468-922c-b766c2ff5797', 'd52cca8e-7336-4126-b1fa-278118e7c1c3',
  '4a0dbb7a-c661-4f37-bd72-6167c59c26cb', 'dd19d720-346b-4c61-934e-46e2a0df035e', 'f8e6e2ad-8709-4fc3-863b-d810b8758954',
  '162cb9df-db4e-4b9b-ad40-2601ecef6822', '7afa36c9-0f38-4b2e-8caa-a06e63237c9b', '86016236-de66-4a6d-a105-93662c417bbf',
]

export type Semaforo = 'verde' | 'amarillo' | 'naranja' | 'rojo'

/** Lo que significa cada color del análisis jurídico (HOJA 2 de la ficha del predio). */
export const SIGNIFICADO_SEMAFORO: Record<Semaforo, { nombre: string; texto: string }> = {
  verde: { nombre: 'Verde', texto: 'Sin observaciones: el predio puede seguir.' },
  amarillo: { nombre: 'Amarillo', texto: 'Observaciones menores: sigue, con seguimiento de jurídica.' },
  naranja: { nombre: 'Naranja', texto: 'Observaciones importantes: lo tiene que revisar el comité antes de seguir.' },
  rojo: { nombre: 'Rojo', texto: 'No procede: el predio queda rechazado.' },
}

/** El porqué del semáforo, tal como lo dejó jurídica en el análisis. */
export interface DetalleAnalisis {
  /** «Observaciones generales» del análisis: casi siempre ahí está el motivo. */
  observaciones: string | null
  /** Lo que el análisis marcó: procesos judiciales, medidas cautelares, conceptos ANT/URT/PNN… */
  banderas: string[]
  fecha: string | null
}
export type TipoProducto = 'contrato' | 'plan'

export interface Producto { id: string; nombre: string; fecha: string }

export interface FilaLeyArbol {
  predio_id: string
  predio: string
  propietario: string | null
  municipio: string | null
  vereda: string | null
  /** Está en el Excel de priorizados (PRIORIZADOS_EXCEL); null si no. */
  orden_excel: number | null
  /** El expediente quedó rechazado: se muestra al final y atenuado. */
  rechazado: boolean
  socio: { respondidas: number; total: number } | null
  bio: { respondidas: number; total: number } | null
  /** Sitios de siembra vigentes de Ley del Árbol, validados en campo o definitivos. */
  sitios: number
  ha: number
  docs_completos: boolean
  /** Documentos de jurídica que faltan para «Doc. legal completos». */
  docs_faltan: string[]
  /** Semáforo del análisis jurídico; null si no se ha analizado. */
  analisis: Semaforo | null
  analisis_detalle: DetalleAnalisis | null
  comentarios: string[]
  contrato: Producto | null
  plan: Producto | null
}

/**
 * El contrato con el propietario lo carga Jurídica en la ficha del predio. El
 * plan NO se sube: se va a generar de la base con la plantilla de Corpoamazonia
 * (correo de Mónica Sarmiento del 1-dic-2026); `plan` queda reservado para
 * guardar cada versión generada.
 */
export const BUCKET_PRODUCTOS = 'directivo'
export const MAXIMO_PRODUCTO = 50 * 1024 * 1024
/** Lo que se acepta como contrato: el documento firmado. */
export const EXTENSIONES_PRODUCTO: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}
export const ACEPTA_PRODUCTO = Object.keys(EXTENSIONES_PRODUCTO).map((e) => `.${e}`).join(',')

export function mimeProducto(nombre: string): string | null {
  const ext = nombre.slice(nombre.lastIndexOf('.') + 1).toLowerCase()
  return Object.hasOwn(EXTENSIONES_PRODUCTO, ext) ? EXTENSIONES_PRODUCTO[ext] : null
}

export const porcentaje = (c: { respondidas: number; total: number } | null) =>
  c && c.total > 0 ? Math.round((c.respondidas / c.total) * 100) : null
