# Campañas de Marta — Navidad 2026 y reactivación

Basado en «Instrucciones para Marta · Navidad y reactivación» (28/10/2026).
Marta consigue el «Sí, llamadme» y se lo pasa a Nieves con su etiqueta. A
los clientes de la plantilla no les da precios.

- **Navidad:** sale desde un número propio, el **674 09 66 10**, para no
  arriesgar la calidad del número de Marta.
- **Reactivación (T3, T4, T5, T6 y T7):** sale desde el número de siempre
  de Marta, el 661 66 59 29.

## Cómo se lanza una tanda

1. Adm3 prepara la lista ya cruzada: sin compañías, sin los 173, sin los
   clientes con 3 servicios o más y sin la casilla «Llamada Nieves».
2. En **/admin/campanas** se elige la campaña y se pega la lista desde el
   Excel, con cabecera. Columnas:
   - **Siempre:** `telefono` y `nombre`.
   - **Navidad y T4 (aniversario):** además `fecha` y `articulo` de la
     última factura, tal cual salen de FactuSOL. Marta escribe sola:
     - el «cuándo»: «en marzo», «en marzo del año pasado» o «hace un
       tiempo»;
     - el trabajo: «cambiarte el bombín», «abrirte la puerta de casa»…
   - Si un artículo no lo sabe traducir (por ejemplo, una mosquitera), lo
     deja fuera con el motivo «articulo_sin_traducir». Esas filas se pueden
     subir aparte con las columnas `cuando` y `trabajo` escritas a mano.
   - Si el trabajo es genérico («mano de obra», «otros») y tiene más de un
     año, también lo deja fuera, porque el mensaje queda vago y parece un
     timo.
3. La lista queda **en revisión**. Con «Ver» sale el mensaje exacto de cada
   cliente; se revisa a mano (obligatorio con los 120 de la prueba).
4. «Activar»: Marta envía en la siguiente ventana.

## O que Marta saque la lista sola desde Zoho

En **/admin/campanas → «… o generarla desde Zoho»** se elige Navidad o
Aniversario y se pulsa **Generar desde Zoho**. Marta lee los partes y
contactos y deja la lista **en revisión**.

- **Trabajos que cuentan:** estado Facturado o Cerrado, salvo «Anulada por
  el cliente».
- **Cuándo vino:** la Fecha-Hora Inicio de su último trabajo.
- **El trabajo:** sale del asunto del parte.
- **Navidad:** particulares (origen Teléfono, Tienda o Recomendación) cuyo
  último trabajo fue hace más de 6 meses. Quedan fuera:
  - las compañías y, siempre, Mapfre;
  - las empresas;
  - los clientes con 3 trabajos o más, o con 600 € o más facturados (esos
    los llama Nieves);
  - los que no tienen móvil o tienen la casilla WhatsApp Opt Out marcada.
- **Aniversario:** los que vinieron hace 11-12 meses.
- **Lista de excluidos:** se pueden pegar teléfonos para quitarlos (por
  ejemplo, los 173 que llama Nieves).

No incluye a quien no tenga parte en Zoho, como las ventas de mostrador.
Tampoco ve las marcas de FactuSOL ([NOCOM]). Revisad siempre la vista
previa antes de activar.

## Qué comprueba Marta sola

**Al subir la lista** quita:
- los teléfonos fijos y los duplicados;
- las BAJAs;
- las comunidades, empresas, hoteles e inmobiliarias (por el nombre);
- las filas sin nombre o sin las variables de la plantilla.

También aparta al azar un **10 % de grupo de control**, salvo en la T7.

**Antes de cada envío** quita a quien:
- tenga un presupuesto abierto;
- haya recibido un mensaje comercial hace menos de 30 días;
- ya lleve 4 mensajes comerciales este año;
- no haya contestado a 3 seguidos (pasa a «solo aniversario»);
- haya dicho «No, gracias» a esa campaña;
- tenga la casilla **WhatsApp Opt Out** en Zoho.

**Cuándo envía:**
- de **10:00 a 10:30**, nunca en festivo;
- **Navidad:** de lunes a jueves, 40 al día (20 los jueves), solo en las
  fechas del plan:
  - del 10 al 12 de noviembre;
  - del 16 de noviembre al 3 de diciembre, salvo el 26 y el 27;
  - del 9 al 17 de diciembre;
- **reactivación:** de martes a jueves;
- como máximo **60 mensajes al día** en total desde el número de Marta.

**Recordatorio único de Navidad:** del 9 al 17 de diciembre, una sola vez, a
quien tiene el primer mensaje entregado hace 5 días o más y no ha contestado.

**Frenos:**
- **Nieves con más de 12 conversaciones abiertas** (pasadas en las últimas
  48 h): no se envía la tanda.
- **BAJAs + fallos por encima del 4 %** (a partir de 25 envíos): la lista
  se para y se avisa a Nieves y a Mari.
- **La plantilla falla en Meta:** la lista se para y se avisa.

La calidad del número («en verde») hay que mirarla a mano en WhatsApp
Manager.

## Qué contesta Marta

| El cliente… | Marta |
|---|---|
| Escribe por primera vez | Se presenta como asistente automático; las llamadas y los precios los lleva Nieves |
| «Sí, llamadme» | Te llama Nieves desde el 950 088 086 + ¿mañana o tarde? → después pide la marca de la llave o una foto. A Nieves le llegan dos avisos: uno al «Sí» y otro con la franja y la llave juntas (o a los 10 minutos si no manda la llave) |
| «Mejor en enero» | Nieves te lo deja con fecha para la 2.ª quincena de enero; si dice que sí, aviso a Nieves |
| «No, gracias» | No le escribimos más con esto (no es BAJA) |
| ¿Cuánto cuesta? | Te lo dice Nieves por teléfono con precio cerrado |
| ¿Es gratis? ¿Venís a verla? | La llamada y la orientación no cuestan; el técnico va a instalar, no a mirar |
| ¿Es un timo? ¿Es vuestro? | Sí, es nuestro; para comprobarlo, el 950 088 086 o Google |
| ¿Vais hasta [pueblo]? | A toda la provincia, en días de ruta. **Levante: no llegamos** |
| Fuera de horario | «Ahora la oficina está cerrada. Nieves te llama mañana / el lunes» |
| Audio | Que lo escriba en una línea, o le llama Nieves |
| Alquiler, negocio, robo cercano, recomienda a alguien, «¿eres un robot?» | Respuesta tranquila y aviso a Nieves con el caso |
| Ex pareja, amenaza, llave no devuelta | Mensaje con el 112 y el 016 y aviso a Nieves con **PRIORIDAD** |
| Puerta acorazada | Aviso a Nieves |
| Queja | Aviso para Noemí (hoy llega a Mari) |
| Urgencia («estoy fuera», «sin llaves», «robo»…) | Que llame ya al 950 088 086 (por delante de todo) |
| BAJA, enfado, «quitadme», fallecimiento | BAJA en el momento, casilla WhatsApp Opt Out en Zoho y aviso a Mari para [NOCOM]. Nunca pasa a Nieves |
| Pide borrar sus datos | BAJA y aviso de protección de datos (plazo de un mes) |

**Cuando ya lo lleva Nieves** (después de «Se lo paso a Nieves…», de la
llave o de un caso especial), Marta deja de contestar en ese chat: lo que
escriba el cliente se le reenvía a Nieves (como mucho un aviso por hora) y
los «gracias», «vale» o emojis ni se contestan ni se avisan. Solo vuelve a
hablar si es una urgencia, violencia o una BAJA.

En T3, T4, T5 y T6, el «SÍ» se contesta con «Perfecto, se lo paso a Nieves y
te llama desde el 950 088 086. ¿Mejor por la mañana o por la tarde?» y va a
Nieves con su etiqueta (REACT-T3, REACT-T4…).

**Entradas de Navidad desde fuera** («Hola, vengo de la web / he visto
vuestro vídeo / he visto vuestro anuncio … puerta lista para las fiestas»):
Marta las etiqueta **NAV26-WEB / NAV26-ORG / NAV26-ADS**. A estas sí les da
el precio orientativo (bombín 99 €, con escudo 179 €) y les ofrece la
llamada de Nieves.

**Cliente de la casa (T7):** lo que escribe después no lo contesta Marta.
Responde «Recibido, se lo paso a…» y lo pasa a Mari o a Nieves según la
hora. Fuera de horario va a Mari para primera hora, y si es urgente, a la
guardia.

## Clientes altos de Nieves en la campaña de Navidad (Nieves de baja)

Mientras Nieves está de baja, los clientes altos que no ha llamado (3
trabajos o más, o 600 € o más) entran en Navidad por el 674 09 66 10.

- **Se quedan fuera:**
  - los que tienen nota de Nieves con «REACT» y SI-ALTA, SI-REV, SI-TRAB, NO
    o BAJA, porque ya han hablado con ella;
  - Juan Miguel Arcos Cirera (familia);
  - los de siempre: BAJA, WhatsApp Opt Out, [NOCOM] y sin el «sí» a recibir
    información;
  - los que ya están en otra lista de Navidad.
- **Los NC1/NC2 entran** (no contestaron).
- **Sus «SÍ» los lleva Noemí:** Marta dice «Noemí» en lugar de «Nieves» y el
  aviso va al móvil de empresa de Noemí (670 71 02 02), enviado desde el número de Marta; si no le llega, a Mari con «PARA
  NOEMÍ». Cuando Nieves vuelva: `/admin/api/campanas/nieves-baja?baja=0`.

### Mientras Nieves está de baja (Marta lleva su teléfono)

Con `nieves-baja` activado (lo está por defecto):

- **WhatsApp de Nieves (663 30 34 61):** Marta contesta **a todas horas**, no
  solo en sus franjas de 14–17 h y 20–09 h. Si alguien de la oficina escribe
  en ese chat, Marta se aparta como siempre.
- **Avisos de partes de 17:00 a 20:00** (la franja de Nieves): van a la
  **guardia**.
- **Campañas:** todo lo que iba a Nieves (sus clientes altos y el resto de
  Navidad) lo atiende **Noemí**, y Marta dice «te llama Noemí». Los avisos
  generales de campañas van a Noemí y a Mari.

**Vuelta de Nieves: 2 de diciembre de 2026.** Desde ese día Marta lo deja todo como antes ella sola (variable `NIEVES_VUELVE` en Railway para cambiar la fecha). Las conversaciones de campaña que ya llevaba Noemí siguen con Noemí; las nuevas van a Nieves. Si la baja se alargara: `/admin/api/campanas/nieves-baja?baja=1`.
- **Pasos:**
  1. `/admin/api/campanas/nieves?calcular=1` y, al rato,
     `/admin/api/campanas/nieves` para ver quién entra y por qué se excluye
     a los demás.
  2. `/admin/api/campanas/nieves?crear=1` crea la lista, en revisión y sin
     grupo de control.
  3. «Activar» en /admin/campanas.

## Alta «Cliente de la casa» (T7) tras la llamada de Nieves

Cuando un cliente acepta en la llamada, Nieves escribe en Zoho una nota con
**REACT** y su código: **SI-ALTA**, **SI-REV** o **SI-TRAB** («REACT 9/11 SI-ALTA», «react 6/11 codigo si-alta»…;
da igual mayúsculas o minúsculas).

- **Qué plantilla, según el código de la nota:**
  - **SI-ALTA** → **T7b** (`t7b_cliente_casa`), sin la revisión ni el
    técnico. Si Meta la rechaza o no la encuentra, no se envía nada más ese
    día, nadie pasa a «fallida» y se avisa en el resultado.
  - **SI-REV** y **SI-TRAB** → **T7**.
  - Si una persona tiene notas con varios códigos y alguno es SI-REV o
    SI-TRAB, recibe la T7. Solo recibe una de las dos, nunca ambas.
- **Cuándo:** una vez al día, en días laborables, de 10:00 a 10:30. Cuenta
  para el máximo de 60 mensajes al día.
- **A quién:** al móvil del registro de la nota (si es un parte, el de su
  contacto). {{1}} = nombre de pila. Dos notas del mismo móvil = un envío.
- **No se envía** si tiene BAJA, WhatsApp Opt Out en Zoho, [NOCOM] en
  FactuSOL o ya se le mandó la T7. Sin móvil, tampoco.
- **Mismo apellido y un nombre dentro del otro** con móviles distintos: se
  quedan «en revisión» hasta confirmarlo. Juan Luis Vizcaíno (padre) y Luis
  Vizcaíno (hijo) ya están marcados como personas distintas.
- **Nombre raro** («ROSARIO (HIJO)», una empresa, un parte sin contacto):
  en revisión hasta que alguien confirme a quién va.
- Los nombres en mayúsculas salen bien escritos («Hola Cecilio»).
- **Después:** nota en Zoho «Alta cliente de la casa (Marta): T7 enviada».
  Si falla, la nota dice que NO salió, no se reintenta sola y sale en
  «📞 Llamar» de la agenda de presupuestos de las 10:00.
- Empieza con las notas desde el 6 de noviembre (`ALTAS_CASA_DESDE`).

Enlaces:
- `/admin/api/altas-casa/revisar`: vista previa, **no envía nada**.
- `/admin/api/altas-casa`: estado de cada alta.
- `/admin/api/altas-casa/confirmar?tel=6XXXXXXXX`: confirmar uno en
  revisión (o reintentar uno fallido); con `&descartar=1`, descartarlo.
- `/admin/api/altas-casa/lanzar`: lanzarlo a mano fuera de la ventana.

Para comprobar el [NOCOM] hace falta la misma clave en los dos sitios:
`FACTUSOL_KEY` en Railway y `MARTA_KEY` en el Worker de Cloudflare (o la
`DIAG_KEY` que ya tiene). Sin ella Marta no envía ninguna T7.
`ALTAS_CASA=off` lo apaga.

## Reactivación a los 3 meses del parte (antes en Zoho Flow)

> **APAGADA desde el 31/12/2026** (mensaje y recordatorio): 406 envíos, 13 %
> de respuesta y 1 trabajo. Marta sigue atendiendo a quien conteste a uno ya
> enviado. Para encenderla otra vez: `REACT3M=on` en Railway.

- **A quién:** particulares (origen Teléfono, Tienda o Recomendación; sin
  compañías ni Mapfre) con móvil, cuando su parte pasa a **Cerrado –
  Acabado / Solucionado**.
- **Cuándo:** a los **90 días** del cierre, plantilla
  `iberica_reactivacion_mes3` ({{1}} nombre, {{2}} «Ibérica Seguridad»).
  Si a los **7 días** no ha contestado ni escrito nada, recordatorio con
  `iberica_reactivacion_seguimiento` ({{1}} nombre). Días laborables, de
  10:00 a 10:30, dentro del límite diario.
- **No se envía** con BAJA, WhatsApp Opt Out, un presupuesto abierto, otro
  mensaje comercial hace menos de 30 días o 4 este año. Si se pasa de 120
  días sin poder enviarse, se descarta.
- **Nota en el parte** con cada envío y con lo que conteste.
- **Las respuestas las entiende Marta** (reglas y, si no está claro, IA):
  - «No recuerdo qué me hicisteis», «¿qué trabajo?», «¿quién sois?» →
    le dice qué trabajo fue y la fecha, sacados del parte (solo el tipo de
    trabajo, nunca el asunto tal cual ni las notas), y le vuelve a preguntar.
    Si aun así no lo ubica, pasa a la oficina;
  - «Hola» → se presenta, le dice qué trabajo y cuándo, y le pregunta si va
    todo bien, sin avisar a nadie;
  - «Todo bien» → lo agradece, recuerda el 950 088 086 y cierra;
  - algo no va bien → lo pasa a la oficina para que le llamen (postventa);
  - pide otro trabajo, pregunta u otra cosa → a la oficina;
  - «gracias», «ok»… → no contesta.
  Los avisos van a quien esté de turno (no a Nieves). Una vez pasado a la
  oficina, Marta no contesta a cada mensaje: lo reenvía (máx. 1 por hora).
- **Al pasarlo a Marta:** apagar el flujo de Zoho Flow y abrir una vez
  `/admin/api/reactivacion-3m/importar`. Así entran los partes cerrados en
  los últimos 90 días y nadie se queda sin su mensaje.

- **Plantilla con el trabajo y la fecha (recomendada):** muchos clientes
  no recuerdan el trabajo porque `iberica_reactivacion_mes3` no lo dice.
  Si se aprueba en Meta una nueva con {{1}} nombre, {{2}} trabajo («el
  cambio de bombín») y {{3}} fecha («el 3 de septiembre»), se pone su nombre
  en `REACT3M_TEMPLATE` y `REACT3M_PARAMS=detalle` en Railway.

Enlaces: `/admin/api/reactivacion-3m` (pendientes y enviados),
`/admin/api/reactivacion-3m/lanzar` (lanzarlo a mano, envía de verdad).
Está apagada; `REACT3M=on` la enciende.

## Variables de Railway (solo si una plantilla se llama distinto)

Marta ya usa por defecto estos nombres: `nav26_puerta_fiestas`, `nav26_recordatorio`, `t7_cliente_casa`, `t7b_cliente_casa`, `t3_top_sin_contestar`, `t4_aniversario`, `t5_vacaciones` y `t6_inquilinos`. Las variables solo hacen falta si en Meta se crean con otro nombre.


| Variable | Plantilla |
|---|---|
| `CAMP_CHANNEL_ID` | Opcional. Canal de Woztell de la campaña de Navidad (por defecto el del 674 09 66 10, `6ae487f5a31d9ed1c2354113`) |
| `NAV_TEMPLATE` | Navidad, principal (marketing, con los 3 botones) |
| `NAV_TEMPLATE_RECORDATORIO` | Navidad, recordatorio único |
| `T7_TEMPLATE` | Alta «Cliente de la casa» (utilidad), códigos SI-REV y SI-TRAB |
| `T7B_TEMPLATE` | Opcional. Alta «Cliente de la casa» sin revisión ni técnico, código SI-ALTA (por defecto `t7b_cliente_casa`; `off` la para) |
| `T3_TEMPLATE` | Cliente top que no contestó |
| `T4_TEMPLATE` | Aniversario |
| `T5_TEMPLATE` | Antes de vacaciones |
| `T6_TEMPLATE` | Cambio de inquilino |
| `ZOHO_CAMPO_OPTOUT` | Opcional. Nombre API de la casilla «WhatsApp Opt Out» (por defecto `woztellplatformintegration__WhatsApp_Opt_Out`, el real de Zoho) |
| `CAMP_TEXTO_PRECIO_WEB` | Opcional. Texto del precio para las entradas web |

Si la plantilla no está aprobada en Meta, el primer envío falla, la lista se para sola y se avisa a Nieves y a Mari.

## Panel

- **/admin/campanas**: subir, revisar, activar y pausar listas, y ver
  cifras (enviados, entregados, respuestas, rechazo).
- `GET /admin/api/campanas`: las mismas cifras en JSON, más las
  conversaciones pasadas a Nieves por etiqueta.
- `GET /admin/api/campanas/contacto?tel=6XXXXXXXX`: por qué ese móvil está
  en una campaña (enlace de prueba, lista pegada, lista de Zoho o frase de
  Navidad), cuándo se le envió y en qué paso está.
- `GET /admin/api/campanas/tanda?forzar=1`: lanza una tanda a mano, fuera
  de la ventana. Solo para pruebas.
