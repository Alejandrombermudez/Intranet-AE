-- ════════════════════════════════════════════════════════════════════════════
-- MIGRACIÓN: Entrada a la App de Campo con nombre + PIN, 2026-12-03
--
-- Pedido del usuario: en app_campo cada evaluador elige su nombre de una lista
-- (por ahora Víctor y Oscar) y pone un PIN de 4 números; después la sesión no
-- se cierra en ese celular. La primera vez cada uno CREA su PIN (pedido del
-- usuario, 2026-12-03: que administración no tenga que repartirlos). Si a alguien
-- se le olvida, administración le pone uno temporal (de una sola vez, como en
-- /vehiculos) o le borra el suyo para que cree otro.
--
-- Qué hace:
--   1. siembra.campo_usuarios — quién entra, su huella de PIN (bcrypt) y los
--      nombres con que ya firmó registros (alias), para que «Mis respuestas»
--      encuentre también lo que subió con otro nombre.
--   2. siembra.campo_usuarios_lista() — anon: id, nombre y si ya tiene PIN.
--   3. siembra.campo_entrar(usuario, pin, pin_nuevo) — anon: sin PIN todavía,
--      guarda el que manda y entra; con PIN, lo verifica (5 errados → 5 minutos
--      bloqueado); con PIN temporal exige uno nuevo.
--   4. siembra.campo_pin_temporal(nombre, pin) — SOLO service_role / editor SQL:
--      administración pone o reinicia el PIN de alguien.
--
-- Lo que NO hace: no protege los datos. La app sigue escribiendo con la key anon,
-- como siempre; esto identifica quién llena cada formulario.
-- La tabla no tiene ningún PIN escrito: este repositorio es público.
-- Ojo: mientras alguien no haya creado su PIN, quien elija su nombre primero lo
-- crea por él. Por eso conviene que cada uno entre apenas se publique la app.
--
-- Idempotente y sin BEGIN/COMMIT: se puede correr dos veces.
-- ════════════════════════════════════════════════════════════════════════════

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ── 1. Usuarios ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS siembra.campo_usuarios (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre           TEXT NOT NULL UNIQUE,          -- el que queda en created_by
  alias            TEXT[] NOT NULL DEFAULT '{}',  -- otros nombres con que ya firmó
  pin_hash         TEXT,                          -- bcrypt (extensions.crypt)
  pin_temporal     BOOLEAN NOT NULL DEFAULT TRUE,
  intentos         INT NOT NULL DEFAULT 0,
  bloqueado_hasta  TIMESTAMPTZ,
  activo           BOOLEAN NOT NULL DEFAULT TRUE,
  orden            INT NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE siembra.campo_usuarios IS
  'Quién entra a la App de Campo (nombre + PIN). La tabla no se lee por REST: solo por las funciones campo_*.';

ALTER TABLE siembra.campo_usuarios ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON siembra.campo_usuarios FROM anon, authenticated;
GRANT  ALL ON siembra.campo_usuarios TO service_role;

-- Los nombres son los que ya tienen sus registros en siembra.familias / evaluaciones_campo.
INSERT INTO siembra.campo_usuarios (nombre, alias, orden) VALUES
  ('Víctor Calderón', '{}', 1),
  ('Oscar Esteban Losada Quintero', '{"Oscar Losada"}', 2)
ON CONFLICT (nombre) DO NOTHING;

-- ── 2. Lista para la pantalla de entrada ─────────────────────────────────────
-- DROP primero: la salida ganó la columna tiene_pin (no se puede con CREATE OR REPLACE).
DROP FUNCTION IF EXISTS siembra.campo_usuarios_lista();
CREATE OR REPLACE FUNCTION siembra.campo_usuarios_lista()
RETURNS TABLE (id UUID, nombre TEXT, tiene_pin BOOLEAN)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT u.id, u.nombre, u.pin_hash IS NOT NULL FROM siembra.campo_usuarios u
   WHERE u.activo ORDER BY u.orden, u.nombre;
$$;

REVOKE ALL ON FUNCTION siembra.campo_usuarios_lista() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION siembra.campo_usuarios_lista() TO anon, authenticated, service_role;

-- ── 3. Entrar ────────────────────────────────────────────────────────────────
-- Devuelve JSON:
--   {ok:true, id, nombre, alias}            → adentro
--   {ok:false, debe_cambiar:true}           → PIN temporal correcto: pedir uno nuevo
--   {ok:false, error:'…'}                   → no entra (el texto se muestra tal cual)
CREATE OR REPLACE FUNCTION siembra.campo_entrar(p_usuario UUID, p_pin TEXT, p_pin_nuevo TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  u siembra.campo_usuarios%ROWTYPE;
  v_intentos INT;
BEGIN
  IF p_pin IS NULL OR p_pin !~ '^\d{4}$' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'El PIN son 4 números.');
  END IF;

  SELECT * INTO u FROM siembra.campo_usuarios WHERE id = p_usuario AND activo FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Esa persona ya no está en la lista.');
  END IF;
  -- Primera vez: el PIN que manda es el suyo desde ya.
  IF u.pin_hash IS NULL THEN
    UPDATE siembra.campo_usuarios
       SET pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf')),
           pin_temporal = false, intentos = 0, bloqueado_hasta = NULL, updated_at = now()
     WHERE id = u.id;
    RETURN jsonb_build_object('ok', true, 'id', u.id, 'nombre', u.nombre, 'alias', to_jsonb(u.alias));
  END IF;
  IF u.bloqueado_hasta IS NOT NULL AND u.bloqueado_hasta > now() THEN
    RETURN jsonb_build_object('ok', false, 'error',
      format('Demasiados intentos. Espera %s min e intenta de nuevo.', ceil(extract(epoch FROM u.bloqueado_hasta - now()) / 60)::int));
  END IF;

  IF extensions.crypt(p_pin, u.pin_hash) <> u.pin_hash THEN
    v_intentos := u.intentos + 1;
    IF v_intentos >= 5 THEN
      UPDATE siembra.campo_usuarios SET intentos = 0, bloqueado_hasta = now() + interval '5 minutes' WHERE id = u.id;
      RETURN jsonb_build_object('ok', false, 'error', 'PIN incorrecto. Quedas bloqueado 5 minutos.');
    END IF;
    UPDATE siembra.campo_usuarios SET intentos = v_intentos, bloqueado_hasta = NULL WHERE id = u.id;
    RETURN jsonb_build_object('ok', false, 'error',
      CASE WHEN 5 - v_intentos = 1 THEN 'PIN incorrecto. Te queda 1 intento.'
           ELSE format('PIN incorrecto. Te quedan %s intentos.', 5 - v_intentos) END);
  END IF;

  IF u.pin_temporal THEN
    IF p_pin_nuevo IS NULL THEN
      UPDATE siembra.campo_usuarios SET intentos = 0, bloqueado_hasta = NULL WHERE id = u.id;
      RETURN jsonb_build_object('ok', false, 'debe_cambiar', true);
    END IF;
    IF p_pin_nuevo !~ '^\d{4}$' THEN
      RETURN jsonb_build_object('ok', false, 'error', 'El PIN nuevo son 4 números.');
    END IF;
    IF p_pin_nuevo = p_pin THEN
      RETURN jsonb_build_object('ok', false, 'error', 'El PIN nuevo tiene que ser distinto al que te dieron.');
    END IF;
    UPDATE siembra.campo_usuarios
       SET pin_hash = extensions.crypt(p_pin_nuevo, extensions.gen_salt('bf')),
           pin_temporal = false, intentos = 0, bloqueado_hasta = NULL, updated_at = now()
     WHERE id = u.id;
  ELSE
    UPDATE siembra.campo_usuarios SET intentos = 0, bloqueado_hasta = NULL WHERE id = u.id;
  END IF;

  RETURN jsonb_build_object('ok', true, 'id', u.id, 'nombre', u.nombre, 'alias', to_jsonb(u.alias));
END;
$$;

REVOKE ALL ON FUNCTION siembra.campo_entrar(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION siembra.campo_entrar(UUID, TEXT, TEXT) TO anon, authenticated, service_role;

-- ── 4. PIN temporal (administración) ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION siembra.campo_pin_temporal(p_nombre TEXT, p_pin TEXT)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF p_pin IS NULL OR p_pin !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'El PIN son 4 números.';
  END IF;
  UPDATE siembra.campo_usuarios
     SET pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf')),
         pin_temporal = true, intentos = 0, bloqueado_hasta = NULL, updated_at = now()
   WHERE nombre = p_nombre;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No hay nadie llamado % en siembra.campo_usuarios.', p_nombre;
  END IF;
  RETURN format('PIN temporal puesto a %s: al entrar tendrá que crear el suyo.', p_nombre);
END;
$$;

REVOKE ALL ON FUNCTION siembra.campo_pin_temporal(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION siembra.campo_pin_temporal(TEXT, TEXT) TO service_role;

-- ── 5. Si a alguien se le olvida el PIN (a mano, NO guardar en este archivo) ─
-- Opción A, que cree uno nuevo él mismo la próxima vez que entre:
--   UPDATE siembra.campo_usuarios SET pin_hash = NULL WHERE nombre = 'Víctor Calderón';
-- Opción B, darle uno temporal (al entrar con él tendrá que crear el suyo):
--   SELECT siembra.campo_pin_temporal('Víctor Calderón', '____');
--
-- Para agregar a alguien más (crea su PIN la primera vez que entre):
--   INSERT INTO siembra.campo_usuarios (nombre, orden) VALUES ('Nombre Completo', 3);
