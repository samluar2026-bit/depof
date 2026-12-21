# Depof App Kit 1V

Sirve para hacer webs grandes con archivos pequeños, sin meterlo todo en un único archivo. Se activa solo si el espacio tiene `pages/`, `components/`, `modules/`, algún `depof.*.json` o usa `depof.*`. Las webs simples siguen igual que antes.

Funciona en la vista previa, en la web publicada (`/p/<dominio>`) y en **Publicar con servidor**.

## 1. Arquitectura modular — `modules/<nombre>/module.js`
```js
depof.module("carrito", {
  depends: ["usuarios"],                       // espera a otros módulos
  routes: { "/carrito": (ctx) => "<h1>Tu carrito</h1>" },
  setup(ctx) {
    ctx.on("producto:add", (p) => ctx.store.update("carrito", (n) => n + 1, 0));
    return { total: () => ctx.store.get("carrito") };   // API pública: depof.modules.get("carrito")
  },
});
```
Si un módulo falla, los demás siguen funcionando y el Inspector 🔥 lo muestra.

## 2. Multipágina — `pages/`
| Archivo | Ruta |
| --- | --- |
| `pages/index.html` | `/` |
| `pages/productos.html` | `/productos` |
| `pages/productos/[id].html` | `/productos/:id` (usa `{{params.id}}`) |
| `pages/panel/ajustes.html` | `/panel/ajustes` |
| `pages/404.html` | página no encontrada |

`index.html` es el marco común: pon `<depof-outlet></depof-outlet>` donde van las páginas. Enlaces: `href="#/productos"`, `href="/productos"` o `data-go="/productos"`. El enlace activo recibe la clase `depof-active`.
Página privada (pide iniciar sesión con depof.auth): `<meta name="depof:private" content="true">`.

## 3. Flujos — `depof.flows.json`
```json
[{ "name": "bienvenida", "when": "auth:signup",
   "do": [ { "action": "db.add", "table": "perfiles", "data": { "email": "{{data.user.email}}" } },
           { "action": "notify", "text": "¡Bienvenido!" }, { "action": "go", "to": "/inicio" } ] }]
```
Eventos: `app:ready`, `route:change`, `auth:signin`, `auth:signup`, `auth:signout`, `db:add:<tabla>`, `db:update:<tabla>`, `db:remove:<tabla>`, `webhook:<nombre>`, `api:<nombre>:ok`, `store:<clave>` y los tuyos (`depof.emit("x")`).
Acciones: `db.add`, `db.update`, `db.remove`, `db.query`, `go`, `notify`, `emit`, `api`, `ai`, `store.set`, `wait`, `log`, `run`. Un botón con `data-flow="nombre"` lanza un flujo.

## 4. Componentes — `components/<nombre>.html`
```html
<template><article class="card"><h3>{{titulo}}</h3><slot></slot></article></template>
<style>.card{padding:12px;border-radius:12px}</style>
```
Úsalo en cualquier página con `<c-tarjeta titulo="Hola">texto</c-tarjeta>`. Si cambias el archivo, cambian todas las copias.

## 5. Integraciones y API
- `depof.api.json`: `{ "clima": { "url": "https://...?q={{ciudad}}", "pick": "datos", "cache": 300 } }` → `await depof.api.call("clima", { ciudad: "Lima" })`. No pongas claves secretas: se ven en el navegador.
- IA: `await depof.ai.chat("Hola")`.
- Webhooks: otros servicios envían `POST` a `depof.webhooks.url("pedido")`; la web reacciona con `"when": "webhook:pedido"`.
- Endpoint de datos (solo lectura): `depof.data.endpoint("productos")` → `GET ...?page=1&per_page=20&order=-precio&q=texto&campo=valor`.

## 6. Datos dinámicos
```js
const { rows, total, pages } = await depof.data.query("productos", {
  where: { precio: { gt: 10 }, categoria: "frutas" }, search: "man", order: "-precio",
  page: 1, perPage: 12, include: true,           // include: trae las relaciones
});
depof.data.subscribe("productos", (e) => console.log(e.type, e.row)); // tiempo real
```
Sin JavaScript:
```html
<input id="buscar">
<depof-list table="productos" per-page="12" order="-created_at" search="#buscar" include="categoria" live>
  <template><c-tarjeta titulo="{{nombre}}">{{categoria.nombre}}</c-tarjeta></template>
</depof-list>
<form data-depof-form="mensajes" data-notify="¡Enviado!"><input name="texto"><button>Enviar</button></form>
```
Relaciones y permisos en `depof.data.json`:
```json
{ "tables": { "productos": { "relations": { "categoria": "categorias" },
  "permissions": { "read": "all", "add": "auth", "update": "owner", "remove": "owner" } } } }
```
Importante: los permisos se comprueban en la web (evitan errores y descuidos), pero la base de datos de Depof sigue abierta como antes. No sirven para guardar datos secretos.

Estado compartido: `depof.store.get/set/subscribe`, `<span data-store="carrito">`, `<input data-store-model="nombre">`.
