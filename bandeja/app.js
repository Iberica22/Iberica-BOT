// Bandeja de la oficina. Todo el texto de clientes se pinta con textContent.
"use strict";
const $ = (id) => document.getElementById(id);
const S = { yo: null, canales: [], equipo: [], grupo: "todos", canal: "", lista: [], sel: null, conv: null, mensajes: [], modo: "responder", plantillas: {}, ficha: {}, cual: {}, borradores: {} };
const el = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto != null) e.textContent = texto; return e; };
const nuevoEnvio = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

async function api(ruta, cuerpo) {
  let r;
  try {
    r = await fetch(`/app/api/${ruta}`, cuerpo === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json", "X-Bandeja": "1" }, body: JSON.stringify(cuerpo) });
  } catch (_) { throw new Error("No hay conexión. Comprueba tu internet."); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && ruta !== "entrar") { mostrarAcceso(); throw new Error("Tu sesión ha caducado. Entra otra vez."); }
  if (!r.ok) throw new Error(d.error || "Algo ha fallado. Prueba otra vez.");
  return d;
}

// ── Acceso ──────────────────────────────────────────────────
let invitacion = (location.hash.match(/^#invitacion=([0-9a-f]{64})$/) || [])[1] || null;
if (invitacion) history.replaceState(null, "", "/app");
let fuente = null;
function mostrarAcceso() {
  if (fuente) { fuente.close(); fuente = null; }
  $("app").hidden = true; $("acceso").hidden = false;
  $("campoUsuario").hidden = !!invitacion; $("campoRepetir").hidden = !invitacion; $("usuario").required = !invitacion;
  $("clave").autocomplete = invitacion ? "new-password" : "current-password";
  $("tituloAcceso").textContent = invitacion ? "Elige tu contraseña" : "Bandeja de la oficina";
  $("textoAcceso").textContent = invitacion ? "Al menos 10 caracteres. Solo la sabrás tú." : "Entra con tu usuario.";
  $("botonAcceso").textContent = invitacion ? "Guardar y entrar" : "Entrar";
  $(invitacion ? "clave" : "usuario").focus();
}
$("formAcceso").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("errorAcceso").textContent = "";
  if (invitacion && $("clave").value !== $("clave2").value) { $("errorAcceso").textContent = "Las dos contraseñas no son iguales"; return; }
  $("botonAcceso").disabled = true;
  try {
    if (invitacion) await api("activar", { invitacion, clave: $("clave").value });
    else await api("entrar", { usuario: $("usuario").value, clave: $("clave").value });
    invitacion = null; $("clave").value = $("clave2").value = "";
    await arrancar();
  } catch (x) { $("errorAcceso").textContent = x.message; }
  $("botonAcceso").disabled = false;
});
$("salir").addEventListener("click", async () => { try { await api("salir", {}); } catch (_) {} location.reload(); });

// ── Lista ───────────────────────────────────────────────────
const ESTADO = { marta: ["Marta contesta", "marta"], persona: ["Lo lleva una persona", "persona"], oficina: ["Lo lleva la oficina", ""], baja: ["Baja", ""] };
const nombreDe = (c) => c.nombre || (c.instagram ? "Persona de Instagram" : telefonoBonito(c.telefono));
const telefonoBonito = (t) => String(t).replace(/^34(\d{3})(\d{3})(\d{3})$/, "+34 $1 $2 $3");
const dia = (d) => d.toLocaleDateString("sv");
function cuando(ts) {
  const d = new Date(ts), hoy = new Date(), ayer = new Date(hoy); ayer.setDate(hoy.getDate() - 1);
  if (dia(d) === dia(hoy)) return d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  if (dia(d) === dia(ayer)) return "Ayer";
  return d.toLocaleDateString("es-ES", { day: "numeric", month: "short" });
}
function chips(caja, opciones, elegido, alElegir) {
  caja.replaceChildren(...opciones.map(([id, texto]) => {
    const b = el("button", "", texto); b.type = "button"; b.setAttribute("aria-pressed", String(id === elegido));
    b.addEventListener("click", () => alElegir(id)); return b;
  }));
}
function pintarFiltros() {
  chips($("filtros"), [["todos", "Todos"], ["661", "661 Soporte"], ["674", "674 Campañas"], ["instagram", "Instagram"], ["equipo", "Equipo"]], S.grupo, (g) => { S.grupo = g; S.canal = ""; pintarFiltros(); cargarLista(); });
  $("personas").hidden = S.grupo !== "equipo";
  chips($("personas"), [["", "Todas"], ...S.canales.filter((c) => c.grupo === "equipo").map((c) => [c.id, c.nombre])], S.canal, (c) => { S.canal = c; pintarFiltros(); cargarLista(); });
}
let peticionLista = 0;
async function cargarLista() {
  const n = ++peticionLista;
  const q = new URLSearchParams({ grupo: S.grupo, canal: S.canal, buscar: $("buscar").value, sinLeer: $("soloSinLeer").checked ? "1" : "" });
  try {
    const d = await api(`conversaciones?${q}`);
    if (n !== peticionLista) return; // ya hay otra búsqueda más nueva
    S.lista = d.lista;
    $("sinLeer").hidden = !d.sinLeer; $("sinLeer").textContent = d.sinLeer; $("sinLeer").title = `${d.sinLeer} sin leer`;
    document.title = `${d.sinLeer ? `(${d.sinLeer}) ` : ""}Bandeja · Ibérica`;
    pintarLista();
  } catch (x) { if (n === peticionLista && !S.lista.length) $("conversaciones").replaceChildren(el("p", "vacio", x.message)); }
}
function pintarLista() {
  const caja = $("conversaciones"), arriba = caja.scrollTop;
  if (!S.lista.length) { caja.replaceChildren(el("p", "vacio", $("buscar").value || $("soloSinLeer").checked ? "No hay ninguna conversación así." : "Todavía no hay conversaciones aquí.")); return; }
  caja.replaceChildren(...S.lista.map((c) => {
    const b = el("button", `conv${c.noLeidos ? " nueva" : ""}`); b.type = "button"; b.dataset.id = c.id; b.setAttribute("aria-current", String(c.id === S.sel));
    const f = el("div", "fila"); f.append(el("span", "nom", nombreDe(c)), el("span", "tenue", cuando(c.ultimoTs)));
    if (c.noLeidos) { const n = el("span", "cuenta", c.noLeidos); n.title = "Sin leer"; f.append(n); }
    const pie = el("div", "pie"); pie.append(el("span", "chip", c.canalNombre), el("span", `chip ${ESTADO[c.estado][1]}`, ESTADO[c.estado][0]));
    if (c.fuera24 && c.estado !== "baja") pie.append(el("span", "chip fuera", "Fuera de 24 h"));
    if (c.asignada) pie.append(el("span", "chip", c.asignada));
    b.append(f, el("div", "ult", c.ultimoTexto || ""), pie);
    b.addEventListener("click", () => abrir(c.id));
    return b;
  }));
  caja.scrollTop = arriba;
}
let espera;
$("buscar").addEventListener("input", () => { clearTimeout(espera); espera = setTimeout(cargarLista, 250); });
$("soloSinLeer").addEventListener("change", cargarLista);

// ── Conversación ────────────────────────────────────────────
const vista = (v) => { $("app").dataset.vista = v; };
async function abrir(id) {
  if (S.sel && S.modo !== "plantilla") S.borradores[S.sel] = { ...S.borradores[S.sel], [S.modo]: $("texto").value };
  S.sel = id; S.conv = null; S.modo = "responder";
  $("errorEnvio").textContent = ""; $("notaParte").textContent = "";
  $("panelChat").hidden = true; $("ficha").hidden = true; $("vacio").hidden = false; $("vacio").textContent = "Abriendo…";
  vista("chat"); pintarLista();
  if (!(await cargarConversacion(true))) return;
  cargarFicha(id);
}
async function cargarConversacion(primera) {
  const id = S.sel; if (!id) return false;
  try {
    const d = await api(`conversaciones/${id}`);
    if (id !== S.sel) return false;
    S.conv = d.conversacion; S.mensajes = d.mensajes;
    if (primera && S.conv.fuera24) S.modo = S.conv.instagram ? "nota" : "plantilla";
    $("vacio").hidden = true; $("panelChat").hidden = false; $("ficha").hidden = false;
    pintarCabecera(); pintarMensajes(primera);
    if (primera) ponerModo(S.modo); else pintarEnvio();
    if (S.conv.noLeidos && document.visibilityState === "visible") api(`conversaciones/${id}/leida`, {}).catch(() => {});
    return true;
  } catch (x) { if (id === S.sel && primera) { $("vacio").textContent = x.message; } return false; }
}
function pintarCabecera() {
  const c = S.conv, e = $("cEstado");
  $("cNombre").textContent = nombreDe(c);
  $("cDatos").textContent = `${c.instagram ? "Instagram" : telefonoBonito(c.telefono)} · número: ${c.canalNombre}`;
  e.className = `chip ${ESTADO[c.estado][1]}`;
  const hasta = c.pausaHasta ? ` hasta ${new Date(c.pausaHasta).toLocaleString("es-ES", { weekday: "short", hour: "2-digit", minute: "2-digit" })}` : "";
  e.textContent = { marta: "Marta está contestando", persona: `Marta en pausa${hasta}`, oficina: "Ahora lo lleva la oficina", baja: "Baja: no mandar campañas" }[c.estado];
  $("botonMarta").hidden = c.estado === "baja"; $("botonMarta").textContent = c.estado === "persona" ? "Devolver a Marta" : "Pausar a Marta";
  const nombres = [...new Set([...S.equipo, ...(c.asignada ? [c.asignada] : [])])];
  $("asignada").replaceChildren(new Option("Sin asignar", ""), ...nombres.map((n) => new Option(n, n))); $("asignada").value = c.asignada || "";
  $("aviso").hidden = !(c.fuera24 || c.estado === "baja");
  $("aviso").textContent = c.estado === "baja" ? "Este cliente pidió la baja. No se le pueden mandar plantillas; solo contestarle si ha escrito en las últimas 24 horas."
    : c.instagram ? "Han pasado más de 24 horas desde su último mensaje. Instagram no deja escribirle hasta que vuelva a escribir."
    : "Han pasado más de 24 horas desde su último mensaje. WhatsApp solo deja enviar una plantilla aprobada hasta que vuelva a escribir.";
}
const TIPO = { foto: "Foto", documento: "Documento", audio: "Audio", video: "Vídeo", archivo: "Archivo", plantilla: "Plantilla" };
let firmaMensajes = "";
function pintarMensajes(alFinal) {
  const firma = JSON.stringify(S.mensajes.map((m) => [m.id, m.estado]));
  if (!alFinal && firma === firmaMensajes) return;
  firmaMensajes = firma;
  const caja = $("mensajes"), abajo = alFinal || caja.scrollHeight - caja.scrollTop - caja.clientHeight < 80;
  const nodos = []; let ultimo = "";
  for (const m of S.mensajes) {
    const f = new Date(m.ts);
    if (dia(f) !== ultimo) { ultimo = dia(f); nodos.push(el("div", "dia", f.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }))); }
    const b = el("div", `msg ${m.autor}`);
    const quien = m.autor === "cliente" ? nombreDe(S.conv) : m.autor === "nota" ? `Nota de ${m.autorNombre || "la oficina"}` : m.autorNombre || (m.autor === "marta" ? "Marta" : "Oficina");
    const estado = ["marta", "persona"].includes(m.autor) && m.estado !== "fallido" ? { enviado: " · enviado", entregado: " · entregado", leido: " · leído" }[m.estado] || "" : "";
    b.append(el("div", "cab", `${quien} · ${f.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}${m.tipo === "plantilla" ? " · plantilla" : ""}${estado}`));
    if (m.archivo) {
      const a = el("a", "", `Abrir ${(TIPO[m.tipo] || "archivo").toLowerCase()}`); a.href = m.archivo; a.target = "_blank"; a.rel = "noopener noreferrer";
      if (m.esFoto) { const i = el("img"); i.alt = "Foto del cliente"; i.loading = "lazy"; i.referrerPolicy = "no-referrer"; i.addEventListener("error", () => i.replaceWith(el("span", "tenue", "La foto ya no se puede cargar. "))); i.src = m.archivo; b.append(i); }
      b.append(a);
    }
    if (m.texto || !m.archivo) b.append(el("div", "cuerpo", m.texto || `[${TIPO[m.tipo] || "Mensaje"}] Ábrelo en el móvil o en Woztell`));
    if (m.estado === "fallido") b.append(el("div", "fallo", "No le ha llegado al cliente"));
    nodos.push(b);
  }
  caja.replaceChildren(...nodos);
  if (abajo) caja.scrollTop = caja.scrollHeight;
}

// ── Escribir ────────────────────────────────────────────────
const MODOS = {
  responder: ["Mensaje al cliente", "Escribe tu respuesta…", "Al enviar, Marta se pausa en este chat.", "Enviar"],
  nota: ["Nota interna (solo la ve el equipo)", "Escribe una nota para el equipo…", "El cliente no ve las notas.", "Guardar nota"],
  plantilla: ["", "", "Se envía por el número al que escribió el cliente. Puede tener coste.", "Enviar plantilla"],
};
function ponerModo(m) {
  if (S.modo !== m && S.modo !== "plantilla") S.borradores[S.sel] = { ...S.borradores[S.sel], [S.modo]: $("texto").value };
  S.modo = m; $("errorEnvio").textContent = "";
  $("texto").value = S.borradores[S.sel]?.[m] || "";
  pintarEnvio(); if (m === "plantilla") cargarPlantillas();
}
let enviando = false;
function pintarEnvio() {
  const c = S.conv, m = MODOS[S.modo];
  const modos = [["responder", "Responder"], ["nota", "Nota interna"]]; if (!c.instagram) modos.push(["plantilla", "Plantilla"]);
  chips($("modos"), modos, S.modo, ponerModo);
  $("escribir").classList.toggle("nota", S.modo === "nota");
  $("zonaPlantilla").hidden = S.modo !== "plantilla"; $("zonaTexto").hidden = S.modo === "plantilla";
  $("ayuda").textContent = m[0]; $("texto").placeholder = m[1]; $("avisoEnvio").textContent = m[2]; $("enviar").textContent = enviando ? "Enviando…" : m[3];
  const cerrado = (S.modo === "responder" && c.fuera24) || (S.modo === "plantilla" && (c.estado === "baja" || !plantillaElegida()));
  $("enviar").disabled = enviando || cerrado; $("texto").disabled = S.modo === "responder" && c.fuera24;
  if (S.modo === "responder" && c.fuera24) $("avisoEnvio").textContent = "No se puede responder: han pasado más de 24 horas.";
}
const plantillaElegida = () => (S.plantillas[S.sel]?.plantillas || [])[Number($("plantilla").value)] || null;
async function cargarPlantillas() {
  const id = S.sel; $("plantilla").replaceChildren(new Option("Cargando plantillas…", "")); pintarPlantilla();
  try { S.plantillas[id] = S.plantillas[id] || await api(`conversaciones/${id}/plantillas`); }
  catch (x) { if (id === S.sel) $("plantilla").replaceChildren(new Option(x.message, "")); return; }
  if (id !== S.sel) return;
  const d = S.plantillas[id];
  $("plantilla").replaceChildren(new Option(d.aviso || "Elige una plantilla", ""), ...d.plantillas.map((p, i) => new Option(p.nombre.replace(/_/g, " ") + (p.categoria === "MARKETING" ? " (publicidad)" : ""), i)));
  $("plantilla").value = ""; pintarPlantilla();
}
function pintarPlantilla() {
  const p = plantillaElegida(); $("previa").hidden = !p; $("huecos").replaceChildren();
  if (p) for (let i = 1; i <= p.huecos; i++) {
    const l = el("label", "etiqueta", `Dato ${i}`), x = el("input"); x.maxLength = 300; if (i === 1 && S.conv.nombre) x.value = S.conv.nombre.split(" ")[0];
    x.addEventListener("input", previa); l.append(x); $("huecos").append(l);
  }
  previa(); pintarEnvio();
}
const datosPlantilla = () => [...$("huecos").querySelectorAll("input")].map((x) => x.value);
function previa() { const p = plantillaElegida(); if (!p) return; const d = datosPlantilla(); $("previa").textContent = p.cuerpo.replace(/\{\{\s*(\d+)\s*\}\}/g, (_, i) => d[i - 1]?.trim() || `[dato ${i}]`); }
$("plantilla").addEventListener("change", pintarPlantilla);
$("texto").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $("escribir").requestSubmit(); } });
$("escribir").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (enviando || $("enviar").disabled) return;
  const id = S.sel, modo = S.modo, texto = $("texto").value.trim(), p = plantillaElegida();
  if (modo !== "plantilla" && !texto) return;
  enviando = true; $("errorEnvio").textContent = ""; pintarEnvio();
  try {
    if (modo === "plantilla") await api(`conversaciones/${id}/plantilla`, { nombre: p.nombre, idioma: p.idioma, datos: datosPlantilla(), envio: nuevoEnvio() });
    else await api(`conversaciones/${id}/${modo === "nota" ? "nota" : "mensaje"}`, { texto, envio: nuevoEnvio() });
    if (S.borradores[id]) S.borradores[id][modo] = "";
    if (id === S.sel) { if (modo === "plantilla") { $("plantilla").value = ""; pintarPlantilla(); } else if (S.modo === modo) $("texto").value = ""; await cargarConversacion(false); $("mensajes").scrollTop = $("mensajes").scrollHeight; }
  } catch (x) { if (id === S.sel) $("errorEnvio").textContent = x.message; }
  enviando = false; if (S.conv) pintarEnvio();
});

async function accion(boton, f) {
  boton.disabled = true; $("errorEnvio").textContent = "";
  try { await f(); await cargarConversacion(false); } catch (x) { $("errorEnvio").textContent = x.message; if (S.conv) pintarCabecera(); }
  boton.disabled = false;
}
$("asignada").addEventListener("change", (e) => accion(e.target, () => api(`conversaciones/${S.sel}/asignar`, { a: e.target.value })));
$("botonMarta").addEventListener("click", (e) => accion(e.currentTarget, () => api(`conversaciones/${S.sel}/marta`, { activa: S.conv.estado === "persona" })));
$("volver").addEventListener("click", () => vista("lista"));
$("verFicha").addEventListener("click", () => vista("ficha"));
$("cerrarFicha").addEventListener("click", () => vista("chat"));

// ── Ficha ───────────────────────────────────────────────────
function definiciones(caja, pares) { caja.replaceChildren(...pares.flatMap(([a, b]) => [el("dt", "", a), el("dd", "", b || "—")])); }
async function cargarFicha(id) {
  S.ficha = {}; S.cual = null; pintarFicha("Buscando en Zoho…"); pintarCual("Marta lo está valorando…");
  const pideFicha = api(`conversaciones/${id}/ficha`).then((f) => { if (id !== S.sel) return; S.ficha = f; if (!S.cual && f.cualificacion?.motivo) S.cual = f.cualificacion; pintarFicha(); if (S.cual) pintarCual(); })
    .catch((x) => { if (id === S.sel) pintarFicha(x.message); });
  await Promise.all([pideFicha, cualificar(id)]);
}
async function cualificar(id) {
  try { const d = await api(`conversaciones/${id}/cualificar`, {}); if (id !== S.sel) return; S.cual = d.cualificacion; pintarCual("Aún no ha escrito el cliente."); }
  catch (x) { if (id === S.sel && !S.cual) pintarCual(x.message); }
}
function pintarFicha(espera) {
  const c = S.conv, f = S.ficha, z = f.zoho || {}, p = (z.partes || [])[0], pr = f.presupuesto;
  const zoho = espera || z.error;
  definiciones($("datosFicha"), [["Cliente", z.contacto?.nombre || nombreDe(c)], [c.instagram ? "Origen" : "Teléfono", c.instagram ? "Instagram" : telefonoBonito(c.telefono)], ["Número", c.canalNombre],
    ["Último parte", zoho || (c.instagram ? "Sin teléfono, no se puede buscar" : p ? `${p.ref}${p.estado ? ` · ${p.estado}` : ""}` : z.contacto ? "No tiene partes" : "No está en Zoho")],
    ["Presupuesto", espera ? "…" : pr ? `${pr.ref} · ${pr.estado}` : "—"]]);
  const a = $("zoho"); a.hidden = !z.contacto;
  if (z.contacto) a.href = `https://crm.zoho.eu/crm/tab/${p ? `Cases/${encodeURIComponent(p.id)}` : `Contacts/${encodeURIComponent(z.contacto.id)}`}`;
  $("parte").replaceChildren(...(z.partes || []).map((x) => new Option(`${x.ref}${x.estado ? ` · ${x.estado}` : ""}`, x.id)));
  pintarGuardar();
}
const TEMP = { caliente: "Caliente", templado: "Templado", frio: "Frío" };
function pintarCual(vacio) {
  const q = S.cual, t = q && (q.corregida?.temperatura || q.temperatura);
  $("temp").className = `temp ${t || ""}`; $("corregir").hidden = !q?.motivo;
  $("tempTitulo").textContent = t ? `${TEMP[t]} · ${q.corregida ? `corregido por ${q.corregida.por}` : "según Marta"}` : vacio || "Sin valorar";
  $("tempMotivo").textContent = q?.motivo || "";
  if (q) chips($("temps"), Object.entries(TEMP), t, async (k) => { const id = S.sel; try { const d = await api(`conversaciones/${id}/temperatura`, { temperatura: k }); if (id === S.sel) { S.cual = d.cualificacion; pintarCual(); } } catch (x) { $("notaParte").textContent = x.message; } });
  definiciones($("datosCual"), q?.motivo ? [["Tipo", q.tipo], ["Qué necesita", q.necesita], ["Zona", q.zona], ["Plazo", q.plazo], ["Fotos", q.fotos], ["Siguiente paso", q.siguiente]] : []);
  pintarGuardar();
}
function pintarGuardar() { $("guardarParte").hidden = !(S.cual?.motivo && S.ficha.zoho?.partes?.length); }
$("botonParte").addEventListener("click", async (e) => {
  const b = e.currentTarget, id = S.sel; b.disabled = true; $("notaParte").textContent = "Guardando…";
  try { const d = await api(`conversaciones/${id}/parte`, { parte: $("parte").value, envio: nuevoEnvio() }); if (id === S.sel) $("notaParte").textContent = `Guardado como nota en el parte ${d.ref}.`; }
  catch (x) { if (id === S.sel) $("notaParte").textContent = x.message; }
  b.disabled = false;
});

// ── Tiempo real ─────────────────────────────────────────────
let aLista, aChat, aCual;
function conectar() {
  if (fuente) fuente.close();
  fuente = new EventSource("/app/api/eventos");
  fuente.onopen = () => { $("conexion").textContent = ""; cargarLista(); if (S.conv) cargarConversacion(false); };
  fuente.onerror = () => {
    $("conexion").textContent = "Reconectando…";
    // Si el servidor contesta con error (sesión caducada, despliegue), el navegador no reintenta solo
    if (fuente && fuente.readyState === 2) setTimeout(() => { api("yo").then(conectar).catch(() => { if (!$("app").hidden) setTimeout(conectar, 8000); }); }, 4000);
  };
  fuente.onmessage = (m) => {
    const e = JSON.parse(m.data);
    clearTimeout(aLista); aLista = setTimeout(cargarLista, 300);
    if (e.id !== S.sel || !S.conv) return;
    clearTimeout(aChat); aChat = setTimeout(() => cargarConversacion(false), 150);
    if (e.tipo === "mensaje") { clearTimeout(aCual); const id = S.sel; aCual = setTimeout(() => { if (id === S.sel) cualificar(id); }, 15000); }
  };
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && S.yo && !$("app").hidden) { cargarLista(); if (S.conv) cargarConversacion(false); } });
setInterval(() => { if (!$("app").hidden && document.visibilityState === "visible") cargarLista(); }, 60000); // pausas que caducan y ventana de 24 h

$("plegar").addEventListener("click", () => {
  const p = document.body.classList.toggle("plegado"); $("plegar").setAttribute("aria-label", p ? "Desplegar el menú" : "Plegar el menú");
  try { localStorage.setItem("menuPlegado", p ? "1" : ""); } catch (_) {}
});
try { if (localStorage.getItem("menuPlegado")) document.body.classList.add("plegado"); } catch (_) {}

async function arrancar() {
  const d = await api("yo");
  S.yo = d.usuario; S.canales = d.canales; S.equipo = d.equipo;
  $("miNombre").textContent = S.yo.nombre; $("inicial").textContent = S.yo.nombre[0];
  $("acceso").hidden = true; $("app").hidden = false;
  pintarFiltros(); conectar();
}
if (invitacion) mostrarAcceso(); else arrancar().catch((x) => { mostrarAcceso(); if (!/sesión/.test(x.message)) $("errorAcceso").textContent = x.message; });
