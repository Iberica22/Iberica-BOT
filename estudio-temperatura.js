// ============================================================
// Estudio: ¿qué señales de un chat predicen que el cliente acaba en trabajo?
// ============================================================
// Lee los chats de Woztell (números del equipo y 661) de los últimos N días,
// junta los mensajes de cada cliente, busca sus partes en Zoho y compara.
// Devuelve SOLO cifras agregadas (porcentajes por señal), sin nombres,
// teléfonos ni textos de clientes. Sirve para decidir qué es «caliente»,
// «templado» y «frío» en la cualificación de Marta.

const SENALES = {
  urgencia: { txt: "Urgencia (fuera de casa, llave rota, robo, «ahora»)",
    re: /(urgen|fuera de casa|no puedo entrar|me he quedado|quedado fuera|llave (rota|partida|dentro)|se ha (roto|partido)|robo|me han robado|forzad|ahora mismo|cuanto antes|lo antes posible)/ },
  pideFecha: { txt: "Pide fecha u hora («¿cuándo podéis?», «mañana», un día)",
    re: /(cuando (podeis|puedes|vendr|pasa)|que dia|a que hora|manana|hoy|esta semana|lunes|martes|miercoles|jueves|viernes|sabado|por la (manana|tarde)|disponib)/ },
  direccion: { txt: "Da la dirección", re: /(\bcalle\b|\bc\/|avda|avenida|\bplaza\b|\bpiso\b|\bportal\b|\bn[ºo°]\s?\d|\burbanizacion\b|\bbloque\b)/ },
  precio: { txt: "Pregunta precio o presupuesto", re: /(precio|cuanto (cuesta|vale|seria|sale|cobr)|presupuesto|\btarifa\b|cuanto me)/ },
  duda: { txt: "Duda o aplaza («lo pienso», «lo consulto», «caro»)",
    re: /(lo pienso|pensarlo|ya (te|os) (digo|aviso)|consultar|mi (marido|mujer|pareja|socio)|mas adelante|ahora no|\bcaro\b|demasiado|otro presupuesto|ya veremos)/ },
  soloInfo: { txt: "Solo pide información general", re: /(informacion|\binfo\b|que (servicios|haceis)|haceis\b|trabajais)/ },
  agradece: { txt: "Confirma o agradece («perfecto», «vale», «de acuerdo»)", re: /(perfecto|de acuerdo|\bvale\b|genial|estupendo|ok\b|adelante|hacedlo|me interesa)/ },
};

const normaliza = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const esMedia = (n) => {
  const tipo = String(n?.messageEvent?.type || n?.type || "").toLowerCase();
  const d = n?.messageEvent?.data || {};
  return /image|photo|video|document|file|media/.test(tipo) || !!d.url || !!d.image || !!d.attachment;
};

// Resultado del cliente en Zoho, a partir de sus partes cercanos al chat
function resultadoDeCasos(casos, desde, hasta) {
  const cerca = casos.filter((c) => {
    const t = new Date(c.Created_Time || 0).getTime();
    return t >= desde - 7 * 86400000 && t <= hasta + 60 * 86400000;
  });
  if (!cerca.length) return "sin_parte";
  const n = (s) => normaliza(s);
  const trabajo = cerca.some((c) => {
    const st = n(c.Status), sub = n(c.Subestado);
    if (sub.includes("anulad") || sub.includes("rechaz")) return false;
    return /cerrado|facturado|solucionado|acabado|resuelto|closed|material|taller|curso|asignad|planific/.test(st) || sub.includes("acept");
  });
  if (trabajo) return "trabajo";
  if (cerca.some((c) => n(c.Subestado).includes("rechaz") || n(c.Subestado).includes("anulad"))) return "rechazado";
  return "pendiente";
}

module.exports = function crearEstudio({ historialWoztell, autorChatWoztell, textoChatWoztell, graphqlWoztell, zohoGet, actividad, conversaciones, canales, nombresCanales, redisSet }) {
  const estado = { estado: "sin_lanzar", progreso: "", ts: null, error: null, resultado: null };

  // Teléfono del cliente a partir del member de Woztell
  const porMember = {};
  for (const [tel, a] of Object.entries(actividad || {})) if (a?.memberId) porMember[a.memberId] = tel;
  for (const [tel, c] of Object.entries(conversaciones || {})) if (c?.memberId) porMember[c.memberId] = tel;
  async function telefonoDe(channelId, memberId) {
    if (porMember[memberId]) return porMember[memberId];
    try {
      const d = await graphqlWoztell(`query m($id: ID) { apiViewer { member(_id: $id) { externalId } } }`, { id: memberId });
      const t = d?.apiViewer?.member?.externalId;
      if (t) { porMember[memberId] = t; return t; }
    } catch (_) { /* este Woztell no deja buscar por _id */ }
    return null;
  }
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));

  async function lanzar(dias = 120, maxClientes = 400) {
    estado.estado = "leyendo"; estado.error = null; estado.resultado = null;
    const desde = Date.now() - dias * 86400000;
    const clientes = {}; // "canal_member" -> { canal, memberId, msgs: [] }
    for (const canal of canales) {
      estado.progreso = `leyendo chats de ${nombresCanales[canal] || canal}`;
      let nodos = [];
      try { nodos = await historialWoztell(canal, { desde, hasta: Date.now(), max: 4000 }); }
      catch (e) { console.error("[Estudio]", nombresCanales[canal], e.message); continue; }
      for (const n of nodos) {
        const autor = autorChatWoztell(n);
        if (!autor || !n.memberId) continue;
        const k = `${canal}_${n.memberId}`;
        (clientes[k] = clientes[k] || { canal, memberId: n.memberId, msgs: [] })
          .msgs.push({ ts: Number(n.createdAt) || 0, autor, t: textoChatWoztell(n), media: esMedia(n) });
      }
    }
    // Solo chats en los que el cliente escribió de verdad
    const lista = Object.values(clientes).filter((c) => c.msgs.some((m) => m.autor === "cliente")).slice(0, maxClientes);
    estado.estado = "cruzando con Zoho";
    const filas = [];
    let i = 0, sinTelefono = 0, sinContacto = 0;
    for (const c of lista) {
      i++; estado.progreso = `cliente ${i} de ${lista.length}`;
      c.msgs.sort((a, b) => a.ts - b.ts);
      const delCliente = c.msgs.filter((m) => m.autor === "cliente");
      const texto = normaliza(delCliente.map((m) => m.t).join(" \n "));
      const tel = await telefonoDe(c.canal, c.memberId);
      if (!tel || !/^\d{9,15}$/.test(String(tel))) { sinTelefono++; continue; }
      let casos = [], contacto = null;
      try {
        const r = await zohoGet("Contacts/search", { phone: tel });
        contacto = r.data?.[0] || null;
        if (contacto) casos = (await zohoGet(`Contacts/${contacto.id}/Cases`, { per_page: 100 })).data || [];
      } catch (e) { if (!/204|no content/i.test(String(e.message))) console.error("[Estudio] Zoho:", e.message); }
      await espera(250); // no saturar Zoho
      if (!contacto) sinContacto++;
      const primero = delCliente[0].ts, ultimo = c.msgs[c.msgs.length - 1].ts;
      // Respuesta del cliente: minutos medios entre un mensaje nuestro y su contestación
      const respuestas = [];
      for (let j = 1; j < c.msgs.length; j++) {
        if (c.msgs[j].autor === "cliente" && c.msgs[j - 1].autor !== "cliente") respuestas.push((c.msgs[j].ts - c.msgs[j - 1].ts) / 60000);
      }
      const senales = {};
      for (const [k, s] of Object.entries(SENALES)) senales[k] = s.re.test(texto);
      senales.fotos = delCliente.some((m) => m.media);
      senales.yaCliente = casos.some((x) => new Date(x.Created_Time || 0).getTime() < primero - 7 * 86400000);
      senales.muchosMensajes = delCliente.length >= 5;
      senales.contestaRapido = respuestas.length > 0 && respuestas.sort((a, b) => a - b)[Math.floor(respuestas.length / 2)] <= 15;
      filas.push({ canal: nombresCanales[c.canal] || "?", senales, resultado: resultadoDeCasos(casos, primero, ultimo), mensajesCliente: delCliente.length });
    }

    // Tasa de «trabajo» con y sin cada señal
    const tasa = (arr) => (arr.length ? arr.filter((f) => f.resultado === "trabajo").length / arr.length : null);
    const base = tasa(filas);
    const nombres = { ...Object.fromEntries(Object.entries(SENALES).map(([k, s]) => [k, s.txt])),
      fotos: "Manda fotos", yaCliente: "Ya era cliente (parte anterior)", muchosMensajes: "Escribe 5 mensajes o más", contestaRapido: "Contesta en menos de 15 min" };
    const porSenal = Object.keys(nombres).map((k) => {
      const con = filas.filter((f) => f.senales[k]), sin = filas.filter((f) => !f.senales[k]);
      const tc = tasa(con), ts = tasa(sin);
      return { senal: nombres[k], clientesConSenal: con.length,
        acabanEnTrabajoConSenal: tc === null ? null : Math.round(tc * 100) + " %",
        acabanEnTrabajoSinSenal: ts === null ? null : Math.round(ts * 100) + " %",
        multiplica: tc === null ? null : ts ? Math.round((tc / ts) * 10) / 10 : (tc > 0 ? "sin la señal nadie acaba en trabajo" : null),
        orden: tc === null ? -1 : ts ? tc / ts : (tc > 0 ? 999 : 0),
        fiable: con.length >= 15 };
    }).sort((a, b) => b.orden - a.orden).map(({ orden, ...x }) => x);
    const reparto = {};
    for (const f of filas) reparto[f.resultado] = (reparto[f.resultado] || 0) + 1;
    const porCanal = {};
    for (const f of filas) {
      porCanal[f.canal] = porCanal[f.canal] || { clientes: 0, trabajo: 0 };
      porCanal[f.canal].clientes++; if (f.resultado === "trabajo") porCanal[f.canal].trabajo++;
    }
    estado.resultado = {
      dias, clientesAnalizados: filas.length, sinTelefono, sinContactoEnZoho: sinContacto,
      acabanEnTrabajo: base === null ? null : Math.round(base * 100) + " %",
      resultados: reparto, porCanal, porSenal,
      nota: "«multiplica» = cuántas veces más acaban en trabajo los clientes con esa señal que sin ella. Con menos de 15 clientes la cifra no es fiable.",
    };
    estado.estado = "hecho"; estado.ts = Date.now(); estado.progreso = "";
    try { await redisSet("iberica:estudioTemperatura", { ...estado.resultado, ts: estado.ts }); } catch (_) {}
    return estado.resultado;
  }

  return { estado, lanzar };
};
module.exports._internos = { SENALES, resultadoDeCasos, normaliza };
