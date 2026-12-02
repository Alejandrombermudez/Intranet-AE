-- ============================================================
--  PRODUCTOS DE CADA PREDIO — Contrato LA y Plan de Restauración (2026-12-02)
--  Archivo: docs/sql/migration_productos_predio.sql
--
--  CÓMO CORRERLA
--    Supabase → SQL Editor → pegar el archivo completo → Run.
--    Se puede volver a correr sin romper nada. Solo esquema, sin datos.
--    Requiere migration_directivo_proyectos.sql (schema ejecutivo y bucket «directivo»).
--
--  QUÉ ES
--    El avance de Ley del Árbol por predio (/intranet/ejecutivo) termina en dos
--    productos: el contrato y el plan de restauración. Aquí se guarda cada
--    archivo subido. Todo lo demás de esa tabla se calcula de la base.
--
--  NADA SE BORRA
--    Subir otra vez el contrato de un predio agrega una versión; la vigente es la
--    más reciente y las anteriores quedan guardadas.
--
--  PERMISOS
--    Solo service_role, por /api/directivo/ley-arbol/*. Los archivos van al
--    bucket privado «directivo», carpeta productos/<predio_id>/.
-- ============================================================

CREATE TABLE IF NOT EXISTS ejecutivo.predio_productos (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  predio_id   uuid        NOT NULL REFERENCES core.predios(id) ON DELETE CASCADE,
  tipo        text        NOT NULL CHECK (tipo IN ('contrato', 'plan')),
  ruta        text        NOT NULL UNIQUE,
  nombre      text        NOT NULL CHECK (btrim(nombre) <> ''),
  tamano      bigint,
  created_at  timestamptz NOT NULL DEFAULT now(),
  created_by  text
);

CREATE INDEX IF NOT EXISTS predio_productos_predio_idx ON ejecutivo.predio_productos (predio_id, tipo, created_at DESC);

COMMENT ON TABLE ejecutivo.predio_productos IS
  'Contrato LA y Plan de Restauración de cada predio (bucket privado «directivo»). La vigente es la más reciente. Solo service_role.';

ALTER TABLE ejecutivo.predio_productos ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA ejecutivo TO service_role;
GRANT ALL ON ejecutivo.predio_productos TO service_role;
REVOKE ALL ON ejecutivo.predio_productos FROM anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- ── Verificar ───────────────────────────────────────────────
--  SELECT count(*) FROM ejecutivo.predio_productos;                                   -- 0
--  SELECT has_table_privilege('authenticated', 'ejecutivo.predio_productos', 'SELECT'); -- false
