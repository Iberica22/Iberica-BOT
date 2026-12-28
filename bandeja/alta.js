"use strict";
const $ = (id) => document.getElementById(id), API = "/admin/api/mensajeria/";
const pasos = [...document.querySelectorAll(".paso")];
let listo = false;
async function pedir(ruta, cuerpo) {
  const r = await fetch(API + ruta, cuerpo === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
  return r.json().catch(() => ({ ok: false, error: `Respuesta ${r.status}` }));
}
async function mirar() {
  $("mirar").disabled = true; pasos.forEach((b) => { b.disabled = true; });
  let e;
  try { e = await pedir("alta/674"); } catch (x) { e = { error: x.message }; }
  const m = e.meta || {}, lineas = [];
  if (e.error || m.error) lineas.push(`Error: ${e.error || m.error}`);
  if (e.faltan?.length) lineas.push(`Falta en Railway: ${e.faltan.join(", ")}`);
  lineas.push(e.enMovil === false ? "✓ Está fuera de la app del móvil" : e.enMovil ? "✗ Sigue en la app del móvil: no se puede dar de alta" : `✗ Meta no dice si sigue en la app del móvil${e.errorMovil ? `: ${e.errorMovil}` : ""}`);
  lineas.push(m.code_verification_status === "VERIFIED" ? "✓ Número verificado" : `Verificación: ${m.code_verification_status || "sin dato"}`, `Conexión: ${m.status || "sin dato"}`, `Hoy sale por: ${e.proveedor || "sin dato"}`);
  $("estado").replaceChildren(...lineas.map((t) => { const d = document.createElement("div"); d.textContent = t; return d; }));
  listo = e.enMovil === false && !e.faltan?.length;
  pasos.forEach((b) => { b.disabled = !listo; }); $("mirar").disabled = false;
  return e;
}
async function hacer(nombre, f) {
  pasos.forEach((b) => { b.disabled = true; }); $("resultado").textContent = `${nombre}…`;
  let r; try { r = await f(); } catch (x) { r = { ok: false, error: x.message }; }
  $("resultado").textContent = `${nombre}: ${r.ok ? "BIEN" : "HA FALLADO"}\n${JSON.stringify(r, null, 2)}`;
  await mirar();
}
$("mirar").addEventListener("click", mirar);
$("sms").addEventListener("click", () => hacer("Pedir código por SMS", () => pedir("pedir-codigo/674?metodo=SMS", {})));
$("voz").addEventListener("click", () => hacer("Pedir código por llamada", () => pedir("pedir-codigo/674?metodo=VOICE", {})));
$("verificar").addEventListener("click", () => { const c = $("codigo").value.replace(/\D/g, ""); if (c.length !== 6) { $("resultado").textContent = "El código tiene 6 cifras."; return; } hacer("Comprobar código", () => pedir("verificar-codigo/674", { codigo: c })); });
$("registrar").addEventListener("click", () => { if (confirm("¿Dar de alta el 674 en la API de Meta?")) hacer("Alta en la API", () => pedir("registrar/674", {})); });
$("suscribir").addEventListener("click", () => hacer("Conectar con Marta", () => pedir("suscribir/674", {})));
$("probar").addEventListener("click", () => { const t = $("tel").value.replace(/\D/g, ""); if (t.length < 9) { $("resultado").textContent = "Escribe tu móvil con sus 9 cifras."; return; } hacer("Envío de prueba", () => pedir(`prueba-directa/674?tel=${t}`)); });
mirar();
