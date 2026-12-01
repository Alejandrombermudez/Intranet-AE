-- ============================================================
--  DIRECTIVO — panel de proyectos (2026-12-01)
--  Archivo: docs/sql/migration_directivo_proyectos.sql
--
--  CÓMO CORRERLA
--    Supabase → SQL Editor → pegar el archivo completo → Run.
--    Se puede volver a correr sin romper nada. Solo esquema, sin datos.
--
--  QUÉ ES
--    El módulo directivo empieza de cero. Cada proyecto tiene siete secciones
--    (en qué consiste, qué requiere, en qué estamos, qué corregir, documentos,
--    qué falta y orden a seguir), hechas de PUNTOS numerados. Cada punto lleva
--    sus documentos y sus observaciones (quién lo dijo, cuándo y dónde).
--    Pantallas: /intranet/ejecutivo y /intranet/ejecutivo/[slug].
--
--  EL CONTENIDO NO VA EN EL REPO
--    Este repositorio es público. Los textos de cada proyecto se cargan con un
--    SQL aparte, fuera del repo, y los archivos viven en el bucket privado
--    «directivo».
--
--  NADA SE BORRA
--    Puntos, observaciones y documentos se archivan. Subir otra vez un
--    documento crea una versión nueva; las anteriores quedan guardadas.
--
--  LO VIEJO
--    ejecutivo.sesiones e ejecutivo.indicaciones (la prueba de mayo de 2026)
--    NO se tocan: la intranet deja de usarlas.
--
--  PERMISOS
--    Solo service_role, por /api/directivo/*. El schema ejecutivo da por
--    defecto permisos a anon y authenticated (migration_ejecutivo.sql): aquí se
--    quitan a propósito.
-- ============================================================

CREATE TABLE IF NOT EXISTS ejecutivo.proyectos (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        text        NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  nombre      text        NOT NULL,
  resumen     text,
  orden       int         NOT NULL DEFAULT 0,
  archivado   boolean     NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  created_by  text,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ejecutivo.proyecto_puntos (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  proyecto_id  uuid        NOT NULL REFERENCES ejecutivo.proyectos(id) ON DELETE CASCADE,
  -- Identidad estable para las cargas por SQL; los puntos creados en pantalla no la llevan.
  clave        text,
  -- Las secciones son las de SECCIONES en lib/directivo.ts. «documentos» no
  -- lleva puntos: es la lista de ejecutivo.proyecto_documentos.
  seccion      text        NOT NULL
               CHECK (seccion IN ('consiste', 'requiere', 'estado', 'corregir', 'falta', 'orden')),
  orden        int         NOT NULL DEFAULT 0,
  titulo       text        NOT NULL CHECK (btrim(titulo) <> ''),
  detalle      text,
  -- NULL: el punto es informativo y no tiene avance.
  estado       text        CHECK (estado IN ('pendiente', 'en_curso', 'por_confirmar', 'listo')),
  responsable  text,
  archivado    boolean     NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  created_by   text,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  updated_by   text,
  UNIQUE (proyecto_id, clave)
);

CREATE TABLE IF NOT EXISTS ejecutivo.punto_observaciones (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  punto_id    uuid        NOT NULL REFERENCES ejecutivo.proyecto_puntos(id) ON DELETE CASCADE,
  clave       text        UNIQUE,
  texto       text        NOT NULL CHECK (btrim(texto) <> ''),
  -- Quién lo dijo (no quién lo escribió en la intranet: eso es created_by).
  autor       text,
  fecha       date,
  -- Dónde se dijo: correo y asunto, reunión, documento…
  fuente      text,
  archivada   boolean     NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  created_by  text
);

CREATE TABLE IF NOT EXISTS ejecutivo.proyecto_documentos (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  proyecto_id      uuid        NOT NULL REFERENCES ejecutivo.proyectos(id) ON DELETE CASCADE,
  clave            text,
  tipo             text        NOT NULL DEFAULT 'anexo'
                   CHECK (tipo IN ('norma', 'tecnico', 'anexo', 'cartografia')),
  nombre           text        NOT NULL CHECK (btrim(nombre) <> ''),
  descripcion      text,
  fecha_documento  date,
  -- De dónde salió el original. Solo https, para no abrir otra cosa desde el enlace.
  fuente_url       text        CHECK (fuente_url ~ '^https://'),
  orden            int         NOT NULL DEFAULT 0,
  archivado        boolean     NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  created_by       text,
  UNIQUE (proyecto_id, clave)
);

-- Un documento sin filas aquí está anunciado pero todavía no tiene archivo.
CREATE TABLE IF NOT EXISTS ejecutivo.documento_versiones (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  documento_id  uuid        NOT NULL REFERENCES ejecutivo.proyecto_documentos(id) ON DELETE CASCADE,
  ruta          text        NOT NULL UNIQUE,
  nombre        text        NOT NULL,
  tamano        bigint,
  created_at    timestamptz NOT NULL DEFAULT now(),
  created_by    text
);

CREATE TABLE IF NOT EXISTS ejecutivo.punto_documentos (
  punto_id      uuid NOT NULL REFERENCES ejecutivo.proyecto_puntos(id) ON DELETE CASCADE,
  documento_id  uuid NOT NULL REFERENCES ejecutivo.proyecto_documentos(id) ON DELETE CASCADE,
  -- Qué parte del documento lo explica: «numeral 5», «hoja Plan monitoreo»…
  parte         text,
  PRIMARY KEY (punto_id, documento_id)
);

CREATE INDEX IF NOT EXISTS proyecto_puntos_lista_idx     ON ejecutivo.proyecto_puntos (proyecto_id, seccion, orden);
CREATE INDEX IF NOT EXISTS punto_observaciones_punto_idx ON ejecutivo.punto_observaciones (punto_id);
CREATE INDEX IF NOT EXISTS proyecto_documentos_lista_idx ON ejecutivo.proyecto_documentos (proyecto_id, orden);
CREATE INDEX IF NOT EXISTS documento_versiones_doc_idx   ON ejecutivo.documento_versiones (documento_id, created_at DESC);
CREATE INDEX IF NOT EXISTS punto_documentos_doc_idx      ON ejecutivo.punto_documentos (documento_id);

COMMENT ON TABLE ejecutivo.proyectos           IS 'Panel directivo: un proyecto por fila. Solo service_role (/api/directivo).';
COMMENT ON TABLE ejecutivo.proyecto_puntos     IS 'Los puntos numerados de cada sección del proyecto. Se archivan, no se borran.';
COMMENT ON TABLE ejecutivo.punto_observaciones IS 'Quién dijo qué sobre un punto, cuándo y dónde.';
COMMENT ON TABLE ejecutivo.proyecto_documentos IS 'Documentos técnicos y anexos del proyecto. El archivo está en documento_versiones.';
COMMENT ON TABLE ejecutivo.documento_versiones IS 'Cada subida de un documento (bucket privado «directivo»). La vigente es la más reciente.';
COMMENT ON TABLE ejecutivo.punto_documentos    IS 'Qué documentos explican cada punto, y qué parte.';

-- ── Permisos ────────────────────────────────────────────────
ALTER TABLE ejecutivo.proyectos           ENABLE ROW LEVEL SECURITY;
ALTER TABLE ejecutivo.proyecto_puntos     ENABLE ROW LEVEL SECURITY;
ALTER TABLE ejecutivo.punto_observaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE ejecutivo.proyecto_documentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE ejecutivo.documento_versiones ENABLE ROW LEVEL SECURITY;
ALTER TABLE ejecutivo.punto_documentos    ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA ejecutivo TO service_role;
GRANT ALL ON ejecutivo.proyectos, ejecutivo.proyecto_puntos, ejecutivo.punto_observaciones,
             ejecutivo.proyecto_documentos, ejecutivo.documento_versiones, ejecutivo.punto_documentos
  TO service_role;
REVOKE ALL ON ejecutivo.proyectos, ejecutivo.proyecto_puntos, ejecutivo.punto_observaciones,
              ejecutivo.proyecto_documentos, ejecutivo.documento_versiones, ejecutivo.punto_documentos
  FROM anon, authenticated;

-- ── Archivos: bucket privado, sin políticas (solo service_role y URL firmadas) ──
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('directivo', 'directivo', false, 52428800)   -- 50 MB por archivo
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit;

NOTIFY pgrst, 'reload schema';

-- ── Verificar ───────────────────────────────────────────────
--  SELECT count(*) FROM ejecutivo.proyectos;                              -- 0 antes de la carga
--  SELECT id, public FROM storage.buckets WHERE id = 'directivo';         -- false
--  SELECT has_table_privilege('authenticated', 'ejecutivo.proyectos', 'SELECT');  -- false
