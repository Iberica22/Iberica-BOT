// ============================================================
// Capa de mensajería: Woztell o Meta (WhatsApp Cloud API) por número
// ============================================================
// Marta sigue hablando en «idioma Woztell» (channelId, memberId y la lista
// response de sendResponses). Esta capa decide, número a número, si el envío
// sale por Woztell (como siempre) o directamente por Meta, y traduce los
// webhooks de Meta al formato de Woztell para que el resto de Marta no note
// la diferencia.
//
// Para pasar un número a Meta (y volver atrás) basta con una variable:
//   MENSAJERIA_674=meta   → el 674 sale y entra por Meta
//   (sin la variable, o con «woztell») → todo sigue por Woztell
// Hacen falta además META_TOKEN y el phone_number_id del número
// (META_PHONE_ID_CAMPANAS, META_PHONE_ID_SOPORTE…). Las claves viven solo
// en Railway.
//
// El «canal» de cada número sigue siendo su ID de canal de Woztell: así
// funcionan sin tocar CANALES_AGENTES, campañas, pausas, avisos, etc. En Meta
// el «memberId» es directamente el teléfono del cliente.

const crypto = require("crypto");

const NUMEROS = [
  { clave: "674", nombre: "674 09 66 10 (campañas)", canal: process.env.CAMP_CHANNEL_ID || "6ae487f5a31d9ed1c2354113",
    interruptor: "MENSAJERIA_674", varPhoneId: "META_PHONE_ID_CAMPANAS", waba: process.env.META_WABA_ID_674 || "2331682640912866" },
  { clave: "661", nombre: "661 66 59 29 (soporte)", canal: "69fda40ba6876fcf26d5407f",
    interruptor: "MENSAJERIA_661", varPhoneId: "META_PHONE_ID_SOPORTE", waba: process.env.META_WABA_ID_661 || "1492960749236468" },
  // Números del equipo (coexistencia: app del móvil + API). La cuenta del 670
  // está en el negocio «Iberica Seguridad», no en Ibérica Security & Service.
  { clave: "noe", nombre: "670 71 02 02 (Noe)", canal: "69af0932bd6b88aaf5da3887",
    interruptor: "MENSAJERIA_NOE", varPhoneId: "META_PHONE_ID_NOE", waba: process.env.META_WABA_ID_NOE || "461535437042546" },
  { clave: "mari", nombre: "674 16 38 17 (Mari)", canal: "69a6981752ac843492cb9ed5",
    interruptor: "MENSAJERIA_MARI", varPhoneId: "META_PHONE_ID_MARI", waba: process.env.META_WABA_ID_MARI || "1516798716276461" },
  { clave: "jose", nombre: "674 16 38 18 (José)", canal: "69af0e9ee1c709083b065b8a",
    interruptor: "MENSAJERIA_JOSE", varPhoneId: "META_PHONE_ID_JOSE", waba: process.env.META_WABA_ID_JOSE || "897741630854606" },
  { clave: "isabel", nombre: "664 65 82 54 (Isabel)", canal: "69bd11ce7614bf4b4d6f2d3c",
    interruptor: "MENSAJERIA_ISABEL", varPhoneId: "META_PHONE_ID_ISABEL", waba: process.env.META_WABA_ID_ISABEL || "542790878908274" },
  { clave: "nieves", nombre: "663 30 34 61 (Nieves)", canal: "69c3a0276c369daa9f0bbf81",
    interruptor: "MENSAJERIA_NIEVES", varPhoneId: "META_PHONE_ID_NIEVES", waba: process.env.META_WABA_ID_NIEVES || "1223220486095146" },
];

const versionGraph = () => process.env.META_GRAPH_VERSION || "v23.0";
const urlGraph = (ruta) => `https://graph.facebook.com/${versionGraph()}/${ruta}`;

// ── Configuración (se lee en cada llamada: cambiar la variable en Railway
// y redesplegar basta para pasar un número o volver a Woztell) ─────────
function numeroPorCanal(canal) {
  return NUMEROS.find((n) => n.canal === String(canal || ""));
}
function numeroPorPhoneId(phoneId) {
  return NUMEROS.find((n) => process.env[n.varPhoneId] && process.env[n.varPhoneId] === String(phoneId || ""));
}
function esMeta(canal) {
  const n = numeroPorCanal(canal);
  if (!n) return false;
  return String(process.env[n.interruptor] || "woztell").toLowerCase() === "meta" &&
    !!process.env[n.varPhoneId] && !!process.env.META_TOKEN;
}
function estado() {
  return NUMEROS.map((n) => ({
    numero: n.nombre,
    canal: n.canal,
    proveedor: esMeta(n.canal) ? "meta" : "woztell",
    interruptor: `${n.interruptor}=${process.env[n.interruptor] || "(sin poner)"}`,
    phoneIdConfigurado: !!process.env[n.varPhoneId],
  })).concat([{
    metaToken: !!process.env.META_TOKEN,
    metaAppSecret: !!process.env.META_APP_SECRET,
    metaVerifyToken: !!process.env.META_VERIFY_TOKEN,
    versionGraph: versionGraph(),
  }]);
}

// ── Envío ───────────────────────────────────────────────────
const soloDigitos = (s) => String(s || "").replace(/\D/g, "");

// Traduce un elemento de la lista response de Woztell al mensaje de Meta
function aMensajeMeta(r) {
  const tipo = String(r?.type || "").toUpperCase();
  if (tipo === "TEXT") return { type: "text", text: { body: String(r.text || ""), preview_url: true } };
  if (tipo === "TEMPLATE") {
    const t = { name: r.elementName, language: { code: r.languageCode || "es" } };
    if (Array.isArray(r.components) && r.components.length) t.components = r.components;
    return { type: "template", template: t };
  }
  return null;
}

// Mismo contrato que axios.post(sendResponses): devuelve { status, data } con
// la forma de Woztell ({ ok, sendResult: { result: [...] } }).
// opciones.telefono: teléfono del destinatario, por si el memberId guardado
// es todavía uno de Woztell (chat anterior al cambio).
async function enviarPorMeta(body, opciones = {}) {
  const n = numeroPorCanal(body.channelId);
  const phoneId = process.env[n.varPhoneId];
  const destino = /^\d{8,15}$/.test(String(body.memberId || "")) ? String(body.memberId) : soloDigitos(opciones.telefono);
  const result = [];
  if (!destino) {
    result.push({ ok: 0, error: { message: "sin teléfono de destino para Meta", memberId: body.memberId } });
    return { status: 200, data: { ok: 0, proveedor: "meta", sendResult: { result } } };
  }
  for (const r of body.response || []) {
    const msg = aMensajeMeta(r);
    if (!msg) { result.push({ ok: 0, error: { message: `tipo ${r?.type} no soportado en Meta` } }); continue; }
    try {
      const res = await axiosRef.post(urlGraph(`${phoneId}/messages`),
        { messaging_product: "whatsapp", recipient_type: "individual", to: destino, ...msg },
        { headers: { Authorization: `Bearer ${process.env.META_TOKEN}` }, timeout: 20000 });
      const id = res.data?.messages?.[0]?.id || null;
      result.push({ ok: 1, messageEvent: { messageId: id }, result: { messages: [{ id }] } });
    } catch (e) {
      const err = e.response?.data?.error || { message: e.message };
      // El código de Meta (p. ej. 132001 = plantilla inexistente) va dentro
      // del texto, que es donde lo busca enviarPlantillaConRespaldo.
      result.push({ ok: 0, error: { code: err.code, message: err.message, details: err.error_data?.details, fbtrace_id: err.fbtrace_id } });
      console.error(`[Meta] ❌ Envío a ${destino} (${n.clave}) rechazado:`, JSON.stringify(err).slice(0, 300));
    }
  }
  return { status: 200, data: { ok: result.length && result.every((x) => x.ok === 1) ? 1 : (result.some((x) => x.ok === 1) ? 1 : 0), proveedor: "meta", sendResult: { result } } };
}

async function enviarPorWoztell(body) {
  return axiosRef.post(`https://bot.api.woztell.com/sendResponses?accessToken=${process.env.WOZTELL_TOKEN}`, body);
}

// Punto único de envío: sustituye a axios.post(sendResponses)
// Registro en memoria de lo que pasa con Meta (llegadas y envíos), para
// ver en /admin/api/mensajeria/registro dónde se corta algo. Sin claves.
const registro = [];
function anotar(tipo, datos) {
  registro.unshift({ ts: new Date().toISOString(), tipo, ...datos });
  if (registro.length > 60) registro.pop();
}

async function enviarRespuestas(body, opciones = {}) {
  if (!esMeta(body?.channelId)) return enviarPorWoztell(body);
  const destino = soloDigitos(opciones.telefono || body?.memberId).slice(-4);
  const tipos = (body?.response || []).map((r) => r?.type).join(",");
  try {
    const r = await enviarPorMeta(body, opciones);
    anotar("envio", { canal: body?.channelId, destino: `…${destino}`, tipos, ok: !!r?.data?.ok, error: r?.data?.ok ? undefined : (r?.data?.sendResult?.result?.[0]?.error || r?.data) });
    return r;
  } catch (e) {
    anotar("envio", { canal: body?.channelId, destino: `…${destino}`, tipos, ok: false, error: e.response?.data?.error || e.message });
    throw e;
  }
}

// Las dos funciones «de alto nivel», iguales para los dos proveedores
async function enviarTexto(canal, memberId, texto, telefono) {
  return enviarRespuestas({ channelId: canal, memberId, response: [{ type: "TEXT", text: texto }] }, { telefono });
}
async function enviarPlantilla(canal, memberId, nombre, parametros = [], idioma = "es", telefono) {
  const components = parametros.length ? [{ type: "body", parameters: parametros.map((t) => ({ type: "text", text: String(t) })) }] : [];
  return enviarRespuestas({ channelId: canal, memberId,
    response: [{ type: "TEMPLATE", elementName: nombre, languageCode: idioma, components }] }, { telefono });
}

// ── Recepción (webhook de Meta) ─────────────────────────────
// GET de verificación al configurar el webhook en Meta
function verificarSuscripcion(query) {
  const ok = query?.["hub.mode"] === "subscribe" && process.env.META_VERIFY_TOKEN &&
    query?.["hub.verify_token"] === process.env.META_VERIFY_TOKEN;
  return ok ? String(query["hub.challenge"] || "") : null;
}

// Firma X-Hub-Signature-256 = HMAC-SHA256 del cuerpo crudo con el app secret
function firmaValida(cuerpoCrudo, cabecera) {
  const secreto = process.env.META_APP_SECRET;
  if (!secreto || !cuerpoCrudo || !cabecera) return false;
  const esperada = "sha256=" + crypto.createHmac("sha256", secreto).update(cuerpoCrudo).digest("hex");
  const a = Buffer.from(esperada), b = Buffer.from(String(cabecera));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const TIPOS_MEDIA = { image: "IMAGE", document: "DOCUMENT", video: "MEDIA", audio: "MEDIA", sticker: "MEDIA" };

// Un mensaje de Meta → evento con la forma del webhook de Woztell
function mensajeAEvento(m, canal, contacto, eventType = "INBOUND") {
  const cliente = eventType === "INBOUND" ? m.from : m.to;
  const ev = { eventType, from: cliente, member: cliente, channel: canal, proveedor: "meta",
    messageId: m.id, data: { messageId: m.id, nombrePerfil: contacto?.profile?.name } };
  if (eventType !== "INBOUND") ev.to = cliente;
  if (m.referral) ev.data.referral = m.referral;
  const tipo = m.type;
  if (tipo === "text") { ev.type = "TEXT"; ev.data.text = m.text?.body || ""; }
  else if (TIPOS_MEDIA[tipo]) {
    ev.type = TIPOS_MEDIA[tipo];
    const media = m[tipo] || {};
    ev.data.mediaId = media.id; ev.data.mimeType = media.mime_type;
    if (media.caption) ev.data.caption = media.caption;
    if (media.filename) ev.data.title = media.filename;
  }
  else if (tipo === "button") { ev.type = "BUTTON"; ev.data.text = m.button?.text; ev.data.payload = m.button?.payload; }
  else if (tipo === "interactive") { ev.type = "INTERACTIVE"; ev.data.interactive = m.interactive;
    ev.data.text = m.interactive?.button_reply?.title || m.interactive?.list_reply?.title; }
  else { ev.type = String(tipo || "desconocido").toUpperCase(); ev.data.original = m; }
  return ev;
}

// Payload completo de Meta → lista de eventos en formato Woztell
function eventosDesdeMeta(payload) {
  const eventos = [];
  for (const entry of payload?.entry || []) {
    for (const ch of entry.changes || []) {
      const v = ch.value || {};
      const n = numeroPorPhoneId(v.metadata?.phone_number_id);
      if (!n) { eventos.push({ desconocido: true, phoneId: v.metadata?.phone_number_id, campo: ch.field }); continue; }
      const contactos = v.contacts || [];
      if (ch.field === "messages") {
        for (const m of v.messages || []) {
          eventos.push(mensajeAEvento(m, n.canal, contactos.find((c) => c.wa_id === m.from) || contactos[0]));
        }
        for (const s of v.statuses || []) {
          eventos.push({ eventType: "INBOUND", type: String(s.status || "").toUpperCase(), proveedor: "meta",
            from: s.recipient_id, channel: n.canal, messageId: s.id,
            data: { messageId: s.id, errors: s.errors, pricing: s.pricing } });
        }
      } else if (ch.field === "smb_message_echoes") {
        // Coexistencia: lo que una persona escribe desde la app del móvil
        for (const m of v.message_echoes || []) eventos.push(mensajeAEvento(m, n.canal, null, "OUTBOUND"));
      } else {
        eventos.push({ ignorado: true, campo: ch.field, canal: n.canal });
      }
    }
  }
  return eventos;
}

// Descarga de un archivo recibido por Meta (fotos de la puerta, etc.)
async function descargarMedia(mediaId) {
  const info = await axiosRef.get(urlGraph(mediaId), { headers: { Authorization: `Bearer ${process.env.META_TOKEN}` }, timeout: 15000 });
  const bin = await axiosRef.get(info.data.url, { headers: { Authorization: `Bearer ${process.env.META_TOKEN}` },
    responseType: "arraybuffer", timeout: 30000 });
  return { datos: Buffer.from(bin.data), mimeType: info.data.mime_type };
}

// Conecta (o vuelve a conectar) un número a la Cloud API. Hace falta el PIN
// de 6 cifras de la verificación en dos pasos (variable META_PIN_<clave>).
// Los números del equipo viven a la vez en la app del móvil (coexistencia).
// Registrarlos o verificarlos como si fueran solo de API podría echar a la
// persona de su WhatsApp, así que aquí no se permite.
const SOLO_API = ["674", "661"];
async function exigirSoloApi(clave) {
  if (!SOLO_API.includes(clave)) throw new Error(`el número ${clave} se usa en la app del móvil: no se registra ni se verifica desde aquí`);
  // El 674 y el 661 salen en WhatsApp Manager como números de la app del móvil.
  // Registrarlos así puede dejar ese móvil sin WhatsApp: se pregunta antes a
  // Meta y, si dice que sí o no contesta claro, no se sigue.
  const n = NUMEROS.find((x) => x.clave === clave), phoneId = process.env[n.varPhoneId];
  if (!phoneId || !process.env.META_TOKEN) throw new Error(`falta ${n.varPhoneId} o META_TOKEN`);
  const r = await axiosRef.get(urlGraph(phoneId), { params: { fields: "is_on_biz_app" }, headers: { Authorization: `Bearer ${process.env.META_TOKEN}` }, timeout: 15000 })
    .catch((e) => { throw new Error(`no se ha podido comprobar si el ${clave} está en la app del móvil: ${e.response?.data?.error?.message || e.message}`); });
  if (r.data?.is_on_biz_app !== false) throw new Error(`Meta no confirma que el ${clave} esté fuera de la app del móvil: no se registra (is_on_biz_app: ${r.data?.is_on_biz_app})`);
}

async function registrarNumero(clave) {
  await exigirSoloApi(clave);
  const n = NUMEROS.find((x) => x.clave === clave);
  if (!n) throw new Error(`número ${clave} desconocido`);
  const phoneId = process.env[n.varPhoneId];
  const pin = process.env[`META_PIN_${clave}`];
  if (!phoneId || !pin || !process.env.META_TOKEN) throw new Error(`faltan ${n.varPhoneId}, META_PIN_${clave} o META_TOKEN`);
  const res = await axiosRef.post(urlGraph(`${phoneId}/register`), { messaging_product: "whatsapp", pin },
    { headers: { Authorization: `Bearer ${process.env.META_TOKEN}` }, timeout: 20000 });
  return res.data;
}

// Verificación del número con un código de Meta (SMS o llamada al propio
// número). Hace falta cuando Meta dice code_verification_status NOT_VERIFIED,
// antes de registrar el número.
async function pedirCodigo(clave, metodo = "SMS") {
  await exigirSoloApi(clave);
  const n = NUMEROS.find((x) => x.clave === clave);
  const phoneId = n && process.env[n.varPhoneId];
  if (!phoneId || !process.env.META_TOKEN) throw new Error(`falta ${n ? n.varPhoneId : "número"} o META_TOKEN`);
  const res = await axiosRef.post(urlGraph(`${phoneId}/request_code`),
    { code_method: String(metodo).toUpperCase() === "VOICE" ? "VOICE" : "SMS", language: "es" },
    { headers: { Authorization: `Bearer ${process.env.META_TOKEN}` }, timeout: 20000 });
  return res.data;
}
async function verificarCodigo(clave, codigo) {
  await exigirSoloApi(clave);
  const n = NUMEROS.find((x) => x.clave === clave);
  const phoneId = n && process.env[n.varPhoneId];
  if (!phoneId || !process.env.META_TOKEN) throw new Error(`falta ${n ? n.varPhoneId : "número"} o META_TOKEN`);
  const res = await axiosRef.post(urlGraph(`${phoneId}/verify_code`), { code: String(codigo || "").replace(/\D/g, "") },
    { headers: { Authorization: `Bearer ${process.env.META_TOKEN}` }, timeout: 20000 });
  return res.data;
}

// Suscribe nuestra app a la cuenta de WhatsApp del número: sin esto, Meta no
// manda los mensajes de ese número a /webhook/meta.
// urlWebhook: dirección propia SOLO para esta cuenta de WhatsApp («override»).
// Así no se toca el webhook general de la app (hoy apunta a un n8n) y el
// resto de cuentas siguen igual. Meta la verifica con META_VERIFY_TOKEN.
async function suscribirApp(clave, urlWebhook) {
  const n = NUMEROS.find((x) => x.clave === clave);
  if (!n || !process.env.META_TOKEN) throw new Error(`número ${clave} desconocido o falta META_TOKEN`);
  const h = { headers: { Authorization: `Bearer ${process.env.META_TOKEN}` }, timeout: 20000 };
  const cuerpo = urlWebhook ? { override_callback_uri: urlWebhook, verify_token: process.env.META_VERIFY_TOKEN } : {};
  if (urlWebhook && !process.env.META_VERIFY_TOKEN) throw new Error("falta META_VERIFY_TOKEN");
  const res = await axiosRef.post(urlGraph(`${n.waba}/subscribed_apps`), cuerpo, h);
  const lista = await axiosRef.get(urlGraph(`${n.waba}/subscribed_apps`), h).then((r) => r.data).catch(() => null);
  return { suscrito: res.data, webhook: urlWebhook || "el general de la app", appsSuscritas: lista };
}

// Datos del número en Meta (estado, calidad, nombre verificado)
async function infoNumero(clave) {
  const n = NUMEROS.find((x) => x.clave === clave);
  if (!n || !process.env[n.varPhoneId] || !process.env.META_TOKEN) return { error: "sin configurar" };
  const res = await axiosRef.get(urlGraph(process.env[n.varPhoneId]), {
    params: { fields: "display_phone_number,verified_name,status,quality_rating,code_verification_status,name_status,platform_type,throughput" },
    headers: { Authorization: `Bearer ${process.env.META_TOKEN}` }, timeout: 15000 });
  return res.data;
}

// Todo lo que hay que saber antes de dar de alta un número. No enseña claves.
async function estadoAlta(clave) {
  const n = NUMEROS.find((x) => x.clave === clave);
  if (!n) throw new Error(`número ${clave} desconocido`);
  const faltan = [n.varPhoneId, `META_PIN_${clave}`, "META_TOKEN", "META_APP_SECRET", "META_VERIFY_TOKEN"].filter((v) => !process.env[v]);
  const out = { numero: n.nombre, faltan, proveedor: esMeta(n.canal) ? "meta" : "woztell" };
  if (!process.env[n.varPhoneId] || !process.env.META_TOKEN) return out;
  const mirar = (fields) => axiosRef.get(urlGraph(process.env[n.varPhoneId]), { params: { fields }, headers: { Authorization: `Bearer ${process.env.META_TOKEN}` }, timeout: 15000 }).then((r) => r.data);
  const fallo = (e) => ({ error: e.response?.data?.error?.message || e.message });
  const [info, movil] = await Promise.all([infoNumero(clave).catch(fallo), mirar("is_on_biz_app").catch(fallo)]);
  return { ...out, meta: info, enMovil: typeof movil.is_on_biz_app === "boolean" ? movil.is_on_biz_app : null, errorMovil: movil.error };
}

// Diagnóstico de permisos: qué ve el token sobre la cuenta de un número y en
// qué llamada exacta falla. Nunca devuelve el token ni el secreto.
async function diagnostico(clave) {
  const n = NUMEROS.find((x) => x.clave === clave);
  if (!n) throw new Error(`número ${clave} desconocido`);
  if (!process.env.META_TOKEN) throw new Error("falta META_TOKEN");
  const h = { headers: { Authorization: `Bearer ${process.env.META_TOKEN}` }, timeout: 15000 };
  const err = (e) => {
    const x = e.response?.data?.error;
    return x ? { error: { codigo: x.code, subcodigo: x.error_subcode, tipo: x.type, mensaje: x.message, mensajeUsuario: x.error_user_msg } }
      : { error: { mensaje: e.message } };
  };
  const paso = (ruta, params) => axiosRef.get(urlGraph(ruta), { ...h, params }).then((r) => ({ ok: true, datos: r.data })).catch((e) => ({ ok: false, ...err(e) }));
  const out = { numero: n.nombre, waba: n.waba, phoneId: process.env[n.varPhoneId] || null };

  // 1) El token: tipo, app, caducidad, permisos y a qué cuentas llega cada permiso
  const appId = process.env.META_APP_ID || "1631381287990317";
  if (process.env.META_APP_SECRET) {
    const t = await axiosRef.get(urlGraph("debug_token"), { params: { input_token: process.env.META_TOKEN, access_token: `${appId}|${process.env.META_APP_SECRET}` }, timeout: 15000 })
      .then((r) => r.data?.data || {}).catch((e) => err(e));
    if (t.error) out.token = t;
    else {
      const granular = (t.granular_scopes || []).map((g) => ({ permiso: g.scope, cuentas: g.target_ids || "todas" }));
      out.token = {
        valido: t.is_valid, tipo: t.type, app: t.application, appId: t.app_id,
        caduca: t.expires_at ? (t.expires_at === 0 ? "nunca" : new Date(t.expires_at * 1000).toISOString()) : "nunca",
        permisos: t.scopes, granular,
        llegaAEstaCuenta: granular.filter((g) => /whatsapp/.test(g.permiso)).map((g) => ({ permiso: g.permiso, incluyeEstaCuenta: g.cuentas === "todas" || g.cuentas.includes(n.waba) })),
      };
    }
  } else out.token = { aviso: "sin META_APP_SECRET no se puede inspeccionar el token" };

  // 2) Llamadas a la cuenta y al número, una a una
  out.cuenta = await paso(n.waba, { fields: "id,name,currency,account_review_status,owner_business_info,business_verification_status" });
  out.numeros = await paso(`${n.waba}/phone_numbers`, { fields: "id,display_phone_number,verified_name,status,platform_type,code_verification_status" });
  out.appsSuscritas = await paso(`${n.waba}/subscribed_apps`);
  out.plantillas = await paso(`${n.waba}/message_templates`, { fields: "name,status", limit: 3 });
  if (out.phoneId) out.telefono = await paso(out.phoneId, { fields: "display_phone_number,verified_name,status,platform_type,code_verification_status,quality_rating" });
  // is_on_biz_app = true → el número está también en la app del móvil (coexistencia)
  if (out.phoneId) out.coexistencia = await paso(out.phoneId, { fields: "is_on_biz_app,platform_type" });
  out.yo = await paso("me", { fields: "id,name" });
  // Qué campos manda Meta al webhook de la app (sin «messages» no llega nada)
  if (process.env.META_APP_SECRET) {
    out.webhookApp = await axiosRef.get(urlGraph(`${appId}/subscriptions`), { params: { access_token: `${appId}|${process.env.META_APP_SECRET}` }, timeout: 15000 })
      .then((r) => ({ ok: true, datos: (r.data?.data || []).map((x) => ({ objeto: x.object, activo: x.active, campos: (x.fields || []).map((f) => f.name) })) }))
      .catch((e) => ({ ok: false, ...err(e) }));
  }
  // De qué negocio es la app y el usuario del sistema (si no es el dueño de la
  // cuenta, enviar exige «acceso avanzado» a whatsapp_business_messaging)
  out.negocioDeLaApp = await paso(appId, { fields: "name,business" });
  out.negocioDelUsuario = await paso("me", { fields: "id,name,business" });
  out.permisosConcedidos = await paso("me/permissions");
  out.modoApp = await axiosRef.get(urlGraph(appId), { params: { fields: "name", access_token: `${appId}|${process.env.META_APP_SECRET}` }, timeout: 15000 })
    .then((r) => ({ ok: true, datos: r.data })).catch((e) => ({ ok: false, ...err(e) }));

  // 3) Lectura rápida
  const fallos = ["cuenta", "numeros", "appsSuscritas", "plantillas", "telefono"].filter((k) => out[k] && !out[k].ok);
  out.resumen = fallos.length ? `fallan: ${fallos.join(", ")}` : "el token llega a la cuenta y al número";
  return out;
}

// Envío de prueba por Meta aunque el número siga en Woztell (no cambia el
// interruptor): sirve para comprobar si Meta deja enviar sin tocar a los clientes.
// El 672 69 21 71 es de Karmabox: solo está aquí para el envío de prueba. No va
// en NUMEROS a propósito, para que Marta nunca lo atienda ni escriba desde él.
const PHONE_ID_672 = "1032615513264372";
async function pruebaDirecta(clave, tel, texto, otraApp = false) {
  const n = clave === "672" ? { clave } : NUMEROS.find((x) => x.clave === clave);
  const phoneId = clave === "672" ? PHONE_ID_672 : n && process.env[n.varPhoneId];
  // otraApp: el mismo envío con la clave de otra app de Meta (META_TOKEN_PRUEBA),
  // para saber si el fallo es de la app o del número. No se usa para nada más.
  const varToken = otraApp ? "META_TOKEN_PRUEBA" : "META_TOKEN", token = process.env[varToken];
  if (!phoneId || !token) throw new Error(`falta ${!n ? "número" : !phoneId ? n.varPhoneId : varToken}`);
  const h = { headers: { Authorization: `Bearer ${token}` }, timeout: 20000 };
  const app = await axiosRef.get(urlGraph("app"), h).then((r) => ({ id: r.data?.id, nombre: r.data?.name }))
    .catch((e) => ({ error: e.response?.data?.error?.message || e.message }));
  // Estado del número: si Meta no lo tiene registrado en la API, no puede enviar.
  // Campo a campo si falla el conjunto, para no perder los que sí contesta.
  const estadoNumero = {};
  const campos = ["display_phone_number", "verified_name", "status", "platform_type", "is_on_biz_app", "code_verification_status", "name_status", "account_mode", "health_status"];
  await Promise.all(campos.map((f) => axiosRef.get(urlGraph(phoneId), { ...h, params: { fields: f } })
    .then((r) => { estadoNumero[f] = r.data?.[f] ?? null; })
    .catch((e) => { estadoNumero[f] = `error: ${e.response?.data?.error?.message || e.message}`; })));
  let to = soloDigitos(tel); if (to.length === 9) to = `34${to}`;
  const destino = `${to.length} cifras, …${to.slice(-4)}`;
  try {
    const r = await axiosRef.post(urlGraph(`${phoneId}/messages`),
      { messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { body: texto || "Prueba de envío por Meta" } },
      h);
    anotar("prueba-directa", { numero: clave, app: app.nombre || app.id, destino: `…${to.slice(-4)}`, ok: true });
    return { ok: true, app, destino, estadoNumero, id: r.data?.messages?.[0]?.id };
  } catch (e) {
    const x = e.response?.data?.error || { message: e.message };
    anotar("prueba-directa", { numero: clave, app: app.nombre || app.id, destino: `…${to.slice(-4)}`, ok: false, error: { code: x.code, subcode: x.error_subcode, message: x.message } });
    return { ok: false, app, destino, estadoNumero, error: { codigo: x.code, subcodigo: x.error_subcode, mensaje: x.message, mensajeUsuario: x.error_user_msg, detalles: x.error_data?.details, fbtrace: x.fbtrace_id } };
  }
}

// Plantillas aprobadas de un número que la bandeja sabe rellenar: solo texto,
// con huecos numerados en el cuerpo ({{1}}, {{2}}…). Las de foto, documento o
// enlace variable se dejan fuera.
async function plantillasDe(canal) {
  const n = numeroPorCanal(canal);
  if (!n || !process.env.META_TOKEN) return [];
  const r = await axiosRef.get(urlGraph(`${n.waba}/message_templates`), {
    params: { fields: "name,status,language,category,components", limit: 200 },
    headers: { Authorization: `Bearer ${process.env.META_TOKEN}` }, timeout: 15000 });
  const salida = [];
  for (const t of r.data?.data || []) {
    if (t.status !== "APPROVED") continue;
    const partes = t.components || [];
    const cuerpo = partes.find((c) => c.type === "BODY")?.text || "";
    const resto = partes.filter((c) => c.type !== "BODY");
    if (!cuerpo || resto.some((c) => c.type === "HEADER" && c.format !== "TEXT")) continue;
    if (resto.some((c) => /\{\{/.test(JSON.stringify({ t: c.text, b: c.buttons?.map((b) => b.url) })))) continue;
    if (resto.some((c) => (c.buttons || []).some((b) => !["QUICK_REPLY", "URL", "PHONE_NUMBER"].includes(b.type)))) continue;
    const huecos = [...new Set((cuerpo.match(/\{\{[^}]*\}\}/g) || []).map((x) => x.replace(/[{}\s]/g, "")))];
    if (huecos.some((h, i) => !huecos.includes(String(i + 1)))) continue;
    salida.push({ nombre: t.name, idioma: t.language, categoria: t.category, cuerpo, huecos: huecos.length });
  }
  return salida.sort((a, b) => a.nombre.localeCompare(b.nombre));
}

let axiosRef = null;
module.exports = function crearMensajeria({ axios }) {
  axiosRef = axios;
  return { NUMEROS, esMeta, estado, enviarRespuestas, enviarTexto, enviarPlantilla,
    verificarSuscripcion, firmaValida, eventosDesdeMeta, descargarMedia, registrarNumero, pedirCodigo, verificarCodigo, suscribirApp, infoNumero, diagnostico, registro, anotar, pruebaDirecta, plantillasDe, estadoAlta };
};
// Para las pruebas
module.exports._internos = { aMensajeMeta, mensajeAEvento, eventosDesdeMeta, firmaValida, verificarSuscripcion, esMeta, numeroPorCanal };
