// ============================================================
// Base de datos de la app interna (Postgres de Railway)
// ============================================================
// Guarda cada conversación y cada mensaje (entrante, de Marta, de una
// persona, notas internas), venga de Woztell o de Meta. Es la base de la
// bandeja. Si no hay DATABASE_URL, todo es un no-op: Marta funciona igual.
// Ningún fallo de la base de datos puede romper un envío ni un webhook.

let pool = null;
let listo = null;
const oyentes = new Set(); // para el tiempo real (SSE) de la bandeja

const ESQUEMA = `
CREATE TABLE IF NOT EXISTS conversaciones (
  id            BIGSERIAL PRIMARY KEY,
  canal         TEXT NOT NULL,
  telefono      TEXT NOT NULL,
  nombre        TEXT,
  asignada      TEXT,
  marta_pausada BOOLEAN NOT NULL DEFAULT FALSE,
  ultimo_cliente_ts TIMESTAMPTZ,
  ultimo_ts     TIMESTAMPTZ NOT NULL DEFAULT now(),
  ultimo_texto  TEXT,
  no_leidos     INTEGER NOT NULL DEFAULT 0,
  cualificacion JSONB,
  creado        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (canal, telefono)
);
CREATE INDEX IF NOT EXISTS conversaciones_ultimo ON conversaciones (ultimo_ts DESC);
CREATE TABLE IF NOT EXISTS mensajes (
  id              BIGSERIAL PRIMARY KEY,
  conversacion_id BIGINT NOT NULL REFERENCES conversaciones(id) ON DELETE CASCADE,
  wamid           TEXT UNIQUE,
  autor           TEXT NOT NULL,          -- cliente | marta | persona | nota | sistema
  autor_nombre    TEXT,
  tipo            TEXT NOT NULL DEFAULT 'texto', -- texto | plantilla | foto | documento | audio | otro
  texto           TEXT,
  media           JSONB,
  estado          TEXT,                   -- enviado | entregado | leido | fallido
  proveedor       TEXT,                   -- woztell | meta | app
  ts              TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mensajes_conv_ts ON mensajes (conversacion_id, ts);
CREATE TABLE IF NOT EXISTS usuarios (
  id        SERIAL PRIMARY KEY,
  nombre    TEXT NOT NULL,
  email     TEXT UNIQUE NOT NULL,
  clave_hash TEXT,
  rol       TEXT NOT NULL DEFAULT 'oficina',
  activo    BOOLEAN NOT NULL DEFAULT TRUE,
  creado    TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

function iniciar() {
  if (listo) return listo;
  if (!process.env.DATABASE_URL) { listo = Promise.resolve(false); return listo; }
  const { Pool } = require("pg");
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    // Railway: la conexión interna (railway.internal) va sin SSL; la pública
    // (proxy rlwy.net) o una URL con sslmode=require, con SSL
    ssl: /rlwy\.net|sslmode=require/.test(process.env.DATABASE_URL) ? { rejectUnauthorized: false } : false,
  });
  pool.on("error", (e) => console.error("[BD] Error de conexión:", e.message));
  listo = pool.query(ESQUEMA)
    .then(() => { console.log("[BD] ✅ Postgres listo"); return true; })
    .catch((e) => { console.error("[BD] ❌ No se pudo preparar la base de datos:", e.message); return false; });
  return listo;
}
const activa = async () => (await iniciar()) && !!pool;

function avisar(evento) {
  for (const f of oyentes) { try { f(evento); } catch (_) {} }
}

// Busca o crea la conversación de (canal, teléfono)
async function conversacion(canal, telefono, nombre) {
  const r = await pool.query(
    `INSERT INTO conversaciones (canal, telefono, nombre) VALUES ($1, $2, $3)
     ON CONFLICT (canal, telefono) DO UPDATE SET nombre = COALESCE(conversaciones.nombre, EXCLUDED.nombre)
     RETURNING *`, [canal, telefono, nombre || null]);
  return r.rows[0];
}

// Guarda un mensaje. m = { canal, telefono, nombre, autor, autorNombre, tipo,
// texto, media, wamid, estado, proveedor, ts }
async function guardarMensaje(m) {
  try {
    if (!(await activa()) || !m?.canal || !m?.telefono) return null;
    const c = await conversacion(m.canal, String(m.telefono), m.nombre);
    const r = await pool.query(
      `INSERT INTO mensajes (conversacion_id, wamid, autor, autor_nombre, tipo, texto, media, estado, proveedor, ts)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10, now()))
       ON CONFLICT (wamid) DO NOTHING RETURNING *`,
      [c.id, m.wamid || null, m.autor, m.autorNombre || null, m.tipo || "texto", m.texto || null,
        m.media ? JSON.stringify(m.media) : null, m.estado || null, m.proveedor || null, m.ts ? new Date(m.ts) : null]);
    const msg = r.rows[0];
    if (!msg) return null; // ya estaba (mismo wamid)
    const esCliente = m.autor === "cliente";
    if (m.autor !== "nota") {
      await pool.query(
        `UPDATE conversaciones SET ultimo_ts = $2, ultimo_texto = $3,
           ultimo_cliente_ts = CASE WHEN $4 THEN $2 ELSE ultimo_cliente_ts END,
           no_leidos = CASE WHEN $4 THEN no_leidos + 1 ELSE no_leidos END
         WHERE id = $1`,
        [c.id, msg.ts, (m.texto || `[${m.tipo || "mensaje"}]`).slice(0, 300), esCliente]);
    }
    avisar({ tipo: "mensaje", conversacionId: c.id, mensaje: msg });
    return msg;
  } catch (e) { console.error("[BD] guardarMensaje:", e.message); return null; }
}

// Acuse de entrega/lectura de un mensaje enviado
async function actualizarEstado(wamid, estado) {
  try {
    if (!(await activa()) || !wamid) return;
    const r = await pool.query(`UPDATE mensajes SET estado = $2 WHERE wamid = $1 RETURNING id, conversacion_id`, [wamid, estado]);
    if (r.rows[0]) avisar({ tipo: "estado", conversacionId: r.rows[0].conversacion_id, mensajeId: r.rows[0].id, estado });
  } catch (e) { console.error("[BD] actualizarEstado:", e.message); }
}

async function marcarPausa(canal, telefono, pausada) {
  try {
    if (!(await activa())) return;
    const r = await pool.query(`UPDATE conversaciones SET marta_pausada = $3 WHERE canal = $1 AND telefono = $2 RETURNING id`, [canal, String(telefono), !!pausada]);
    if (r.rows[0]) avisar({ tipo: "conversacion", conversacionId: r.rows[0].id });
  } catch (e) { console.error("[BD] marcarPausa:", e.message); }
}

// ── Consultas para la bandeja ───────────────────────────────
async function listarConversaciones({ canales, buscar, limite = 100 } = {}) {
  if (!(await activa())) return [];
  const params = [], conds = [];
  if (canales?.length) { params.push(canales); conds.push(`canal = ANY($${params.length})`); }
  if (buscar) { params.push(`%${buscar}%`); conds.push(`(nombre ILIKE $${params.length} OR telefono ILIKE $${params.length} OR ultimo_texto ILIKE $${params.length})`); }
  params.push(Math.min(500, limite));
  const r = await pool.query(`SELECT * FROM conversaciones ${conds.length ? "WHERE " + conds.join(" AND ") : ""}
    ORDER BY ultimo_ts DESC LIMIT $${params.length}`, params);
  return r.rows;
}
async function mensajesDe(conversacionId, limite = 200) {
  if (!(await activa())) return [];
  const r = await pool.query(`SELECT * FROM (SELECT * FROM mensajes WHERE conversacion_id = $1 ORDER BY ts DESC LIMIT $2) x ORDER BY ts`, [conversacionId, limite]);
  return r.rows;
}
async function conversacionPorId(id) {
  if (!(await activa())) return null;
  return (await pool.query(`SELECT * FROM conversaciones WHERE id = $1`, [id])).rows[0] || null;
}
async function actualizarConversacion(id, cambios) {
  if (!(await activa())) return null;
  const permitidos = ["asignada", "marta_pausada", "no_leidos", "cualificacion", "nombre"];
  const sets = [], params = [id];
  for (const [k, v] of Object.entries(cambios || {})) {
    if (!permitidos.includes(k)) continue;
    params.push(k === "cualificacion" ? JSON.stringify(v) : v);
    sets.push(`${k} = $${params.length}`);
  }
  if (!sets.length) return conversacionPorId(id);
  const r = await pool.query(`UPDATE conversaciones SET ${sets.join(", ")} WHERE id = $1 RETURNING *`, params);
  if (r.rows[0]) avisar({ tipo: "conversacion", conversacionId: id });
  return r.rows[0] || null;
}

module.exports = {
  iniciar, activa, guardarMensaje, actualizarEstado, marcarPausa,
  listarConversaciones, mensajesDe, conversacionPorId, actualizarConversacion,
  suscribir: (f) => { oyentes.add(f); return () => oyentes.delete(f); },
  consulta: async (sql, params) => ((await activa()) ? pool.query(sql, params) : { rows: [] }),
};
