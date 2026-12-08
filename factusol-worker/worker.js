/**
 * Ibérica Seguridad — Proxy FACTUSOL (Cloudflare Worker)
 *
 * Recibe presupuestos desde las páginas de GitHub Pages y los graba en
 * FACTUSOL (nube) a través de la API de Software Delsol, respetando la
 * numeración de la serie correspondiente:
 *
 *   origen "puertas" → serie 5 (Carpintería)
 *   origen "tarifas" → serie 7 (Particular)
 *
 * El cliente se busca primero por teléfono, después por nombre; si no
 * existe, se crea con los datos del formulario.
 *
 * La API Delsol trabaja directamente sobre las tablas de FACTUSOL:
 *   POST /login/Autenticar       → token (Bearer)
 *   POST /admin/LanzarConsulta   → { ejercicio, consulta }  (solo SELECT)
 *   POST /admin/EscribirRegistro → { ejercicio, tabla, registro:[{columna,dato}] }
 *
 * Tablas usadas: F_CLI (clientes), F_PRE (cabecera presupuesto),
 * F_LPS (líneas de presupuesto).
 *
 * Esquema verificado contra la base real (via /diag):
 *   - CODPRE usa numeración con prefijo de año: 260116 = año 26, nº 0116.
 *   - Totales de cabecera: NET1PRE, BAS1PRE, PIVA1PRE, IIVA1PRE, TOTPRE.
 *   - Observaciones: OB1PRE / OB2PRE. Fechas ISO: "2026-07-08T00:00:00".
 *   - Cliente: CODCLI, NOFCLI, NOCCLI, DOMCLI, TELCLI, EMACLI, FALCLI...
 *
 * SECRETOS (Configuración → Variables y secretos del Worker):
 *   DELSOL_FABRICANTE  → código de fabricante (int)
 *   DELSOL_CLIENTE     → código de cliente API (int)
 *   DELSOL_BASEDATOS   → base de datos (ej. FS011)
 *   DELSOL_PASSWORD    → contraseña de la API (en claro; se codifica aquí)
 *
 * VARIABLES opcionales:
 *   ALLOWED_ORIGIN → origen CORS permitido (defecto https://iberica22.github.io)
 *   DIAG_KEY       → si se define, habilita GET /diag?k=<clave>
 *   MARTA_KEY      → clave de Marta para GET /nocom y GET /importe (si no está, vale DIAG_KEY)
 *   OFICINA_KEY    → clave de la oficina para grabar presupuestos (POST /presupuesto).
 *                    Si está definida, sin ella no se graba nada. Las páginas la
 *                    piden una vez y la recuerdan en ese ordenador.
 *   ASISTENTE_KEY  → clave del asistente (Ron): SOLO vale para el endpoint MCP
 *                    POST /mcp, de solo lectura. Nunca graba; las consultas comerciales están acotadas.
 *
 * La clave va en la cabecera «X-Clave» (o en el parámetro «k» en las rutas de Marta).
 *
 * MCP (POST /mcp, JSON-RPC por HTTP): herramienta «importe_presupuesto»
 * (serie, número) → total con IVA y fecha. Sin SQL libre ni datos de clientes.
 */

const DELSOL_BASE = 'https://api.sdelsol.com';
const EP = {
  login: '/login/Autenticar',
  consulta: '/admin/LanzarConsulta',
  escribir: '/admin/EscribirRegistro',
};

const SERIES = { puertas: 5, tarifas: 7 };
const IVA_PCT_DEFECTO = 21;

export default {
  async fetch(request, env) {
    const origin = env.ALLOWED_ORIGIN || 'https://iberica22.github.io';
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Clave, Mcp-Session-Id, Mcp-Protocol-Version',
    };

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(request.url);
    // Clave recibida (cabecera X-Clave o ?k=) y comprobación contra las válidas
    const claveRecibida = request.headers.get('X-Clave') || url.searchParams.get('k') || '';
    const claveValida = (...nombres) => nombres.some((n) => env[n] && claveRecibida === env[n]);

    try {
      if (url.pathname === '/ping') {
        const token = await autenticar(env);
        return json({ ok: true, mensaje: 'Autenticación correcta contra la API Delsol', tokenRecibido: Boolean(token) }, 200, cors);
      }

      // Diagnóstico de esquema: último presupuesto + sus líneas (varias
      // sondas para localizar la tabla/columnas reales de líneas).
      if (url.pathname === '/diag') {
        if (!env.DIAG_KEY || url.searchParams.get('k') !== env.DIAG_KEY) {
          return json({ ok: false, error: 'Diagnóstico deshabilitado o clave incorrecta' }, 403, cors);
        }
        const token = await autenticar(env);
        const sondas = {};
        // Último presupuesto para buscar sus líneas
        const pre = await consultaSegura(env, token, 'SELECT TOP 1 TIPPRE, CODPRE FROM F_PRE ORDER BY CODPRE DESC');
        const cod = Array.isArray(pre) ? Number(pre[0]?.CODPRE) : 0;
        sondas.ultimo_presupuesto = pre;
        // Tablas candidatas a "líneas de presupuesto" (F_LPR no existe en esta
        // base). Las columnas siguen el patrón <CAMPO><SUFIJO>: F_LPP→CODLPP...
        const candidatas = ['F_LPP', 'F_LPA', 'F_LPC', 'F_LPD', 'F_LPF', 'F_LPG', 'F_LPH', 'F_LPS'];
        for (const t of candidatas) {
          const suf = t.slice(2); // "LPP"
          if (cod) sondas['lineas_' + t] = await consultaSegura(env, token, `SELECT TOP 3 * FROM ${t} WHERE COD${suf} = ${cod}`);
          sondas['muestra_' + t] = await consultaSegura(env, token, `SELECT TOP 1 * FROM ${t}`);
        }
        return json({ ok: true, ...sondas }, 200, cors);
      }

      // Tarifa en directo para el buscador: tarifa 3 «P.V.P.» + IVA de cada
      // artículo con precio. Se guarda 12 h en la caché de Cloudflare (así la
      // API de Delsol se consulta como mucho un par de veces al día).
      // ?refrescar=1&k=<DIAG_KEY> fuerza una lectura nueva.
      if (url.pathname === '/tarifa') {
        const forzar = url.searchParams.get('refrescar') === '1' && env.DIAG_KEY && url.searchParams.get('k') === env.DIAG_KEY;
        const cache = caches.default;
        const claveCache = new Request('https://cache.iberica/tarifa-v1');
        if (!forzar) {
          const guardada = await cache.match(claveCache);
          if (guardada) {
            const r = new Response(guardada.body, guardada);
            for (const [k, v] of Object.entries(cors)) r.headers.set(k, v);
            return r;
          }
        }
        const token = await autenticar(env);
        const productos = await leerTarifa(env, token);
        const cuerpo = JSON.stringify({ ok: true, tarifa: 'P.V.P. (tarifa 3) con IVA', leida: new Date().toISOString(), total: productos.length, productos });
        const resp = new Response(cuerpo, { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=43200', ...cors } });
        if (productos.length > 1000) await cache.put(claveCache, resp.clone());
        return resp;
      }

      // Diagnóstico de artículos y tarifas (para que el buscador lea los
      // precios en directo): muestra de F_ART, tarifas y su relación.
      if (url.pathname === '/diag-tarifa') {
        if (!env.DIAG_KEY || url.searchParams.get('k') !== env.DIAG_KEY) {
          return json({ ok: false, error: 'Diagnóstico deshabilitado o clave incorrecta' }, 403, cors);
        }
        const token = await autenticar(env);
        const sondas = {};
        sondas.articulo_fichet = await consultaSegura(env, token, "SELECT TOP 1 * FROM F_ART WHERE CODART = '000001'");
        sondas.muestra_F_ART = await consultaSegura(env, token, 'SELECT TOP 2 * FROM F_ART');
        sondas.cuantos_F_ART = await consultaSegura(env, token, 'SELECT COUNT(*) AS N FROM F_ART');
        sondas.tarifas_F_TAR = await consultaSegura(env, token, 'SELECT * FROM F_TAR');
        sondas.lineas_tarifa_fichet = await consultaSegura(env, token, "SELECT * FROM F_LTA WHERE ARTLTA = '000001'");
        sondas.muestra_F_LTA = await consultaSegura(env, token, 'SELECT TOP 3 * FROM F_LTA');
        sondas.cuantos_F_LTA = await consultaSegura(env, token, 'SELECT COUNT(*) AS N FROM F_LTA');
        return json({ ok: true, ...sondas }, 200, cors);
      }

      // ¿Tienen estos móviles la marca [NOCOM] en FactuSOL? (lo usa Marta
      // antes de mandar la T7). /nocom?tels=600111222,611222333&k=<clave>
      // Clave: MARTA_KEY (o DIAG_KEY). Se busca «NOCOM» en toda la ficha.
      if (url.pathname === '/nocom') {
        if (!claveValida(env.MARTA_KEY ? 'MARTA_KEY' : 'DIAG_KEY')) {
          return json({ ok: false, error: 'Clave incorrecta' }, 403, cors);
        }
        const tels = String(url.searchParams.get('tels') || '').split(',').map((t) => soloDigitos(t).slice(-9)).filter((t) => t.length === 9).slice(0, 100);
        const token = await autenticar(env);
        const lista = await consulta(env, token, 'SELECT CODCLI, TELCLI, MOVCLI FROM F_CLI');
        const resultado = {};
        for (const t of tels) {
          const codigos = lista.filter((f) => [f.TELCLI, f.MOVCLI].some((c) => soloDigitos(c).slice(-9) === t)).map((f) => Number(f.CODCLI)).filter((n) => n > 0);
          let nocom = false;
          const clientes = [];
          for (const cod of codigos.slice(0, 5)) {
            const ficha = await consulta(env, token, `SELECT * FROM F_CLI WHERE CODCLI = ${cod}`);
            const marca = /NOCOM/i.test(JSON.stringify(ficha));
            nocom = nocom || marca;
            clientes.push({ codigo: cod, nombre: ficha[0]?.NOFCLI || ficha[0]?.NOCCLI || '', nocom: marca });
          }
          resultado[t] = { encontrado: codigos.length > 0, nocom, clientes };
        }
        return json({ ok: true, resultado }, 200, cors);
      }

      // Total de un presupuesto (para el seguimiento de Marta):
      // GET /importe?serie=6&numero=260144&k=<MARTA_KEY>
      if (url.pathname === '/importe') {
        if (!claveValida(env.MARTA_KEY ? 'MARTA_KEY' : 'DIAG_KEY')) {
          return json({ ok: false, error: 'Clave incorrecta' }, 403, cors);
        }
        const r = await importePresupuesto(env, url.searchParams.get('serie'), url.searchParams.get('numero'));
        return json(r, r.error === 'Faltan serie y numero' ? 400 : 200, cors);
      }

      // Endpoint MCP de solo lectura para el asistente (Ron). Clave: ASISTENTE_KEY en «X-Clave».
      if (url.pathname === '/mcp') {
        // La clave vale en «X-Clave» o como «Authorization: Bearer <clave>»
        const claveMcp = request.headers.get('X-Clave') || (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
        if (!env.ASISTENTE_KEY || claveMcp !== env.ASISTENTE_KEY) {
          return json({ jsonrpc: '2.0', id: null, error: { code: -32001, message: 'No autorizado' } }, 401, cors);
        }
        if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST', ...cors } });
        let msg;
        try { msg = await request.json(); } catch { return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON no válido' } }, 400, cors); }
        const lote = Array.isArray(msg) ? msg : [msg];
        const respuestas = [];
        for (const m of lote) { const r = await atenderMcp(env, m); if (r) respuestas.push(r); }
        if (!respuestas.length) return new Response(null, { status: 202, headers: cors });
        return json(Array.isArray(msg) ? respuestas : respuestas[0], 200, cors);
      }

      if (url.pathname === '/presupuesto' && request.method === 'POST') {
        // Grabar en FACTUSOL exige la clave de la oficina (la del asistente no vale)
        if (env.OFICINA_KEY && !claveValida('OFICINA_KEY')) {
          return json({ ok: false, error: 'Clave de oficina incorrecta', pideClave: true }, 403, cors);
        }
        const datos = await request.json();
        const resultado = await grabarPresupuesto(env, datos);
        return json({ ok: true, ...resultado }, 200, cors);
      }

      return json({ ok: false, error: 'Ruta no válida' }, 404, cors);
    } catch (err) {
      return json({ ok: false, error: String(err.message || err) }, 500, cors);
    }
  },
};

/* ───────────────────── Tarifa en directo ───────────────────── */
// Tipo de IVA de FACTUSOL (TIVART) → porcentaje
const IVA_POR_TIPO = { 0: 21, 1: 10, 2: 4, 3: 0 };
const TARIFA_PVP = 3; // F_TAR: 1 PROFESIONALES · 2 TALLER · 3 P.V.P.

async function leerTarifa(env, token) {
  // Dos consultas sencillas y la unión aquí (más seguro que un JOIN en la API)
  const lineas = await consulta(env, token, `SELECT ARTLTA, PRELTA FROM F_LTA WHERE TARLTA = ${TARIFA_PVP} AND PRELTA > 0`);
  const arts = await consulta(env, token, 'SELECT CODART, DESART, REFART, TIVART FROM F_ART');
  const porCodigo = new Map(arts.map((a) => [String(a.CODART).trim(), a]));
  const productos = [];
  for (const l of lineas) {
    const a = porCodigo.get(String(l.ARTLTA).trim());
    if (!a) continue;
    const ivaPct = IVA_POR_TIPO[Number(a.TIVART)] ?? 21;
    productos.push({
      codigo: String(a.CODART).trim(),
      ref: String(a.REFART || '').trim(),
      descripcion: String(a.DESART || '').replace(/\s+/g, ' ').trim(),
      iva: ivaPct + '%',
      precio: Math.round(Number(l.PRELTA) * (1 + ivaPct / 100) * 100) / 100,
    });
  }
  productos.sort((x, y) => (x.codigo < y.codigo ? -1 : x.codigo > y.codigo ? 1 : 0));
  return productos;
}

function json(obj, status, cors) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors },
  });
}

/* ───────────────────── Fecha/hora local (Madrid) ───────────────────── */

function ahoraMadrid() {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Madrid',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(new Date()); // "2026-07-10 12:34:56"
  const [fecha, hora] = parts.split(' ');
  return { fecha, hora };
}

/* ───────────────────── Importe de un presupuesto ───────────────────── */
// Solo devuelve serie, número, ejercicio, total y fecha: nada del cliente.
async function importePresupuesto(env, serieTxt, numeroTxt) {
  const serie = parseInt(serieTxt, 10);
  const numero = parseInt(numeroTxt, 10);
  if (!(serie >= 0) || !(numero > 0)) return { ok: false, error: 'Faltan serie y numero' };
  // CODPRE lleva el año delante (260144 → 2026): ese es el ejercicio
  const ejercicio = String(numero).length === 6 ? '20' + String(numero).slice(0, 2) : ejercicioActual();
  const token = await autenticar(env);
  let r = await consultaEjercicio(env, token, `SELECT TIPPRE, CODPRE, TOTPRE, FECPRE FROM F_PRE WHERE TIPPRE = ${serie} AND CODPRE = ${numero}`, ejercicio);
  if (!r.length) r = await consultaEjercicio(env, token, `SELECT TIPPRE, CODPRE, TOTPRE, FECPRE FROM F_PRE WHERE TIPPRE = '${serie}' AND CODPRE = ${numero}`, ejercicio);
  if (!r.length) return { ok: false, error: 'No encuentro ese presupuesto', serie, numero, ejercicio };
  return { ok: true, serie, numero, ejercicio, total: Number(r[0].TOTPRE), fecha: r[0].FECPRE };
}

/* ───────────────────── MCP (solo lectura) ───────────────────── */
const MCP_HERRAMIENTAS = [{
  name: 'importe_presupuesto',
  title: 'Importe de un presupuesto',
  description: 'Devuelve el total con IVA y la fecha de un presupuesto de FactuSOL de Ibérica Seguridad, a partir de su serie y su número (p. ej. serie 7, número 260203, que se escribe «7/260203»). El número lleva el año delante: 260203 es de 2026. No devuelve datos del cliente.',
  inputSchema: {
    type: 'object',
    properties: {
      serie: { type: 'integer', minimum: 0, maximum: 99, description: 'Serie del presupuesto, p. ej. 5 (carpintería) o 7 (particular)' },
      numero: { type: 'integer', minimum: 1, maximum: 999999, description: 'Número del presupuesto con el año delante, p. ej. 260203' },
    },
    required: ['serie', 'numero'],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
}];

const TABLAS_MCP = Object.freeze({
  F_CLI:'Clientes', F_PRO:'Proveedores', F_ART:'Artículos', F_STO:'Existencias',
  F_PRE:'Presupuestos', F_LPS:'Líneas de presupuestos', F_LTA:'Tarifas',
  F_FAC:'Facturas emitidas', F_LFA:'Líneas de facturas emitidas',
  F_FRE:'Facturas recibidas (comprobar estructura)', F_LFR:'Líneas de facturas recibidas (comprobar estructura)',
  F_FPR:'Facturas recibidas (variante: comprobar estructura)', F_LFP:'Líneas de facturas recibidas (variante: comprobar estructura)',
  F_PPR:'Pedidos a proveedores (comprobar estructura)', F_LPP:'Líneas de pedidos a proveedores (comprobar estructura)',
  F_ENT:'Entradas de compras (comprobar estructura)', F_LEN:'Líneas de entradas de compras (comprobar estructura)',
});
const ANOTACIONES_LECTURA = { readOnlyHint:true, destructiveHint:false,idempotentHint:true,openWorldHint:false };
const TABLA_MCP = {type:'string',enum:Object.keys(TABLAS_MCP)};
const EJERCICIO_MCP = {type:'string',pattern:'^20[0-9]{2}$'};
const COLUMNA_MCP = {type:'string',pattern:'^[A-Z][A-Z0-9_]{1,39}$'};
MCP_HERRAMIENTAS.push(
  {name:'campos_factusol',title:'Campos de una tabla comercial',description:'Verifica una tabla comercial de Ibérica para un ejercicio. Devuelve nombres de columnas, nunca valores de registros. Algunos nombres candidatos dependen de la versión.',inputSchema:{type:'object',additionalProperties:false,required:['tabla','ejercicio'],properties:{tabla:TABLA_MCP,ejercicio:EJERCICIO_MCP}},annotations:ANOTACIONES_LECTURA},
  {name:'leer_factusol',title:'Consultar registros comerciales',description:'Consulta una tabla comercial con columnas concretas y filtros. No acepta SQL libre. Si no conoces las columnas, verifica con campos_factusol. Devuelve hasta 50 registros; usa solo los campos necesarios. Coincidencia contiene admite texto literal.',inputSchema:{type:'object',additionalProperties:false,required:['tabla','ejercicio','columnas','filtros'],properties:{
    tabla:TABLA_MCP,ejercicio:EJERCICIO_MCP,columnas:{type:'array',minItems:1,maxItems:15,items:COLUMNA_MCP},limite:{type:'integer',minimum:1,maximum:50},
    filtros:{type:'array',minItems:1,maxItems:4,items:{type:'object',additionalProperties:false,required:['campo','op','valor'],properties:{campo:COLUMNA_MCP,op:{type:'string',enum:['igual','contiene','desde','hasta']},valor:{type:['string','number']}}}},
    ordenar:{type:'object',additionalProperties:false,required:['campo','direccion'],properties:{campo:COLUMNA_MCP,direccion:{type:'string',enum:['asc','desc']}}}
  }},annotations:ANOTACIONES_LECTURA}
);
const soloClavesMcp = (o,k) => o && typeof o==='object' && !Array.isArray(o) && Object.keys(o).every(x=>k.includes(x));
function columnaConsultaMcp(c) {
  if(typeof c!=='string'||!/^[A-Z][A-Z0-9_]{1,39}$/.test(c)||/(CLAVE|PASS|TOKEN|SECRETO|IBAN|BIC|CCC|SWIFT|CONTRAS)/.test(c)) throw Error('Columna no admitida');
  return c;
}
function valorConsultaMcp(f) {
  if(typeof f.valor==='number' && f.op!=='contiene' && Number.isFinite(f.valor) && Math.abs(f.valor)<1e12 && /^-?\d+(?:\.\d+)?$/.test(String(f.valor)))return String(f.valor);
  if(typeof f.valor!=='string'||!f.valor.trim()||f.valor.length>100||!/^[\p{L}\p{M}\p{N} .@/()+,:-]+$/u.test(f.valor))throw Error('Valor no admitido');
  return "'" + (f.op==='contiene' ? '%' + f.valor.trim() + '%' : f.valor.trim()) + "'";
}
function prepararLecturaMcp(nombre,a) {
  if(!soloClavesMcp(a,nombre==='campos_factusol'?['tabla','ejercicio']:['tabla','ejercicio','columnas','filtros','limite','ordenar'])||
     typeof a.tabla!=='string'||!Object.hasOwn(TABLAS_MCP,a.tabla)||typeof a.ejercicio!=='string'||!/^20\d{2}$/.test(a.ejercicio))throw Error('Tabla o ejercicio no admitidos');
  if(nombre==='campos_factusol')return {sql:'SELECT TOP 1 * FROM '+a.tabla,soloCampos:true};
  const limite=a.limite??20;
  if(!Number.isInteger(limite)||limite<1||limite>50||!Array.isArray(a.columnas)||a.columnas.length<1||a.columnas.length>15||
     !Array.isArray(a.filtros)||a.filtros.length<1||a.filtros.length>4)throw Error('Selección o filtros no admitidos');
  const columnas=[...new Set(a.columnas.map(columnaConsultaMcp))];
  const op={igual:'=',contiene:'LIKE',desde:'>=',hasta:'<='};
  const condiciones=a.filtros.map(f=>{
    if(!soloClavesMcp(f,['campo','op','valor'])||typeof f.op!=='string'||!Object.hasOwn(op,f.op))throw Error('Filtro no admitido');
    return [columnaConsultaMcp(f.campo),op[f.op],valorConsultaMcp(f)].join(' ');
  });
  let orden='';
  if(a.ordenar!==undefined){
    if(!soloClavesMcp(a.ordenar,['campo','direccion'])||!['asc','desc'].includes(a.ordenar.direccion))throw Error('Orden no admitido');
    orden=' ORDER BY '+columnaConsultaMcp(a.ordenar.campo)+' '+a.ordenar.direccion.toUpperCase();
  }
  return {sql:'SELECT TOP '+limite+' '+columnas.join(', ')+' FROM '+a.tabla+' WHERE '+condiciones.join(' AND ')+orden,columnas,limite};
}
async function atenderLecturaMcp(env,nombre,a,ok,err) {
  let q;
  try { q=prepararLecturaMcp(nombre,a); } catch { return err(-32602,'Tabla, columnas, filtros o ejercicio no admitidos'); }
  try {
    const token=await autenticar(env);
    const filas=await consultaEjercicio(env,token,q.sql,a.ejercicio);
    const base={ok:true,tabla:a.tabla,ejercicio:a.ejercicio};
    const datos=q.soloCampos
      ? {...base,columnas:Object.keys(filas[0]??{}).filter(c=>{try{return Boolean(columnaConsultaMcp(c));}catch{return false;}}), sin_filas:filas.length===0}
      : {...base,filas:filas.slice(0,q.limite).map(f=>Object.fromEntries(q.columnas.map(c=>[c,typeof f[c]==='string'?f[c].slice(0,512):typeof f[c]==='number'||typeof f[c]==='boolean'?f[c]:null])))};
    return ok({content:[{type:'text',text:JSON.stringify(datos)}],structuredContent:datos});
  } catch {
    return ok({content:[{type:'text',text:'FactuSOL no pudo devolver esta tabla o estos campos en el ejercicio solicitado.'}],isError:true});
  }
}


async function atenderMcp(env, m) {
  if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') {
    return { jsonrpc: '2.0', id: m?.id ?? null, error: { code: -32600, message: 'Petición no válida' } };
  }
  const esNotificacion = m.id === undefined || m.id === null;
  const ok = (result) => ({ jsonrpc: '2.0', id: m.id, result });
  const err = (code, message) => ({ jsonrpc: '2.0', id: m.id, error: { code, message } });
  switch (m.method) {
    case 'initialize':
      return ok({
        protocolVersion: typeof m.params?.protocolVersion === 'string' ? m.params.protocolVersion : '2025-06-18',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'factusol-iberica', title: 'FactuSOL Ibérica (solo lectura)', version: '1.0.0' },
        instructions: 'Acceso de solo lectura a FactuSOL de Ibérica Seguridad. Consulta tablas comerciales autorizadas con filtros y columnas concretas, sin SQL libre ni escritura.',
      });
    case 'ping':
      return ok({});
    case 'tools/list':
      return ok({ tools: MCP_HERRAMIENTAS });
    case 'tools/call': {
      if (['campos_factusol','leer_factusol'].includes(m.params?.name)) return atenderLecturaMcp(env,m.params.name,m.params.arguments,ok,err);
      if (m.params?.name !== 'importe_presupuesto') return err(-32602, 'Herramienta desconocida');
      const a = m.params?.arguments || {};
      try {
        const r = await importePresupuesto(env, a.serie, a.numero);
        const texto = r.ok
          ? `Presupuesto ${r.serie}/${r.numero}: ${r.total.toFixed(2).replace('.', ',')} € IVA incluido (fecha ${String(r.fecha || '').slice(0, 10)}).`
          : `${r.error}${r.serie !== undefined ? ` (${r.serie}/${r.numero})` : ''}.`;
        return ok({ content: [{ type: 'text', text: texto }], structuredContent: r, isError: !r.ok });
      } catch (e) {
        return ok({ content: [{ type: 'text', text: 'No se pudo consultar FactuSOL ahora mismo.' }], isError: true });
      }
    }
    default:
      return esNotificacion ? null : err(-32601, 'Método no disponible');
  }
}

function ejercicioActual() {
  return ahoraMadrid().fecha.slice(0, 4);
}

/* ───────────────────────── API Delsol ───────────────────────── */

async function autenticar(env) {
  const body = {
    codigoFabricante: Number(env.DELSOL_FABRICANTE),
    codigoCliente: Number(env.DELSOL_CLIENTE),
    baseDatosCliente: env.DELSOL_BASEDATOS,
    password: btoa(env.DELSOL_PASSWORD), // la API exige la contraseña en BASE64
  };
  const res = await fetch(DELSOL_BASE + EP.login, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Login Delsol falló (HTTP ${res.status}): ${await res.text()}`);
  const j = await res.json();
  const token = j?.resultado?.token || j?.resultado || j?.token;
  if (!token || typeof token !== 'string') {
    throw new Error('Login Delsol no devolvió token. Respuesta: ' + JSON.stringify(j).slice(0, 300));
  }
  return token;
}

async function llamadaApi(env, token, endpoint, payload) {
  const res = await fetch(DELSOL_BASE + endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(payload),
  });
  const texto = await res.text();
  let j;
  try { j = JSON.parse(texto); } catch { throw new Error(`${endpoint} devolvió respuesta no-JSON (HTTP ${res.status}): ${texto.slice(0, 300)}`); }
  if (!res.ok || (j.respuesta && String(j.respuesta).toUpperCase() !== 'OK')) {
    throw new Error(`${endpoint} falló (HTTP ${res.status}): ${JSON.stringify(j).slice(0, 400)}`);
  }
  return j;
}

/** SELECT vía LanzarConsulta. Devuelve array de filas como objetos {COLUMNA: dato}. */
async function consulta(env, token, sql) {
  const j = await llamadaApi(env, token, EP.consulta, { ejercicio: ejercicioActual(), consulta: sql });
  return filas(j);
}

async function consultaEjercicio(env, token, sql, ejercicio) {
  const j = await llamadaApi(env, token, EP.consulta, { ejercicio, consulta: sql });
  return filas(j);
}

async function consultaSegura(env, token, sql) {
  try { return await consulta(env, token, sql); }
  catch (e) { return { error: String(e.message || e) }; }
}

/** Convierte resultado [[{columna,dato},...],...] en [{COL:dato,...},...] */
function filas(j) {
  const lista = Array.isArray(j?.resultado) ? j.resultado : [];
  return lista.map((reg) => {
    const fila = {};
    for (const c of reg || []) fila[String(c.columna).toUpperCase()] = c.dato;
    return fila;
  });
}

/** INSERT vía EscribirRegistro. campos = objeto {COLUMNA: valor}. */
async function insertar(env, token, tabla, campos) {
  const registro = Object.entries(campos)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([columna, dato]) => ({ columna, dato: String(dato) }));
  return llamadaApi(env, token, EP.escribir, { ejercicio: ejercicioActual(), tabla, registro });
}

/** Intenta insertar con varios juegos de columnas, del más completo al mínimo. */
async function insertarConAlternativas(env, token, tabla, versiones) {
  let ultimoError;
  for (let i = 0; i < versiones.length; i++) {
    try {
      await insertar(env, token, tabla, versiones[i]);
      return i; // nivel usado (0 = completo)
    } catch (e) { ultimoError = e; }
  }
  throw new Error(`No se pudo insertar en ${tabla}: ${ultimoError?.message || ultimoError}`);
}

/* ───────────────────────── Lógica de negocio ───────────────────────── */

async function grabarPresupuesto(env, datos) {
  const serie = SERIES[datos?.origen];
  if (!serie) throw new Error(`Origen desconocido: "${datos?.origen}" (esperado: puertas | tarifas)`);
  if (!Array.isArray(datos.lineas) || datos.lineas.length === 0) throw new Error('El presupuesto no tiene líneas');
  const cli = datos.cliente || {};
  if (!cli.nombre) throw new Error('Falta el nombre del cliente');

  const token = await autenticar(env);

  const cliente = await localizarOCrearCliente(env, token, cli);
  const numero = await siguienteNumero(env, token, serie);
  await crearPresupuesto(env, token, { serie, numero, cliente, datos });

  return {
    serie,
    numero,
    numeroFormateado: `${serie}/${numero}`,
    cliente: { codigo: cliente.codigo, creado: cliente.creado },
  };
}

const soloDigitos = (s) => String(s || '').replace(/\D/g, '');
const normNombre = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

async function localizarOCrearCliente(env, token, cli) {
  // Cargamos código, nombres y teléfono de todos los clientes y comparamos en
  // JS: evita depender de funciones SQL y de cómo esté formateado el teléfono.
  const lista = await consulta(env, token, 'SELECT CODCLI, NOFCLI, NOCCLI, TELCLI, MOVCLI FROM F_CLI');

  const tel = soloDigitos(cli.telefono);
  if (tel.length >= 9) {
    const t9 = tel.slice(-9); // últimos 9 dígitos (sin prefijo país)
    for (const f of lista) {
      for (const campo of [f.TELCLI, f.MOVCLI]) {
        const d = soloDigitos(campo);
        if (d.length >= 9 && d.slice(-9) === t9) {
          return { codigo: Number(f.CODCLI), nombre: f.NOFCLI || f.NOCCLI, creado: false };
        }
      }
    }
  }

  const nom = normNombre(cli.nombre);
  for (const f of lista) {
    if (normNombre(f.NOFCLI) === nom || normNombre(f.NOCCLI) === nom) {
      return { codigo: Number(f.CODCLI), nombre: f.NOFCLI || f.NOCCLI, creado: false };
    }
  }

  // No existe → alta con el siguiente código libre
  let maxCod = 0;
  for (const f of lista) { const n = Number(f.CODCLI); if (n > maxCod) maxCod = n; }
  const codigo = maxCod + 1;
  const { fecha } = ahoraMadrid();

  await insertarConAlternativas(env, token, 'F_CLI', [
    {
      CODCLI: codigo, CCOCLI: codigo, NOFCLI: cli.nombre, NOCCLI: cli.nombre,
      DOMCLI: cli.direccion || '', TELCLI: cli.telefono || '', EMACLI: cli.email || '',
      FALCLI: `${fecha}T00:00:00`, PAICLI: '724', ATVCLI: 1,
    },
    {
      CODCLI: codigo, NOFCLI: cli.nombre, NOCCLI: cli.nombre,
      DOMCLI: cli.direccion || '', TELCLI: cli.telefono || '', EMACLI: cli.email || '',
    },
    { CODCLI: codigo, NOFCLI: cli.nombre },
  ]);
  return { codigo, nombre: cli.nombre, creado: true };
}

async function siguienteNumero(env, token, serie) {
  // La numeración observada lleva prefijo de año: 260116 = año 26, nº 0116.
  // Tomamos MAX de la serie y garantizamos que al cambiar de año se
  // arranca en YY0001.
  let filasMax;
  try {
    filasMax = await consulta(env, token, `SELECT MAX(CODPRE) AS MAXNUM FROM F_PRE WHERE TIPPRE = ${serie}`);
  } catch {
    filasMax = await consulta(env, token, `SELECT MAX(CODPRE) AS MAXNUM FROM F_PRE WHERE TIPPRE = '${serie}'`);
  }
  const max = Number(filasMax?.[0]?.MAXNUM) || 0;
  const yy = Number(ejercicioActual().slice(2));
  return Math.max(max + 1, yy * 10000 + 1);
}

async function crearPresupuesto(env, token, { serie, numero, cliente, datos }) {
  const { fecha, hora } = ahoraMadrid();

  // Totales calculados a partir de las líneas (precios sin IVA)
  let base = 0;
  for (const l of datos.lineas) base += (Number(l.precioBase) || 0) * (Number(l.cantidad) || 1);
  base = redondear(base);
  const cuota = redondear(base * IVA_PCT_DEFECTO / 100);
  const total = redondear(base + cuota);
  const notas = String(datos.notas || '').slice(0, 250);
  const cli = datos.cliente || {};

  // Cabecera — columnas verificadas con /diag; de más completa a mínima
  const nivelCabecera = await insertarConAlternativas(env, token, 'F_PRE', [
    {
      TIPPRE: serie, CODPRE: numero, FECPRE: `${fecha}T00:00:00`,
      HORPRE: `1900-01-01T${hora}`,
      CLIPRE: cliente.codigo, CNOPRE: cliente.nombre,
      CDOPRE: cli.direccion || '', TELPRE: cli.telefono || '',
      ALMPRE: 'GEN',
      NET1PRE: base, BAS1PRE: base,
      PIVA1PRE: IVA_PCT_DEFECTO, PIVA2PRE: 10, PIVA3PRE: 4,
      IIVA1PRE: cuota, TOTPRE: total,
      ESTPRE: 0, OB1PRE: notas,
    },
    {
      TIPPRE: serie, CODPRE: numero, FECPRE: `${fecha}T00:00:00`,
      CLIPRE: cliente.codigo, CNOPRE: cliente.nombre,
      BAS1PRE: base, PIVA1PRE: IVA_PCT_DEFECTO, IIVA1PRE: cuota, TOTPRE: total, ESTPRE: 0,
    },
    { TIPPRE: serie, CODPRE: numero, FECPRE: `${fecha}T00:00:00`, CLIPRE: cliente.codigo },
  ]);

  // Líneas — tabla F_LPS, verificada con /diag contra la base real.
  // El IVA va solo en cabecera: las líneas llevan precio sin IVA e IVALPS=0.
  let nivelLineas = 0;
  for (let i = 0; i < datos.lineas.length; i++) {
    const l = datos.lineas[i];
    const cant = Number(l.cantidad) || 1;
    const precio = redondear(l.precioBase);
    const totLinea = redondear(precio * cant);
    const desc = String(l.descripcion || '').slice(0, 250);
    nivelLineas = Math.max(nivelLineas, await insertarConAlternativas(env, token, 'F_LPS', [
      { TIPLPS: serie, CODLPS: numero, POSLPS: i + 1, ARTLPS: l.codigo || '', DESLPS: desc, CANLPS: cant, DT1LPS: 0, DT2LPS: 0, DT3LPS: 0, PRELPS: precio, TOTLPS: totLinea, IVALPS: 0 },
      { TIPLPS: serie, CODLPS: numero, POSLPS: i + 1, ARTLPS: l.codigo || '', DESLPS: desc, CANLPS: cant, PRELPS: precio, TOTLPS: totLinea },
      { TIPLPS: serie, CODLPS: numero, POSLPS: i + 1, DESLPS: desc, CANLPS: cant, PRELPS: precio },
    ]));
  }

  return { nivelCabecera, nivelLineas };
}

function redondear(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}
