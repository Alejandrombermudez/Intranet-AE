'use client'

/**
 * El documento del plan de restauración: las secciones de la plantilla de
 * Corpoamazonia llenas con lo que trae la API. Aparte de la página para poder
 * dibujarlo en una prueba sin sesión.
 */

import type { ReactNode } from 'react'
import {
  DECRETOS_AREAS_VIDA, DENSIDAD_HA, DISTANCIAMIENTO, deSitios, enfoque, nombreMes, parcelas, sinTildes, texto, unicas,
  type PlanPredio, type SitioPlan,
} from '@/lib/plan-restauracion'

const ha2 = (n: number) => n.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Lo que falta: en amarillo, como los campos manuales de la plantilla. */
function Falta({ children }: { children: ReactNode }) {
  return <span className="rounded bg-ambar/30 px-1.5 py-0.5 text-[12px] font-medium text-tinta print:bg-yellow-200">Falta: {children}</span>
}

/** Un valor de la base, o el aviso de lo que falta. */
function V({ v, falta }: { v: ReactNode | null | undefined; falta: string }) {
  return v === null || v === undefined || v === '' ? <Falta>{falta}</Falta> : <>{v}</>
}

function Titulo({ n, children }: { n: string; children: ReactNode }) {
  return <h2 className="mt-9 mb-3 border-b border-linea pb-1.5 text-[19px] text-bosque">{n}. {children}</h2>
}
function Sub({ n, children }: { n: string; children: ReactNode }) {
  return <h3 className="mt-5 mb-2 font-display text-[14px] font-semibold text-tinta">{n} {children}</h3>
}

const celda = 'border border-linea px-2.5 py-1.5 align-top text-[12.5px]'
const cab = `${celda} bg-papel font-semibold text-suave`

/** Tabla de dos columnas: rótulo y valor. */
function Ficha({ filas }: { filas: [string, ReactNode][] }) {
  return (
    <table className="w-full border-collapse">
      <tbody>
        {filas.map(([k, v]) => (
          <tr key={k}><th className={`${cab} w-[34%] text-left`}>{k}</th><td className={celda}>{v}</td></tr>
        ))}
      </tbody>
    </table>
  )
}

/** Los polígonos del predio en un SVG sencillo (sin mapa base: el satelital va en el Anexo 1). */
function Mapa({ sitios }: { sitios: SitioPlan[] }) {
  const pts = sitios.flatMap((s) => s.anillos.flat())
  if (pts.length === 0) return <Falta>polígonos de los sitios de siembra</Falta>
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const k = Math.cos(((y0 + y1) / 2) * Math.PI / 180) // grados de longitud más cortos que los de latitud
  const ancho = Math.max((x1 - x0) * k, (y1 - y0), 1e-6)
  const W = 520, H = 340, m = 24
  const esc = Math.min((W - 2 * m) / ((x1 - x0) * k || ancho), (H - 2 * m) / ((y1 - y0) || ancho))
  const px = (p: [number, number]) => [m + (p[0] - x0) * k * esc, H - m - (p[1] - y0) * esc] as const
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[560px] rounded-xl border border-linea bg-white">
      {sitios.map((s) => (
        <g key={s.id}>
          {s.anillos.map((a, i) => (
            <polygon key={i} points={a.map((p) => px(p).join(',')).join(' ')}
              className="fill-bosque/25 stroke-bosque" strokeWidth={1.5} />
          ))}
          {s.lat !== null && s.lon !== null && (() => {
            const [x, y] = px([s.lon, s.lat])
            return <text x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="fill-bosque font-display text-[13px] font-semibold">{s.numero}</text>
          })()}
        </g>
      ))}
      <text x={W - m} y={m} textAnchor="end" className="fill-suave text-[11px]">N ↑</text>
    </svg>
  )
}

export function DocumentoPlan({ plan }: { plan: PlanPredio }) {
  const { predio, sitios, bio, socio, clima } = plan
  const lugar = [predio.vereda && `vereda ${predio.vereda}`, predio.municipio && `municipio de ${predio.municipio}`]
    .filter(Boolean).join(', ') + (predio.departamento ? ` (${predio.departamento})` : '')
  const fecha = new Date(plan.generado).toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'America/Bogota' })
  const enf = enfoque(sitios)
  const par = parcelas(sitios)
  const decreto = predio.municipio ? DECRETOS_AREAS_VIDA[sinTildes(predio.municipio)] : undefined
  const haVereda = decreto && predio.vereda ? decreto.ha_vereda?.[sinTildes(predio.vereda)] : undefined
  const general = (socio?.sec_general ?? {}) as Record<string, unknown>
  const economia = (socio?.sec_economia ?? {}) as Record<string, unknown>
  const ganaderia = (socio?.sec_ganaderia ?? {}) as Record<string, unknown>
  const s1 = bio?.s1 ?? {}, s2 = bio?.s2 ?? {}, s6 = bio?.s6 ?? {}
  const aislamiento = deSitios(sitios, 'cobertura', 'requiere_aislamiento').map(texto)
  const requiereCerca = aislamiento.some((a) => !/^no/i.test(a))
  const conserva = s2.conservar_despues_2_anios

  const sitioCampo = (campo: string, bloque: 'cobertura' | 'suelo' | 'logistica' = 'cobertura') =>
    unicas(deSitios(sitios, bloque, campo))

  return (
    <article className="sin-vidrio mx-auto my-6 max-w-[860px] rounded-2xl bg-white px-10 py-10 text-[13px] leading-relaxed text-tinta shadow-sm print:my-0 print:max-w-none print:rounded-none print:px-0 print:shadow-none">
      {/* Portada */}
      <header className="text-center">
        <p className="font-display text-[12px] font-semibold uppercase tracking-[0.18em] text-suave">Programa de siembra o plantación</p>
        <h1 className="mt-1 text-[24px] text-bosque">Áreas de Vida – Jurisdicción de Corpoamazonia</h1>
        <p className="mt-1 text-[14px] text-suave">{predio.nombre}{predio.propietario && ` · ${predio.propietario}`}</p>
      </header>
      <div className="mt-6">
        <Ficha filas={[
          ['Empresa (razón social)', <Falta key="e">empresa contratante (manual)</Falta>],
          ['NIT', <Falta key="n">NIT de la empresa</Falta>],
          ['Representante legal', <Falta key="r">representante legal de la empresa</Falta>],
          ['Cédula representante legal', <Falta key="c">cédula del representante</Falta>],
          ['Municipio', <V key="m" v={predio.municipio} falta="municipio del predio" />],
          ['Departamento', <V key="d" v={predio.departamento} falta="departamento" />],
          ['Responsable técnico', <Falta key="t">responsable técnico, profesión y tarjeta (configurar)</Falta>],
          ['Fecha de presentación', fecha],
        ]} />
      </div>

      <Titulo n="1">Identificación del Área de Vida</Titulo>
      <Sub n="1.1">Localización y extensión</Sub>
      <table className="w-full border-collapse">
        <thead><tr>{['Área de Vida', 'Vereda', 'Predio', 'Extensión (ha)', 'Lindero norte', 'Lindero sur', 'Lindero oriente', 'Lindero occidente'].map((t) => <th key={t} className={cab}>{t}</th>)}</tr></thead>
        <tbody>
          <tr>
            <td className={celda}>{decreto ? `Área de Vida de ${predio.municipio}` : <Falta>Área de Vida</Falta>}</td>
            <td className={celda}><V v={predio.vereda} falta="vereda" /></td>
            <td className={celda}>{predio.nombre}</td>
            <td className={`${celda} tabular-nums`}>{sitios.length ? ha2(plan.ha) : <Falta>sitios</Falta>}</td>
            {[0, 1, 2, 3].map((i) => <td key={i} className={celda}><Falta>lindero</Falta></td>)}
          </tr>
        </tbody>
      </table>

      <Sub n="1.2">Georreferenciación de los polígonos</Sub>
      <p className="mb-2 text-[12.5px] text-suave">Sistema de referencia: MAGNA-SIRGAS / Origen Nacional CTM12. Coordenadas en grados (WGS84), centro aproximado de cada polígono.</p>
      <table className="w-full border-collapse">
        <thead><tr>{['Nombre archivo', 'Polígono', 'Área (ha)', 'Latitud', 'Longitud'].map((t) => <th key={t} className={cab}>{t}</th>)}</tr></thead>
        <tbody>
          {sitios.length === 0 && <tr><td className={celda} colSpan={5}><Falta>sitios de siembra validados en campo o definitivos</Falta></td></tr>}
          {sitios.map((s) => (
            <tr key={s.id}>
              <td className={celda}>{`LA_${predio.nombre.replace(/\s+/g, '_')}.shp`}</td>
              <td className={celda}>Sitio {s.numero}</td>
              <td className={`${celda} tabular-nums`}>{ha2(s.area_ha)}</td>
              <td className={`${celda} tabular-nums`}>{s.lat?.toFixed(6) ?? '—'}</td>
              <td className={`${celda} tabular-nums`}>{s.lon?.toFixed(6) ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <Sub n="1.3">Correspondencia con las Áreas de Vida registradas</Sub>
      {decreto ? (
        <p>
          Los polígonos seleccionados para el programa de siembra en la {lugar} quedan dentro de las Áreas de Vida que
          adoptó y delimitó {decreto.alcaldia} mediante el {decreto.decreto}. Esta vereda cuenta con{' '}
          {haVereda !== undefined ? `${ha2(haVereda)} ha` : <Falta>hectáreas de Área de Vida de la vereda (anexo del decreto)</Falta>}{' '}
          de Área de Vida, definidas con criterios ambientales: protección de fuentes hídricas, conservación de
          ecosistemas estratégicos, restauración de áreas degradadas y conectividad ecológica. Por tanto, el área de
          intervención corresponde a un Área de Vida registrada y concertada ante la autoridad ambiental.
        </p>
      ) : <p><Falta>decreto de Áreas de Vida del municipio {predio.municipio ?? ''}</Falta></p>}

      <Sub n="1.4">Representación cartográfica</Sub>
      <Mapa sitios={sitios} />

      <Titulo n="2">Objetivos y alcance del programa</Titulo>
      <Sub n="2.1">Objetivo general</Sub>
      <p>
        Restaurar la estructura, composición y funcionalidad ecológica de un área de{' '}
        <V v={sitioCampo('cobertura_dominante')?.toLowerCase()} falta="cobertura dominante" /> en el municipio de{' '}
        <V v={predio.municipio} falta="municipio" />, mediante el establecimiento de {plan.individuos.toLocaleString('es-CO')} árboles
        de especies nativas pioneras e intermedias, en cumplimiento de la Ley 2173 de 2021 y la Resolución 1491 de 2025.
      </p>
      <Sub n="2.2">Objetivos específicos</Sub>
      <ul className="list-disc space-y-1 pl-5">
        <li>Establecer {plan.individuos.toLocaleString('es-CO')} individuos de especies nativas pioneras e intermedias en {ha2(plan.ha)} ha del Área de Vida, con un diseño florístico adaptado a las condiciones del sitio, y alcanzar una supervivencia mínima del 80 % al final del periodo de mantenimiento de dos años.</li>
        <li>Promover la recuperación del suelo y la sucesión natural del área, para facilitar la regeneración natural y la llegada de fauna dispersora.</li>
        <li>
          {sitioCampo('colinda_bosque_ronda') === 'Sí'
            ? 'Consolidar una franja de vegetación nativa que proteja la ronda hídrica, disminuya la erosión y la sedimentación y aumente la conectividad con los parches de bosque cercanos.'
            : 'Aumentar la conectividad con los parches de bosque cercanos y disminuir la erosión.'}
        </li>
      </ul>
      <Sub n="2.3">Alcance</Sub>
      <Ficha filas={[
        ['Área a intervenir (ha)', sitios.length ? ha2(plan.ha) : <Falta key="a">sitios</Falta>],
        ['Número de individuos a establecer', `${plan.individuos.toLocaleString('es-CO')} (${DENSIDAD_HA} individuos/ha)`],
      ]} />

      <Titulo n="3">Alternativas de cumplimiento posterior al segundo año</Titulo>
      <Sub n="3.1">Alternativas seleccionadas</Sub>
      <Ficha filas={[
        ['¿Conserva después de 2 años?', <V key="c" v={conserva !== undefined ? texto(conserva) : null} falta="respuesta de la evaluación biofísica (sección 2)" />],
        ['Tipo de acuerdo', <V key="t" v={s2.tipo_acuerdo ? texto(s2.tipo_acuerdo) : null} falta="tipo de acuerdo" />],
        ['Alternativa 1', 'Mantenimiento adicional (meses 24–36): controles mecanizados y manuales de arvenses y control sanitario. Responsable: Amazonía Emprende.'],
      ]} />

      <Titulo n="4">Manera de implementación</Titulo>
      <Sub n="4.1">Actores y responsabilidades</Sub>
      <table className="w-full border-collapse">
        <thead><tr>{['Actor', 'Responsabilidades', 'Participación'].map((t) => <th key={t} className={cab}>{t}</th>)}</tr></thead>
        <tbody>
          <tr><td className={celda}>Amazonía Emprende</td><td className={celda}>Seleccionar terrenos aptos, hacer los acuerdos de conservación, sembrar, mantener, monitorear y reportar al contratante.</td><td className={celda}>Contratista</td></tr>
          <tr><td className={celda}><V v={predio.propietario} falta="propietario" /></td><td className={celda}>Cumplir los acuerdos de conservación durante el tiempo estipulado.</td><td className={celda}>Indirecto – propietario del terreno</td></tr>
          <tr><td className={celda}><Falta>empresa contratante</Falta></td><td className={celda}>Pagar oportunamente los servicios contratados y hacer seguimiento a las actividades.</td><td className={celda}>Contratante</td></tr>
        </tbody>
      </table>
      <Sub n="4.2">Mecanismos de articulación</Sub>
      <p>
        El contratante firma contrato con Amazonía Emprende para cumplir sus obligaciones de la Ley 2173 de 2021 y la
        Resolución 1491 de 2025. Amazonía Emprende firma una manifestación de interés con el propietario, hace la
        revisión documental, jurídica y técnica y, superados esos filtros, firma el contrato con él (Anexo 3:{' '}
        {plan.contrato ? `cargado el ${new Date(plan.contrato.fecha).toLocaleDateString('es-CO', { timeZone: 'America/Bogota' })}` : <Falta>contrato con el propietario, lo carga Jurídica</Falta>}).
      </p>

      <Titulo n="5">Descripción del área de intervención</Titulo>
      <Sub n="5.1">Aspectos geográficos</Sub>
      <Ficha filas={[
        ['Ubicación', `${predio.nombre}, ${lugar}.`],
        ['Accesibilidad', <V key="a" v={[
          s1.centro_urbano && `Centro urbano más cercano: ${texto(s1.centro_urbano)}`,
          s1.tiempo_desde_centro_urbano && `a ${texto(s1.tiempo_desde_centro_urbano)}`,
          sitioCampo('tipo_via', 'logistica') && `vía ${sitioCampo('tipo_via', 'logistica')?.toLowerCase()}`,
          sitioCampo('condicion_camino', 'logistica') && `camino ${sitioCampo('condicion_camino', 'logistica')?.toLowerCase()}`,
        ].filter(Boolean).join(', ') || null} falta="acceso (evaluación biofísica, secciones 1 y logística)" />],
        ['Topografía', <V key="t" v={sitioCampo('pendiente', 'suelo')} falta="pendiente de los sitios" />],
      ]} />
      <Sub n="5.2">Aspectos biofísicos</Sub>
      <Ficha filas={[
        ['Tipo de suelo', <V key="s" v={[sitioCampo('textura_suelo', 'suelo'), sitioCampo('drenaje_superficial', 'suelo') && `drenaje ${sitioCampo('drenaje_superficial', 'suelo')?.toLowerCase()}`].filter(Boolean).join('; ') || null} falta="textura y drenaje del suelo" />],
        ['Clima', clima && clima.precip_anual_mm !== null
          ? `Precipitación media anual de ${clima.precip_anual_mm.toLocaleString('es-CO')} mm y temperatura media de ${clima.temp_media_c?.toLocaleString('es-CO')} °C${clima.elevacion_m !== null ? `, a ${clima.elevacion_m} m s. n. m.` : ''}${clima.meses_secos.length ? `. Meses más secos (< 100 mm): ${clima.meses_secos.map(nombreMes).join(', ')}` : '. Sin meses secos marcados'} (Open-Meteo, promedio 2016–2025).`
          : <Falta key="c">clima (sin coordenadas o sin respuesta de Open-Meteo)</Falta>],
        ['Cobertura vegetal', <V key="v" v={sitioCampo('cobertura_dominante')} falta="cobertura dominante" />],
        ['Grado de intervención', <V key="g" v={[
          sitioCampo('pct_cobertura_boscosa') && `cobertura boscosa ${sitioCampo('pct_cobertura_boscosa')}`,
          sitioCampo('densidad_rastrojo') && `rastrojo ${sitioCampo('densidad_rastrojo')?.toLowerCase()}`,
          s6.ganado_activo_poligono !== undefined && `ganado en el polígono: ${texto(s6.ganado_activo_poligono).toLowerCase()}`,
          s6.quemas_recientes !== undefined && `quemas recientes: ${texto(s6.quemas_recientes).toLowerCase()}`,
        ].filter(Boolean).join('; ') || null} falta="cobertura boscosa, rastrojo, ganado y quemas" />],
      ]} />
      <Sub n="5.3">Aspectos ecológicos</Sub>
      <Ficha filas={[
        ['Estado del ecosistema', <V key="e" v={[
          sitioCampo('regeneracion_natural') && `regeneración natural ${sitioCampo('regeneracion_natural')?.toLowerCase()}`,
          sitioCampo('defaunacion') && `defaunación: ${sitioCampo('defaunacion')?.toLowerCase()}`,
        ].filter(Boolean).join('; ') || null} falta="regeneración natural y defaunación" />],
        ['Presencia de especies nativas', <V key="p" v={[sitioCampo('especies_arboreas_alturas'), sitioCampo('especies_regeneracion')].filter(Boolean).join('; ') || null} falta="especies arbóreas presentes" />],
        ['Conectividad', <V key="c" v={[
          sitioCampo('distancia_bosque_m') && `a ${sitioCampo('distancia_bosque_m')} m del bosque`,
          sitioCampo('colinda_bosque_ronda') && `colinda con bosque o ronda: ${sitioCampo('colinda_bosque_ronda')?.toLowerCase()}`,
          sitioCampo('conecta_fragmentos') && `conecta fragmentos: ${sitioCampo('conecta_fragmentos')?.toLowerCase()}`,
        ].filter(Boolean).join('; ') || null} falta="distancia al bosque y conectividad" />],
      ]} />
      <Sub n="5.4">Aspectos socioeconómicos</Sub>
      <Ficha filas={[
        ['Uso del suelo', <V key="u" v={[
          economia.fuente_ingreso_principal && `ingreso principal: ${texto(economia.fuente_ingreso_principal).toLowerCase()}`,
          ganaderia.tiene_ganaderia === true && `ganadería${ganaderia.ha_ganaderia ? ` en ${texto(ganaderia.ha_ganaderia)} ha` : ''}`,
        ].filter(Boolean).join('; ') || null} falta="encuesta socioeconómica" />],
        ['Actores presentes', <V key="a" v={[predio.propietario && `${predio.propietario} (propietario)`, general.tipo_encuestado && `encuestado: ${texto(general.tipo_encuestado).toLowerCase()}`].filter(Boolean).join('; ') || null} falta="propietario" />],
        ['Dinámicas productivas', <V key="d" v={[
          ganaderia.orientacion_ganaderia && `ganadería ${texto(ganaderia.orientacion_ganaderia).toLowerCase()}`,
          ganaderia.num_cabezas_ganado && `${texto(ganaderia.num_cabezas_ganado)} cabezas`,
          ganaderia.litros_leche_dia && `${texto(ganaderia.litros_leche_dia)} L de leche al día`,
        ].filter(Boolean).join(', ') || null} falta="ganadería y producción (encuesta socioeconómica)" />],
      ]} />

      <Titulo n="6">Enfoque y estrategia de restauración</Titulo>
      <Sub n="6.1">Enfoque de restauración</Sub>
      {enf
        ? <p>En este predio se realizará {enf.enfoque}. Se eligió por lo observado en campo ({enf.base}). La siembra combinará especies pioneras de rápido crecimiento, para dar sombra y controlar los pastos, con especies intermedias, para dar diversidad y estabilidad.</p>
        : <p><Falta>regeneración natural de los sitios (evaluación biofísica) para decidir el enfoque</Falta></p>}
      <Sub n="6.2">Selección de especies</Sub>
      <p><Falta>listado de especies y cantidad por especie (pendiente de Mónica; total {plan.individuos.toLocaleString('es-CO')})</Falta></p>
      <Sub n="6.4">Diseño florístico</Sub>
      <p>{sitioCampo('colinda_bosque_ronda') === 'Sí'
        ? 'Plantaciones mixtas secuenciales: la línea próxima al cuerpo de agua con especies pioneras, seguida de una línea de especies secundarias, para que las pioneras den la sombra que necesitan las de menor luminosidad.'
        : 'Plantación mixta de pioneras y secundarias intercaladas.'}</p>
      <Sub n="6.5">Densidad y arreglo de siembra</Sub>
      <Ficha filas={[
        ['Arreglo', enf ? enf.arreglo : <Falta key="a">enfoque</Falta>],
        ['Distanciamiento (m × m)', DISTANCIAMIENTO],
        ['Densidad (individuos/ha)', DENSIDAD_HA],
        ['Número total de individuos', plan.individuos.toLocaleString('es-CO')],
      ]} />
      <Sub n="6.6">Procedencia y calidad del material vegetal</Sub>
      <Ficha filas={[
        ['Vivero / fuente', 'Escuela Bosque – Amazonía Emprende (Morelia)'],
        ['Cantidad', plan.individuos.toLocaleString('es-CO')],
        ['Criterios de calidad', 'Plántulas en tubete de 310 cc con direccionamiento de raíz; tamaño mayor a 25 cm.'],
      ]} />
      <Sub n="6.7">Estrategia de establecimiento — año 1</Sub>
      <Ficha filas={[
        ['Aislamiento', requiereCerca
          ? `Cercado nuevo con alambre de púas y postería plástica cada 3–3,5 m. En campo: ${unicas(aislamiento)?.toLowerCase()}${sitioCampo('hay_cerca') ? `; cerca existente: ${sitioCampo('hay_cerca')?.toLowerCase()}` : ''}.`
          : aislamiento.length ? 'Campo indicó que no requiere aislamiento.' : <Falta key="ai">si requiere aislamiento (evaluación biofísica)</Falta>],
        ['Trazado', sitioCampo('pendiente', 'suelo') && /fuerte|alta|escarpad/i.test(sitioCampo('pendiente', 'suelo')!)
          ? 'En tres bolillo, siguiendo las curvas de nivel. Estacas y decámetro.'
          : 'En línea, tipo cuadrícula. Estacas y decámetro.'],
        ['Preparación, plateo, ahoyado, enmiendas, siembra, fertilización, control fitosanitario y resiembra', 'Texto fijo de la plantilla (sin cambios por predio).'],
        ['Hormiga arriera', <V key="h" v={sitioCampo('hormiga_arriera')} falta="presencia de hormiga arriera" />],
      ]} />

      <Titulo n="7">Plan de monitoreo</Titulo>
      <Sub n="7.1">Indicadores</Sub>
      <Ficha filas={[
        ['Supervivencia', '(Individuos vivos / plantados) × 100. Meta: ≥ 80 % al año 2.'],
        ['Crecimiento (altura)', 'Flexómetro o mira. Meta: 80 % de árboles con altura ≥ 1 m al año 2.'],
        ['Estado fitosanitario', 'Calificación visual (bueno, regular, malo). Meta: 80 % de supervivientes en «bueno».'],
        ['Cumplimiento de actividades', 'Intervenciones realizadas × 100 / programadas (app de actividades). Meta: ≥ 90 % al año 1, ≥ 80 % al año 2.'],
      ]} />
      <Sub n="7.2">Metodología de muestreo</Sub>
      <p>
        Parcelas temporales, circulares de radio variable; en polígonos de hasta 3 ha, mínimo 3 por polígono, al azar.
        Para este predio: <strong>{par.n} parcelas</strong>
        {par.grandes > 0 && <> y <Falta>{par.grandes} sitio(s) de más de 3 ha sin regla definida</Falta></>}.
      </p>
      <Sub n="7.3">Registro, análisis y reporte</Sub>
      <p>Los datos de establecimiento, mantenimiento y monitoreo se registran en la aplicación de campo de Amazonía Emprende, sin formularios de papel.</p>

      <Titulo n="8">Seguimiento al cumplimiento</Titulo>
      <p>Monitoreo de los indicadores de la sección 7, recorridos de campo con el mantenimiento, registro digital con fotos desde puntos fijos, evaluación frente a las metas, verificación del acuerdo de conservación e informes al contratante y a la autoridad ambiental al terminar los años 2 y 3.</p>

      <h2 className="mt-9 mb-3 border-b border-linea pb-1.5 text-[19px] text-bosque">Anexos</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Anexo 1. Shapefile de los polígonos: {sitios.length ? `${sitios.length} sitio(s), se descarga desde el SIG del predio.` : <Falta>sitios</Falta>}</li>
        <li>Anexo 2. Contrato entre la empresa y Amazonía Emprende: <Falta>contrato con la empresa</Falta></li>
        <li>Anexo 3. Contrato entre Amazonía Emprende y el propietario: {plan.contrato ? plan.contrato.nombre : <Falta>lo carga Jurídica en la ficha del predio</Falta>}</li>
      </ul>
    </article>
  )
}
