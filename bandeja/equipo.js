"use strict";
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const error = document.getElementById("error"), caja = document.getElementById("personas");
caja.className = "lineas";
async function pedir(ruta, post) {
  const r = await fetch(`/app/equipo/${ruta}`, post ? { method: "POST", headers: { "X-Bandeja": "1" } } : {});
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Algo ha fallado");
  return d;
}
async function pintar() {
  error.textContent = "";
  let lista;
  try { lista = await pedir("lista"); } catch (x) { error.textContent = x.message; return; }
  caja.replaceChildren(...lista.map((u) => {
    const f = el("div", "acc"), d = el("div");
    d.append(el("b", "", u.nombre), el("div", "tenue", `Usuario: ${u.usuario} · ${!u.activo ? "sin acceso" : u.con_clave ? "ya puede entrar" : "falta que elija contraseña"}`));
    const crear = el("button", "secundario", u.con_clave ? "Crear enlace nuevo" : "Crear enlace"); crear.type = "button";
    crear.addEventListener("click", async () => {
      crear.disabled = true; f.querySelector(".enlaceNuevo")?.remove();
      try {
        const r = await pedir(`enlace/${u.id}`, true), z = el("div", "enlaceNuevo"), i = el("input"), b = el("button", "secundario", "Copiar");
        i.readOnly = true; i.value = location.origin + r.ruta; i.setAttribute("aria-label", `Enlace de ${u.nombre}`); b.type = "button";
        b.addEventListener("click", async () => { try { await navigator.clipboard.writeText(i.value); b.textContent = "Copiado"; } catch (_) { i.select(); } });
        z.append(el("span", "tenue", `Mándaselo solo a ${u.nombre}. No lo pegues en ningún otro sitio.`), i, b); f.append(z);
      } catch (x) { error.textContent = x.message; }
      crear.disabled = false;
    });
    f.append(d, crear);
    if (u.activo && u.con_clave) {
      const quitar = el("button", "comoEnlace", "Quitar acceso"); quitar.type = "button";
      quitar.addEventListener("click", async () => { if (!confirm(`¿Quitar el acceso a ${u.nombre}?`)) return; try { await pedir(`quitar/${u.id}`, true); pintar(); } catch (x) { error.textContent = x.message; } });
      f.append(quitar);
    }
    return f;
  }));
}
pintar();
