'use client'

/**
 * Representación cartográfica del plan (1.4): una vista general con todos los
 * sitios y un cuadro por sitio, con el satelital de fondo, numeración, leyenda,
 * escala y norte.
 *
 * Es un SVG estático (teselas de Esri como <image>), no un Leaflet: así se
 * imprime y se guarda en PDF igual que se ve, y no hay que esperar a que nadie
 * mueva el mapa. Los colores van en hexadecimal a propósito: como los demás
 * mapas, tienen que leerse sobre el satelital, no sobre el papel.
 */

import type { SitioPlan } from '@/lib/plan-restauracion'

const TESELA = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile'
const ZOOM_MAX = 18 // Esri no siempre tiene más detalle en el campo del Caquetá

const AMARILLO = '#ffd84d'
const BOSQUE = '#2f3f32'

type Punto = [number, number]

/** lon/lat → píxel del mundo en el zoom z (Web Mercator, teselas de 256). */
function proyectar([lon, lat]: Punto, z: number): Punto {
  const n = 256 * 2 ** z
  const s = Math.sin((lat * Math.PI) / 180)
  return [((lon + 180) / 360) * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n]
}

/** El punto donde va el número: centroide del anillo más grande (fórmula del área). */
export function puntoEtiqueta(s: SitioPlan): Punto | null {
  let mejor: { a: number; c: Punto } | null = null
  for (const r of s.anillos) {
    let a = 0, cx = 0, cy = 0
    for (let i = 0; i < r.length - 1; i++) {
      const [x0, y0] = r[i], [x1, y1] = r[i + 1]
      const f = x0 * y1 - x1 * y0
      a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f
    }
    if (a === 0) continue
    const c: Punto = [cx / (3 * a), cy / (3 * a)]
    if (!mejor || Math.abs(a) > mejor.a) mejor = { a: Math.abs(a), c }
  }
  return mejor?.c ?? (s.lon !== null && s.lat !== null ? [s.lon, s.lat] : null)
}

/** Escala gráfica: una longitud redonda (1, 2 o 5 × 10ⁿ m) cercana a un cuarto del ancho. */
function escala(latitud: number, z: number, W: number) {
  const mPorPx = (156543.03392 * Math.cos((latitud * Math.PI) / 180)) / 2 ** z
  const objetivo = mPorPx * W * 0.25
  const p = 10 ** Math.floor(Math.log10(objetivo))
  const m = [1, 2, 5, 10].map((k) => k * p).reverse().find((v) => v <= objetivo) ?? p
  return { m, px: m / mPorPx, texto: m >= 1000 ? `${m / 1000} km` : `${m} m` }
}

/**
 * Un cuadro del mosaico. La vista general se dibuja en 600 × 450 y los cuadros
 * de cada sitio en 300 × 225: misma proporción, y así números, norte y escala
 * se ven del mismo tamaño en los dos aunque el cuadro sea más pequeño.
 */
function Cuadro({ sitios, foco, titulo, grande }: { sitios: SitioPlan[]; foco: SitioPlan[]; titulo: string; grande?: boolean }) {
  const W = grande ? 600 : 300, H = grande ? 450 : 225
  const pts = foco.flatMap((s) => s.anillos.flat())
  const [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))]
  const [y0, y1] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))]

  // Escala exacta para que el foco llene el cuadro con margen; las teselas se
  // piden en el zoom entero de arriba y se encogen (`k`), así no se pierde nitidez
  // ni queda el foco chiquito por redondear el zoom hacia abajo.
  const margen = grande ? 40 : 22
  const [a, b] = [proyectar([x0, y1], 0), proyectar([x1, y0], 0)]
  const dx = Math.max(b[0] - a[0], 1e-9), dy = Math.max(b[1] - a[1], 1e-9)
  const exacta = Math.min((W - 2 * margen) / dx, (H - 2 * margen) / dy)
  const z = Math.max(1, Math.min(ZOOM_MAX, Math.ceil(Math.log2(exacta))))
  const k = Math.min(exacta / 2 ** z, 3) // por encima del zoom máximo, a lo sumo se agranda 3 veces
  const T = 256 * k

  const [cx, cy] = proyectar([(x0 + x1) / 2, (y0 + y1) / 2], z)
  const ox = cx * k - W / 2, oy = cy * k - H / 2
  const px = (p: Punto) => { const [x, y] = proyectar(p, z); return [x * k - ox, y * k - oy] as Punto }

  const teselas: { x: number; y: number; tx: number; ty: number }[] = []
  for (let tx = Math.floor(ox / T); tx <= Math.floor((ox + W) / T); tx++) {
    for (let ty = Math.floor(oy / T); ty <= Math.floor((oy + H) / T); ty++) {
      teselas.push({ tx, ty, x: tx * T - ox, y: ty * T - oy })
    }
  }
  const esc = escala((y0 + y1) / 2, z + Math.log2(k), W)
  const enFoco = new Set(foco.map((s) => s.id))
  const general = foco.length > 1

  // Números de los sitios. Cuando dos quedan encima (sitios vecinos en la vista
  // general), el segundo se corre hasta que no se toquen.
  const etiquetas: { s: SitioPlan; x: number; y: number; ax: number; ay: number }[] = []
  for (const s of sitios) {
    const e = puntoEtiqueta(s)
    if (!e) continue
    const [ax, ay] = px(e)
    if (ax < -10 || ay < -10 || ax > W + 10 || ay > H + 10) continue
    let x = ax, y = ay
    for (let intento = 0; intento < 8 && etiquetas.some((o) => Math.hypot(o.x - x, o.y - y) < 21); intento++) {
      const ang = (intento * Math.PI) / 4 - Math.PI / 2
      x = ax + Math.cos(ang) * 24; y = ay + Math.sin(ang) * 24
    }
    etiquetas.push({ s, x, y, ax, ay })
  }

  return (
    <figure className="m-0 break-inside-avoid">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full rounded-lg border border-linea bg-[#1d2a1f]">
        {teselas.map((t) => (
          <image key={`${t.tx}-${t.ty}`} href={`${TESELA}/${z}/${t.ty}/${t.tx}`} x={t.x} y={t.y} width={T + 1.5} height={T + 1.5} preserveAspectRatio="none" />
        ))}
        {/* Los demás sitios, tenues, para ubicar el cuadro en el predio. */}
        {sitios.filter((s) => !enFoco.has(s.id)).flatMap((s) => s.anillos.map((r, i) => (
          <polygon key={`${s.id}-${i}`} points={r.map((p) => px(p).join(',')).join(' ')}
            fill="none" stroke="#ffffff" strokeOpacity={0.75} strokeWidth={1.2} strokeDasharray="4 3" />
        )))}
        {foco.flatMap((s) => s.anillos.map((r, i) => (
          <polygon key={`${s.id}-${i}`} points={r.map((p) => px(p).join(',')).join(' ')}
            fill={AMARILLO} fillOpacity={0.22} stroke={AMARILLO} strokeWidth={general ? 1.8 : 2.4} strokeLinejoin="round" />
        )))}
        {etiquetas.map(({ s, x, y, ax, ay }) => {
          const activo = enFoco.has(s.id)
          return (
            <g key={s.id} opacity={activo ? 1 : 0.8}>
              {/* Si el número se corrió para no tapar otro, una línea lo une a su sitio. */}
              {(x !== ax || y !== ay) && <line x1={ax} y1={ay} x2={x} y2={y} stroke="#ffffff" strokeWidth={1.2} />}
              <circle cx={x} cy={y} r={activo ? 10 : 8} fill={activo ? BOSQUE : '#ffffff'} stroke={activo ? AMARILLO : BOSQUE} strokeWidth={1.5} />
              <text x={x} y={y + 0.5} textAnchor="middle" dominantBaseline="middle" fontSize={activo ? 11 : 9} fontWeight={700}
                fill={activo ? '#ffffff' : BOSQUE} fontFamily="Poppins, sans-serif">{s.numero}</text>
            </g>
          )
        })}
        {/* Norte */}
        <g transform={`translate(${W - 22}, 22)`}>
          <circle r={13} fill="#ffffff" fillOpacity={0.9} />
          <path d="M0 -9 L5 4 L0 1 L-5 4 Z" fill={BOSQUE} />
          <text y={11} textAnchor="middle" fontSize={7} fontWeight={700} fill={BOSQUE} fontFamily="Poppins, sans-serif">N</text>
        </g>
        {/* Escala */}
        <g transform={`translate(12, ${H - 14})`}>
          <rect x={-5} y={-15} width={esc.px + 10 + 34} height={22} rx={4} fill="#ffffff" fillOpacity={0.88} />
          <rect x={0} y={-3} width={esc.px / 2} height={4} fill={BOSQUE} />
          <rect x={esc.px / 2} y={-3} width={esc.px / 2} height={4} fill="#ffffff" stroke={BOSQUE} strokeWidth={0.8} />
          <text x={esc.px + 5} y={1.5} fontSize={9} fill={BOSQUE} fontFamily="Poppins, sans-serif">{esc.texto}</text>
          <text x={0} y={-6} fontSize={7} fill={BOSQUE} fontFamily="Poppins, sans-serif">0</text>
        </g>
      </svg>
      <figcaption className="mt-1 text-[11.5px] text-suave">{titulo}</figcaption>
    </figure>
  )
}

/**
 * La vista general ocupa dos columnas y dos filas; los cuadros de cada sitio
 * van al lado y, los que no caben, abajo.
 */
export function MapaPlan({ sitios, predio }: { sitios: SitioPlan[]; predio: string }) {
  const conForma = sitios.filter((s) => s.anillos.some((r) => r.length > 2))
  if (conForma.length === 0) return null
  const ha = (n: number) => n.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return (
    <div>
      <div className="grid grid-cols-3 gap-2.5">
        <div className="col-span-3 sm:col-span-2 sm:row-span-2">
          <Cuadro grande sitios={conForma} foco={conForma}
            titulo={`Vista general · ${predio} · ${conForma.length} sitio${conForma.length === 1 ? '' : 's'}, ${ha(conForma.reduce((s, x) => s + x.area_ha, 0))} ha`} />
        </div>
        {conForma.length > 1 && conForma.map((s) => (
          <Cuadro key={s.id} sitios={conForma} foco={[s]} titulo={`Sitio ${s.numero} · ${ha(s.area_ha)} ha`} />
        ))}
      </div>
      {/* Leyenda */}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-lg border border-linea px-3 py-2 text-[11.5px] text-suave">
        <span className="inline-flex items-center gap-1.5">
          <svg width="22" height="12"><rect x="1" y="1" width="20" height="10" fill={AMARILLO} fillOpacity={0.3} stroke={AMARILLO} strokeWidth="2" /></svg>
          Sitio de siembra (validado en campo o definitivo)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="22" height="12"><rect x="1" y="1" width="20" height="10" fill="#3a4a3c" stroke="#ffffff" strokeWidth="1.2" strokeDasharray="4 3" /></svg>
          Otros sitios del predio (en los cuadros)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="16" height="16"><circle cx="8" cy="8" r="7" fill={BOSQUE} stroke={AMARILLO} strokeWidth="1.5" /><text x="8" y="8.5" textAnchor="middle" dominantBaseline="middle" fontSize="8" fontWeight="700" fill="#fff">1</text></svg>
          Número del sitio (tabla 1.2)
        </span>
        <span className="ml-auto">Imágenes: Esri World Imagery · WGS84 / Web Mercator</span>
      </div>
    </div>
  )
}
