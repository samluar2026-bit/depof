/* Depof App Kit 1V: webs grandes y modulares para los espacios de Depof.
 * Se inyecta en la vista previa, en /p/<dominio> y en "Publicar con servidor".
 * window.depof.app · module · router · component · flows · store · data · api · ai · webhooks · notify
 * Guía: https://depof.lovable.app/depof-app/v1/README.md
 */
(function () {
  "use strict";
  if (window.depof && window.depof.app && window.depof.app.kit) return;
  var K = window.__DEPOF_KIT__ || {};
  var d = (window.depof = window.depof || {});
  var SPACE = K.space || "";
  var started = false;
  var readyFns = [];
  var errors = [];

  // ---------- utilidades ----------
  function report(where, err) {
    var msg = (err && err.message) || String(err);
    errors.push({ where: where, message: msg, at: new Date().toISOString() });
    try { console.error("[depof] " + where + ": " + msg, err); } catch (e) { /* */ }
  }
  function get(obj, path) {
    return String(path).split(".").reduce(function (o, k) { return o == null ? undefined : o[k]; }, obj);
  }
  function esc(v) {
    return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function show(v) { return v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v); }
  // {{campo}} escapa el HTML; {{{campo}}} lo deja tal cual.
  function tpl(str, ctx, raw) {
    return String(str)
      .replace(/\{\{\{\s*([\w.$]+)\s*\}\}\}/g, function (_, p) { return show(get(ctx, p)); })
      .replace(/\{\{\s*([\w.$]+)\s*\}\}/g, function (_, p) { var v = show(get(ctx, p)); return raw ? v : esc(v); });
  }
  // Rellena {{...}} dentro de objetos de configuración. "{{x}}" solo devuelve el valor original (número, objeto…).
  function fill(value, ctx) {
    if (typeof value === "string") {
      var only = value.match(/^\{\{\s*([\w.$]+)\s*\}\}$/);
      return only ? get(ctx, only[1]) : tpl(value, ctx, true);
    }
    if (Array.isArray(value)) return value.map(function (v) { return fill(v, ctx); });
    if (value && typeof value === "object") {
      var out = {};
      Object.keys(value).forEach(function (k) { out[k] = fill(value[k], ctx); });
      return out;
    }
    return value;
  }
  function user() { return (d.auth && d.auth.user) || null; }
  function parseAttr(v) {
    if (v == null) return v;
    var t = String(v).trim();
    if (/^[\[{]/.test(t)) { try { return JSON.parse(t); } catch (e) { return v; } }
    if (t === "true") return true;
    if (t === "false") return false;
    return v;
  }
  var safeStorage = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* */ } },
  };

  // ---------- avisos (toasts) ----------
  function notify(text, type) {
    var box = document.getElementById("depof-toasts");
    if (!box) {
      box = document.createElement("div");
      box.id = "depof-toasts";
      box.setAttribute("aria-live", "polite");
      box.style.cssText = "position:fixed;z-index:2147483000;right:16px;bottom:16px;display:flex;flex-direction:column;gap:8px;max-width:min(360px,calc(100vw - 32px));font:500 14px/1.4 system-ui,sans-serif";
      (document.body || document.documentElement).appendChild(box);
    }
    var colors = { error: "#dc2626", ok: "#16a34a", success: "#16a34a", info: "#111827", aviso: "#d97706", warning: "#d97706" };
    var t = document.createElement("div");
    t.textContent = String(text);
    t.style.cssText = "color:#fff;background:" + (colors[type] || colors.info) + ";padding:10px 14px;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.25);opacity:0;transform:translateY(8px);transition:all .25s ease";
    box.appendChild(t);
    requestAnimationFrame(function () { t.style.opacity = "1"; t.style.transform = "none"; });
    setTimeout(function () { t.style.opacity = "0"; setTimeout(function () { t.remove(); }, 300); }, 3500);
    return t;
  }
  d.notify = notify;

  // ---------- store: estado compartido entre páginas y módulos ----------
  var SKEY = "depof-store:" + (SPACE || "local");
  var storeData = {};
  try { storeData = JSON.parse(safeStorage.get(SKEY) || "{}") || {}; } catch (e) { storeData = {}; }
  var storeSubs = {};
  function storeNotify(key) {
    (storeSubs[key] || []).concat(storeSubs["*"] || []).forEach(function (fn) {
      try { fn(storeData[key], key); } catch (e) { report("store " + key, e); }
    });
    bindStore(key);
  }
  d.store = {
    get: function (key, def) { return key in storeData ? storeData[key] : def; },
    set: function (key, value) {
      storeData[key] = value;
      safeStorage.set(SKEY, JSON.stringify(storeData));
      storeNotify(key);
      if (d.flows) d.flows.emit("store:" + key, { key: key, value: value });
      return value;
    },
    update: function (key, fn, def) { return d.store.set(key, fn(d.store.get(key, def))); },
    remove: function (key) { delete storeData[key]; safeStorage.set(SKEY, JSON.stringify(storeData)); storeNotify(key); },
    all: function () { return JSON.parse(JSON.stringify(storeData)); },
    subscribe: function (key, fn) {
      (storeSubs[key] = storeSubs[key] || []).push(fn);
      if (key !== "*") { try { fn(storeData[key], key); } catch (e) { report("store " + key, e); } }
      return function () { storeSubs[key] = (storeSubs[key] || []).filter(function (f) { return f !== fn; }); };
    },
  };
  // <span data-store="carrito.total"></span>  ·  <input data-store-model="buscar">
  function bindStore(changed) {
    if (!document.body) return;
    document.querySelectorAll("[data-store]").forEach(function (el) {
      var path = el.getAttribute("data-store");
      if (changed && path.split(".")[0] !== changed) return;
      el.textContent = show(get(storeData, path));
    });
    document.querySelectorAll("[data-store-model]").forEach(function (el) {
      var key = el.getAttribute("data-store-model");
      if (changed && key !== changed) return;
      var v = storeData[key];
      if (el.type === "checkbox") el.checked = !!v;
      else if (document.activeElement !== el) el.value = v == null ? "" : v;
    });
  }
  document.addEventListener("input", function (e) {
    var el = e.target;
    if (!el || !el.getAttribute || !el.hasAttribute("data-store-model")) return;
    d.store.set(el.getAttribute("data-store-model"), el.type === "checkbox" ? el.checked : el.type === "number" ? Number(el.value) : el.value);
  });

  // ---------- flujos: eventos y automatizaciones ----------
  var handlers = [];
  var flowDefs = {};
  var history = [];
  function matches(pattern, ev) {
    if (pattern === "*" || pattern === ev) return true;
    return pattern.slice(-1) === "*" && ev.indexOf(pattern.slice(0, -1)) === 0;
  }
  function test(cond, ctx) {
    if (cond == null) return true;
    if (typeof cond === "function") return !!cond(ctx);
    if (typeof cond === "string") { var v = fill(cond, ctx); return !!v && v !== "false" && v !== "0"; }
    var val = get(ctx, cond.field || cond.value || "");
    if ("equals" in cond) return String(val) === String(fill(cond.equals, ctx));
    if ("notEquals" in cond) return String(val) !== String(fill(cond.notEquals, ctx));
    if ("gt" in cond) return Number(val) > Number(fill(cond.gt, ctx));
    if ("lt" in cond) return Number(val) < Number(fill(cond.lt, ctx));
    if ("contains" in cond) return String(val || "").toLowerCase().indexOf(String(fill(cond.contains, ctx)).toLowerCase()) >= 0;
    if ("exists" in cond) return cond.exists ? val != null && val !== "" : val == null || val === "";
    return !!val;
  }
  var actions = {
    "db.add": function (s, c) { return d.data.add(s.table, fill(s.data || {}, c)); },
    "db.update": function (s, c) { return d.data.update(s.table, fill(s.id, c), fill(s.data || {}, c)); },
    "db.remove": function (s, c) { return d.data.remove(s.table, fill(s.id, c)); },
    "db.query": function (s, c) { return d.data.query(s.table, fill(s.options || {}, c)); },
    go: function (s, c) { return d.router.go(fill(s.to, c)); },
    notify: function (s, c) { notify(fill(s.text, c), s.type); },
    emit: function (s, c) { return d.flows.emit(fill(s.event, c), fill(s.data == null ? c.data : s.data, c)); },
    api: function (s, c) { return d.api.call(s.name, fill(s.params || {}, c)); },
    ai: function (s, c) { return d.ai.chat(fill(s.prompt || s.messages, c), fill(s.options || {}, c)); },
    "store.set": function (s, c) { return d.store.set(s.key, fill(s.value, c)); },
    set: function (s, c) { c.vars[s.var] = fill(s.value, c); return c.vars[s.var]; },
    wait: function (s) { return new Promise(function (r) { setTimeout(r, Number(s.ms) || 0); }); },
    log: function (s, c) { console.info("[depof flujo]", fill(s.text == null ? "{{data}}" : s.text, c)); },
    run: function (s, c) { return d.flows.run(s.flow, c.data); },
  };
  async function runSteps(name, def, data, ev) {
    var ctx = { data: data, event: ev, user: user(), store: storeData, vars: {}, result: null, route: d.router ? d.router.current : null };
    ctx.params = ctx.route ? ctx.route.params : {};
    if (!test(def["if"], ctx)) return null;
    if (typeof def["do"] === "function") return def["do"](ctx);
    var steps = Array.isArray(def["do"]) ? def["do"] : def["do"] ? [def["do"]] : [];
    for (var i = 0; i < steps.length; i++) {
      var s = steps[i];
      if (typeof s === "function") { ctx.result = await s(ctx); continue; }
      if (!test(s["if"], ctx)) continue;
      var fn = actions[s.action];
      if (!fn) { report("flujo " + name, new Error('Acción desconocida "' + s.action + '"')); continue; }
      try {
        ctx.result = await fn(s, ctx);
        if (s.save) ctx.vars[s.save] = ctx.result;
      } catch (e) {
        report("flujo " + name + " (paso " + (i + 1) + ": " + s.action + ")", e);
        if (def.onError === "continue" || s.onError === "continue") continue;
        if (s.errorText || def.errorText) notify(fill(s.errorText || def.errorText, ctx), "error");
        return null;
      }
    }
    return ctx.result;
  }
  d.flows = {
    on: function (ev, fn) {
      var h = { pattern: ev, fn: fn };
      handlers.push(h);
      if (/^webhook:/.test(ev) && started) d.webhooks._watch();
      return function () { handlers = handlers.filter(function (x) { return x !== h; }); };
    },
    once: function (ev, fn) { var off = d.flows.on(ev, function (a, b) { off(); return fn(a, b); }); return off; },
    emit: function (ev, data) {
      history.push({ event: ev, at: Date.now() });
      if (history.length > 100) history.shift();
      var list = handlers.filter(function (h) { return matches(h.pattern, ev); });
      return Promise.all(list.map(function (h) {
        return Promise.resolve().then(function () { return h.fn(data, ev); }).catch(function (e) { report("evento " + ev, e); });
      }));
    },
    define: function (name, def) {
      if (flowDefs[name] && flowDefs[name].off) flowDefs[name].off();
      var entry = { name: name, def: def, off: null };
      if (def.when) {
        var whens = Array.isArray(def.when) ? def.when : [def.when];
        var offs = whens.map(function (w) { return d.flows.on(w, function (data, ev) { return runSteps(name, def, data, ev); }); });
        entry.off = function () { offs.forEach(function (o) { o(); }); };
      }
      flowDefs[name] = entry;
      return d.flows;
    },
    run: function (name, data) {
      var f = flowDefs[name];
      if (!f) return Promise.reject(new Error('No existe el flujo "' + name + '"'));
      return runSteps(name, f.def, data, "run:" + name);
    },
    list: function () { return Object.keys(flowDefs).map(function (n) { var w = flowDefs[n].def.when; return { name: n, when: w || null }; }); },
    history: function () { return history.slice(); },
    actions: actions,
  };
  // <button data-flow="enviar_pedido" data-flow-data='{"id":3}'>
  document.addEventListener("click", function (e) {
    var el = e.target && e.target.closest ? e.target.closest("[data-flow]") : null;
    if (!el) return;
    e.preventDefault();
    d.flows.run(el.getAttribute("data-flow"), parseAttr(el.getAttribute("data-flow-data")) || {}).catch(function (err) { report("flujo", err); });
  });

  // ---------- datos dinámicos ----------
  var REST = K.rest, KEY = K.key;
  var ids = {};
  var dataCfg = (K.data && K.data.tables) || {};
  async function call(path, init, wantCount) {
    init = init || {};
    var headers = Object.assign({ apikey: KEY, "Content-Type": "application/json", Prefer: wantCount ? "count=exact" : "return=representation" }, init.headers || {});
    var r = await fetch(REST + "/" + path, Object.assign({}, init, { headers: headers }));
    var t = await r.text();
    var b = t ? JSON.parse(t) : null;
    if (!r.ok) throw new Error((b && b.message) || "Error " + r.status);
    if (!wantCount) return b;
    var range = r.headers.get("content-range") || "";
    var total = Number(range.split("/")[1]);
    return { body: b, total: Number.isFinite(total) ? total : (b || []).length };
  }
  async function tableId(name, quiet) {
    if (ids[name]) return ids[name];
    var t = await call("depof_db_tables?select=id&space_id=eq." + encodeURIComponent(SPACE) + "&name=eq." + encodeURIComponent(name));
    if (!t || !t[0]) {
      if (quiet) return null;
      throw new Error('No existe la tabla "' + name + '". Créala en Base de datos.');
    }
    return (ids[name] = t[0].id);
  }
  function flat(r) { return Object.assign({}, r.data || {}, { id: r.id, created_at: r.created_at, updated_at: r.updated_at }); }
  function rule(table, action) {
    var p = (dataCfg[table] && dataCfg[table].permissions) || {};
    return p[action] == null ? "all" : p[action];
  }
  function allowed(table, action, row) {
    var r = rule(table, action), u = user();
    if (r === "all") return true;
    if (r === "none") return false;
    if (r === "auth") return !!u;
    if (r === "owner") return !!u && (!row || row._owner === u.id);
    if (Array.isArray(r)) return !!u && r.map(function (x) { return String(x).toLowerCase(); }).indexOf(String(u.email || "").toLowerCase()) >= 0;
    return true;
  }
  function deny(table, action) {
    var r = rule(table, action);
    var why = r === "auth" ? "Inicia sesión para hacerlo." : r === "owner" ? "Solo quien lo creó puede hacerlo." : "No tienes permiso.";
    return new Error("Permiso denegado en " + table + " (" + action + "). " + why);
  }
  function qv(v) { return /[,()"\s]/.test(String(v)) ? '"' + String(v).replace(/"/g, '\\"') + '"' : String(v); }
  function filterPart(field, cond) {
    var isNum = function (v) { return typeof v === "number" || typeof v === "boolean"; };
    var col = function (v) { return (isNum(v) ? "data->" : "data->>") + field; };
    if (field === "id" || field === "created_at" || field === "updated_at") col = function () { return field; };
    if (cond === null) return [col("") + "=is.null"];
    if (typeof cond !== "object" || Array.isArray(cond)) {
      if (Array.isArray(cond)) return [col(cond[0]) + "=in.(" + cond.map(qv).join(",") + ")"];
      return [col(cond) + "=eq." + encodeURIComponent(String(cond))];
    }
    var out = [];
    var ops = { eq: "eq", neq: "neq", gt: "gt", gte: "gte", lt: "lt", lte: "lte" };
    Object.keys(cond).forEach(function (op) {
      var v = cond[op];
      if (ops[op]) out.push(col(v) + "=" + ops[op] + "." + encodeURIComponent(String(v)));
      else if (op === "like" || op === "contains") out.push("data->>" + field + "=ilike." + encodeURIComponent("*" + String(v).replace(/[*%]/g, "") + "*"));
      else if (op === "in") out.push(col((v || [])[0]) + "=in.(" + (v || []).map(qv).map(encodeURIComponent).join(",") + ")");
      else if (op === "exists") out.push("data->>" + field + (v ? "=not.is.null" : "=is.null"));
    });
    return out;
  }
  function relationsOf(table, include) {
    var rel = (dataCfg[table] && dataCfg[table].relations) || {};
    if (!include) return {};
    if (include === true) return rel;
    var out = {};
    if (Array.isArray(include)) include.forEach(function (k) { var p = String(k).split(":"); out[p[0]] = p[1] || rel[p[0]]; });
    else Object.keys(include).forEach(function (k) { out[k] = include[k] === true ? rel[k] : include[k]; });
    return out;
  }
  async function attach(table, rows, include) {
    var rels = relationsOf(table, include);
    await Promise.all(Object.keys(rels).map(async function (field) {
      var r = rels[field];
      if (!r) return;
      var def = typeof r === "string" ? { table: r } : r;
      if (def.many) {
        var parentIds = rows.map(function (x) { return x.id; });
        if (!parentIds.length) return;
        var childId = await tableId(def.table);
        var kids = (await call("depof_db_rows?select=*&table_id=eq." + childId + "&data->>" + def.field + "=in.(" + parentIds.map(qv).join(",") + ")&order=created_at&limit=1000")).map(flat);
        rows.forEach(function (row) { row[field] = kids.filter(function (k) { return String(k[def.field]) === String(row.id); }); });
        return;
      }
      var wanted = rows.map(function (x) { return x[field]; }).filter(function (v) { return v != null && v !== "" && typeof v !== "object"; });
      if (!wanted.length) return;
      var relId = await tableId(def.table);
      var uniq = wanted.filter(function (v, i) { return wanted.indexOf(v) === i; });
      var found = (await call("depof_db_rows?select=*&table_id=eq." + relId + "&id=in.(" + uniq.map(qv).join(",") + ")")).map(flat);
      var byId = {};
      found.forEach(function (f) { byId[f.id] = f; });
      rows.forEach(function (row) { if (byId[row[field]]) row[field] = byId[row[field]]; });
    }));
    return rows;
  }
  async function query(table, opts) {
    opts = opts || {};
    if (!allowed(table, "read")) throw deny(table, "read");
    var id = await tableId(table);
    var where = Object.assign({}, opts.where || {});
    if (rule(table, "read") === "owner" && user()) where._owner = user().id;
    var parts = ["select=*", "table_id=eq." + id];
    Object.keys(where).forEach(function (f) { parts = parts.concat(filterPart(f, where[f])); });
    var orders = [].concat(opts.order || (dataCfg[table] && dataCfg[table].order) || "created_at");
    parts.push("order=" + orders.map(function (o) {
      var desc = o.charAt(0) === "-", f = o.replace(/^-/, "");
      return (f === "created_at" || f === "updated_at" || f === "id" ? f : "data->" + f) + (desc ? ".desc" : ".asc");
    }).join(","));
    var perPage = Math.min(1000, Math.max(1, Number(opts.perPage) || 20));
    var page = Math.max(1, Number(opts.page) || 1);
    var search = opts.search != null ? String(opts.search).trim() : "";
    var searchIn = opts.searchIn || (dataCfg[table] && dataCfg[table].search);
    var rows, total;
    if (search && searchIn && searchIn.length) {
      var term = encodeURIComponent("*" + search.replace(/[*%,()]/g, "") + "*");
      parts.push("or=(" + [].concat(searchIn).map(function (f) { return "data->>" + f + ".ilike." + term; }).join(",") + ")");
    }
    if (search && !(searchIn && searchIn.length)) {
      // Sin campos indicados: busca en todo el contenido (hasta 1000 filas).
      var all = (await call("depof_db_rows?" + parts.join("&") + "&limit=1000")).map(flat);
      var low = search.toLowerCase();
      var hit = all.filter(function (r) { return JSON.stringify(r).toLowerCase().indexOf(low) >= 0; });
      total = hit.length;
      rows = hit.slice((page - 1) * perPage, page * perPage);
    } else {
      var res = await call("depof_db_rows?" + parts.join("&") + "&offset=" + (page - 1) * perPage + "&limit=" + perPage, {}, true);
      rows = (res.body || []).map(flat);
      total = res.total;
    }
    await attach(table, rows, opts.include);
    return { rows: rows, total: total, page: page, perPage: perPage, pages: Math.max(1, Math.ceil(total / perPage)) };
  }

  // ---------- tiempo real (Supabase Realtime, con respaldo por sondeo) ----------
  var rt = { ws: null, ref: 0, topics: {}, open: false, queue: [], failed: false };
  function rtSend(msg) {
    if (rt.open) rt.ws.send(JSON.stringify(msg)); else rt.queue.push(msg);
  }
  function rtConnect() {
    if (rt.ws || rt.failed || !K.ws || typeof WebSocket === "undefined") return;
    try { rt.ws = new WebSocket(K.ws + "?apikey=" + encodeURIComponent(KEY) + "&vsn=1.0.0"); } catch (e) { rt.failed = true; return; }
    rt.ws.onopen = function () {
      rt.open = true;
      rt.queue.splice(0).forEach(rtSend);
      rt.beat = setInterval(function () { rtSend({ topic: "phoenix", event: "heartbeat", payload: {}, ref: String(++rt.ref) }); }, 25000);
    };
    rt.ws.onmessage = function (m) {
      var msg; try { msg = JSON.parse(m.data); } catch (e) { return; }
      var t = rt.topics[msg.topic];
      if (!t) return;
      if (msg.event === "phx_reply" && msg.payload && msg.payload.status === "error") { t.fallback(); return; }
      if (msg.event === "system" && msg.payload && msg.payload.status === "error") { t.fallback(); return; }
      if (msg.event === "postgres_changes" && msg.payload && msg.payload.data) t.deliver(msg.payload.data);
    };
    rt.ws.onclose = function () {
      clearInterval(rt.beat);
      var topics = rt.topics; rt.ws = null; rt.open = false; rt.topics = {};
      Object.keys(topics).forEach(function (k) { topics[k].fallback(); });
    };
    rt.ws.onerror = function () { /* onclose hace el respaldo */ };
  }
  function poller(tid, emit) {
    var known = null, stop = false;
    async function tick() {
      if (stop) return;
      try {
        var list = await call("depof_db_rows?select=id,updated_at&table_id=eq." + tid + "&limit=1000");
        var now = {};
        list.forEach(function (r) { now[r.id] = r.updated_at; });
        if (known) {
          var changed = Object.keys(now).filter(function (k) { return known[k] !== now[k]; });
          var gone = Object.keys(known).filter(function (k) { return !(k in now); });
          if (changed.length) {
            var full = await call("depof_db_rows?select=*&id=in.(" + changed.join(",") + ")");
            full.forEach(function (r) { emit({ type: r.id in known ? "UPDATE" : "INSERT", record: r }); });
          }
          gone.forEach(function (k) { emit({ type: "DELETE", old_record: { id: k } }); });
        }
        known = now;
      } catch (e) { /* reintenta */ }
      if (!stop) setTimeout(tick, 4000);
    }
    tick();
    return function () { stop = true; };
  }
  async function subscribe(table, cb) {
    var tid = await tableId(table);
    var stopped = false, stopPoll = null, topic = "realtime:depof-" + tid + "-" + ++rt.ref;
    var seen = {};
    function deliver(p) {
      if (stopped) return;
      var rec = p.record || {}, old = p.old_record || {};
      if (p.type !== "DELETE" && rec.table_id !== tid) return;
      if (p.type === "DELETE" && !(old.id in seen) && old.table_id !== tid) return;
      var ev = { type: p.type, table: table, row: p.type === "DELETE" ? null : flat(rec), old: old && old.id ? old : null, id: rec.id || old.id };
      if (ev.row) seen[ev.row.id] = 1;
      if (ev.row && !allowed(table, "read", ev.row)) return;
      try { cb(ev); } catch (e) { report("tiempo real " + table, e); }
      d.flows.emit("db:change:" + table, ev);
    }
    // Ids de la tabla, para reconocer los borrados que llegan sin filtro.
    call("depof_db_rows?select=id&table_id=eq." + tid + "&limit=1000").then(function (l) { l.forEach(function (r) { seen[r.id] = 1; }); }).catch(function () {});
    function fallback() {
      if (stopped || stopPoll) return;
      delete rt.topics[topic];
      stopPoll = poller(tid, deliver);
    }
    if (K.ws && !rt.failed && typeof WebSocket !== "undefined") {
      rt.topics[topic] = { deliver: deliver, fallback: fallback };
      rtConnect();
      rtSend({ topic: topic, event: "phx_join", ref: String(++rt.ref), payload: { config: { broadcast: { self: false }, presence: { key: "" }, postgres_changes: [
        { event: "*", schema: "public", table: "depof_db_rows", filter: "table_id=eq." + tid },
        { event: "DELETE", schema: "public", table: "depof_db_rows" },
      ] } } });
    } else fallback();
    return function () {
      stopped = true;
      if (stopPoll) stopPoll();
      if (rt.topics[topic]) { delete rt.topics[topic]; rtSend({ topic: topic, event: "phx_leave", payload: {}, ref: String(++rt.ref) }); }
    };
  }

  var baseDb = d.db || {};
  d.data = {
    query: query,
    list: function (table, opts) { return query(table, Object.assign({ perPage: 1000 }, opts || {})).then(function (r) { return r.rows; }); },
    get: async function (table, id, opts) {
      var tid = await tableId(table);
      var r = await call("depof_db_rows?select=*&table_id=eq." + tid + "&id=eq." + encodeURIComponent(id));
      if (!r[0]) return null;
      var row = flat(r[0]);
      if (!allowed(table, "read", row)) throw deny(table, "read");
      return (await attach(table, [row], opts && opts.include))[0];
    },
    count: async function (table, where) { return (await query(table, { where: where, perPage: 1 })).total; },
    search: function (table, text, opts) { return query(table, Object.assign({}, opts || {}, { search: text })); },
    add: async function (table, data) {
      if (!allowed(table, "add")) throw deny(table, "add");
      var clean = Object.assign({}, data || {});
      delete clean.id; delete clean.created_at; delete clean.updated_at;
      if (user() && clean._owner == null) clean._owner = user().id;
      var tid = await tableId(table);
      var row = flat((await call("depof_db_rows", { method: "POST", body: JSON.stringify({ table_id: tid, space_id: SPACE, data: clean }) }))[0]);
      d.flows.emit("db:add:" + table, row);
      return row;
    },
    update: async function (table, id, data) {
      var tid = await tableId(table);
      var cur = await call("depof_db_rows?select=data&table_id=eq." + tid + "&id=eq." + encodeURIComponent(id));
      if (!cur[0]) throw new Error("Fila no encontrada");
      if (!allowed(table, "update", cur[0].data)) throw deny(table, "update");
      var clean = Object.assign({}, data || {});
      delete clean.id; delete clean.created_at; delete clean.updated_at; delete clean._owner;
      var row = flat((await call("depof_db_rows?id=eq." + encodeURIComponent(id), { method: "PATCH", body: JSON.stringify({ data: Object.assign({}, cur[0].data, clean) }) }))[0]);
      d.flows.emit("db:update:" + table, row);
      return row;
    },
    remove: async function (table, id) {
      var tid = await tableId(table);
      var cur = await call("depof_db_rows?select=data&table_id=eq." + tid + "&id=eq." + encodeURIComponent(id));
      if (cur[0] && !allowed(table, "remove", cur[0].data)) throw deny(table, "remove");
      await call("depof_db_rows?id=eq." + encodeURIComponent(id), { method: "DELETE", headers: { Prefer: "return=minimal" } });
      d.flows.emit("db:remove:" + table, { id: id });
      return true;
    },
    subscribe: subscribe,
    // Repite la consulta cada vez que cambian los datos: depof.data.live("posts", {perPage:10}, r => pintar(r.rows))
    live: function (table, opts, cb) {
      var stop = null, timer = null, done = false;
      function refresh() { query(table, opts).then(function (r) { if (!done) cb(r); }).catch(function (e) { report("datos " + table, e); }); }
      refresh();
      subscribe(table, function () { clearTimeout(timer); timer = setTimeout(refresh, 150); }).then(function (s) { if (done) s(); else stop = s; }).catch(function (e) { report("tiempo real " + table, e); });
      return function () { done = true; if (stop) stop(); };
    },
    can: function (action, table, row) { return allowed(table, action, row); },
    endpoint: function (table, id) { return K.endpoint + "/" + SPACE + "/data/" + table + (id ? "/" + id : ""); },
    tables: function () { return Object.keys(dataCfg); },
  };
  // depof.db conserva su API (list/add/update/remove) y gana permisos, eventos y las funciones nuevas.
  d.db = Object.assign({}, baseDb, {
    add: d.data.add, update: d.data.update, remove: d.data.remove,
    query: d.data.query, get: d.data.get, count: d.data.count, search: d.data.search,
    subscribe: d.data.subscribe, live: d.data.live,
  });

  // ---------- integraciones y API ----------
  var apis = {};
  var apiCache = {};
  async function doFetch(url, init, opts) {
    var tries = (opts.retry || 0) + 1, last;
    for (var i = 0; i < tries; i++) {
      var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, opts.timeout || 15000) : null;
      try {
        var res = await fetch(url, Object.assign({}, init, ctrl ? { signal: ctrl.signal } : {}));
        clearTimeout(timer);
        var text = await res.text();
        var body; try { body = text ? JSON.parse(text) : null; } catch (e) { body = text; }
        if (!res.ok) { last = new Error((body && (body.error || body.message)) || "HTTP " + res.status); last.status = res.status; last.body = body; if (res.status < 500) break; continue; }
        return body;
      } catch (e) { clearTimeout(timer); last = e.name === "AbortError" ? new Error("Tiempo de espera agotado") : e; }
      await new Promise(function (r) { setTimeout(r, 400 * (i + 1)); });
    }
    throw last;
  }
  d.api = {
    define: function (name, def) { apis[name] = def; return d.api; },
    list: function () { return Object.keys(apis); },
    call: async function (name, params) {
      var def = apis[name];
      if (!def) throw new Error('No existe la integración "' + name + '". Defínela en depof.api.json o con depof.api.define().');
      params = params || {};
      try {
        var result;
        if (typeof def === "function") result = await def(params, d);
        else {
          var ctx = { params: params, user: user(), store: storeData, space: SPACE };
          Object.keys(params).forEach(function (k) { if (!(k in ctx)) ctx[k] = params[k]; });
          var url = tpl(def.url, ctx, true).replace(/\{\{\s*[\w.$]+\s*\}\}/g, "");
          var method = (def.method || "GET").toUpperCase();
          var key = method + " " + url + " " + JSON.stringify(def.body ? fill(def.body, ctx) : null);
          if (def.cache && apiCache[key] && apiCache[key].until > Date.now()) return apiCache[key].value;
          var headers = fill(def.headers || {}, ctx);
          var init = { method: method, headers: headers };
          if (def.body != null && method !== "GET") {
            init.body = typeof def.body === "string" ? tpl(def.body, ctx, true) : JSON.stringify(fill(def.body, ctx));
            if (!headers["Content-Type"] && !headers["content-type"]) headers["Content-Type"] = "application/json";
          }
          result = await doFetch(url, init, def);
          if (def.pick) result = get(result, def.pick);
          if (def.map && Array.isArray(result)) result = result.map(function (item) { return fill(def.map, item); });
          if (def.cache) apiCache[key] = { value: result, until: Date.now() + Number(def.cache) * 1000 };
        }
        d.flows.emit("api:" + name + ":ok", result);
        return result;
      } catch (e) {
        d.flows.emit("api:" + name + ":error", { message: e.message, status: e.status });
        throw e;
      }
    },
    fetch: function (url, init, opts) { return doFetch(url, init || {}, opts || {}); },
    endpoint: function (table, id) { return d.data.endpoint(table, id); },
  };
  // IA con la clave guardada del espacio (proxy oficial de Depof: la clave nunca llega al navegador).
  d.ai = {
    chat: async function (input, opts) {
      opts = opts || {};
      var messages = Array.isArray(input) ? input : [{ role: "user", content: String(input) }];
      if (opts.system) messages = [{ role: "system", content: opts.system }].concat(messages);
      var data = await doFetch(K.aiProxy, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        spaceId: SPACE, keyName: opts.keyName || "GROQ_API_KEY", provider: opts.provider || "groq",
        model: opts.model || "openai/gpt-oss-20b", messages: messages,
      }) }, { timeout: opts.timeout || 60000 });
      return (data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "";
    },
  };

  // ---------- webhooks ----------
  var hookWatch = null;
  d.webhooks = {
    url: function (name) { return K.endpoint + "/" + SPACE + "/hook/" + name; },
    on: function (name, fn) { var off = d.flows.on("webhook:" + name, fn); d.webhooks._watch(); return off; },
    list: async function (name) {
      var r = await query("webhooks", { where: name ? { hook: name } : {}, order: "-created_at", perPage: 50 }).catch(function () { return { rows: [] }; });
      return r.rows.map(function (row) { var p = row.payload; try { p = JSON.parse(p); } catch (e) { /* texto */ } return Object.assign({}, row, { payload: p }); });
    },
    _watch: function () {
      if (hookWatch || !SPACE) return;
      hookWatch = true;
      (async function wait() {
        var tid = await tableId("webhooks", true).catch(function () { return null; });
        if (!tid) { hookWatch = null; setTimeout(function () { if (handlers.some(function (h) { return /^webhook:/.test(h.pattern); })) d.webhooks._watch(); }, 10000); return; }
        subscribe("webhooks", function (ev) {
          if (ev.type !== "INSERT" || !ev.row) return;
          var p = ev.row.payload; try { p = JSON.parse(p); } catch (e) { /* texto */ }
          d.flows.emit("webhook:" + ev.row.hook, { payload: p, query: ev.row.query, method: ev.row.method, id: ev.row.id, received_at: ev.row.received_at });
        });
      })();
    },
  };

  // ---------- componentes reutilizables ----------
  var comps = {};
  function tagFor(name) {
    var n = String(name).trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
    return n.indexOf("-") > 0 ? n : "c-" + n;
  }
  function parseComponentFile(html) {
    var doc = new DOMParser().parseFromString("<body>" + html + "</body>", "text/html");
    var style = Array.prototype.map.call(doc.querySelectorAll("style"), function (s) { s.remove(); return s.textContent; }).join("\n");
    var script = Array.prototype.map.call(doc.querySelectorAll("script"), function (s) { s.remove(); return s.textContent; }).join("\n");
    var t = doc.querySelector("template");
    return { template: t ? t.innerHTML : doc.body.innerHTML, style: style, script: script };
  }
  d.component = function (name, def) {
    if (typeof def === "string") def = { template: def };
    var tag = tagFor(name);
    var entry = comps[tag] = { name: name, tag: tag, def: def, instances: new Set() };
    if (def.style && !document.querySelector('style[data-depof-component="' + tag + '"]')) {
      var st = document.createElement("style");
      st.setAttribute("data-depof-component", tag);
      st.textContent = def.style;
      document.head.appendChild(st);
    }
    var props = (String(def.template || "").match(/\{\{\{?\s*(?:props\.)?([\w-]+)/g) || []).map(function (m) { return m.replace(/[{\s]/g, "").replace(/^props\./, "").toLowerCase(); });
    if (customElements.get(tag)) { refreshAll(tag); return tag; }
    var C = function () { return Reflect.construct(HTMLElement, [], C); };
    C.prototype = Object.create(HTMLElement.prototype);
    C.prototype.constructor = C;
    Object.setPrototypeOf(C, HTMLElement);
    Object.defineProperty(C, "observedAttributes", { get: function () { return (def.props || props).concat([]); } });
    C.prototype.connectedCallback = function () {
      if (!this.__depof) { this.__depof = { inner: this.innerHTML }; }
      comps[tag].instances.add(this);
      renderComponent(this, tag);
    };
    C.prototype.disconnectedCallback = function () { comps[tag].instances.delete(this); };
    C.prototype.attributeChangedCallback = function () { if (this.__depof && this.__depof.rendered) renderComponent(this, tag); };
    try { customElements.define(tag, C); } catch (e) { report("componente " + tag, e); }
    return tag;
  };
  function renderComponent(el, tag) {
    var c = comps[tag]; if (!c) return;
    var props = {};
    Array.prototype.forEach.call(el.attributes, function (a) {
      var k = a.name.replace(/^data-/, "").replace(/-([a-z])/g, function (_, ch) { return ch.toUpperCase(); });
      props[k] = parseAttr(a.value);
      props[a.name] = props[k];
    });
    var ctx = Object.assign({}, props, { props: props, user: user(), store: storeData, params: d.router.current.params, query: d.router.current.query });
    var holder = document.createElement("div");
    holder.innerHTML = el.__depof.inner;
    var html = tpl(c.def.template || "", ctx);
    html = html.replace(/<slot\s+name=["']([^"']+)["'][^>]*>([\s\S]*?)<\/slot>/gi, function (_, n, fallback) {
      var parts = holder.querySelectorAll('[slot="' + n + '"]');
      return parts.length ? Array.prototype.map.call(parts, function (p) { return p.outerHTML; }).join("") : fallback;
    });
    Array.prototype.forEach.call(holder.querySelectorAll("[slot]"), function (p) { p.remove(); });
    html = html.replace(/<slot\s*\/?>(?:([\s\S]*?)<\/slot>)?/gi, function (_, fallback) { return holder.innerHTML.trim() ? holder.innerHTML : fallback || ""; });
    el.innerHTML = html;
    el.__depof.rendered = true;
    var setup = c.def.setup || (c.def.script ? new Function("el", "props", "depof", c.def.script) : null);
    if (setup) { try { setup.call(el, el, props, d); } catch (e) { report("componente " + tag, e); } }
  }
  function refreshAll(tag) { if (comps[tag]) comps[tag].instances.forEach(function (el) { renderComponent(el, tag); }); }
  d.component.update = function (name, def) { var tag = tagFor(name); if (!comps[tag]) return d.component(name, def); comps[tag].def = typeof def === "string" ? { template: def } : def; refreshAll(tag); return tag; };
  d.component.list = function () { return Object.keys(comps).map(function (t) { return { name: comps[t].name, tag: t, instances: comps[t].instances.size }; }); };

  // <depof-list table="productos" per-page="12" order="-created_at" search="#buscar" live>
  //   <template>{{nombre}} · {{precio}} €</template>
  // </depof-list>
  if (!customElements.get("depof-list")) {
    var L = function () { return Reflect.construct(HTMLElement, [], L); };
    L.prototype = Object.create(HTMLElement.prototype);
    L.prototype.constructor = L;
    Object.setPrototypeOf(L, HTMLElement);
    L.prototype.connectedCallback = function () {
      var self = this;
      if (self.__list) return;
      var tpls = self.querySelectorAll("template");
      var item = "", empty = "<p style=\"opacity:.7\">No hay datos todavía.</p>", loading = "<p style=\"opacity:.7\">Cargando…</p>";
      Array.prototype.forEach.call(tpls, function (t) {
        if (t.hasAttribute("data-empty")) empty = t.innerHTML;
        else if (t.hasAttribute("data-loading")) loading = t.innerHTML;
        else item = t.innerHTML;
      });
      if (!item) item = "<pre style=\"white-space:pre-wrap\">{{$json}}</pre>";
      self.__list = { item: item, empty: empty, loading: loading, page: 1, stop: null };
      self.innerHTML = "";
      var list = document.createElement("div");
      list.className = self.getAttribute("list-class") || "depof-list-items";
      var pager = document.createElement("nav");
      pager.className = "depof-list-pager";
      pager.setAttribute("aria-label", "Paginación");
      pager.style.cssText = "display:flex;gap:8px;align-items:center;justify-content:center;margin-top:12px;font:500 14px system-ui";
      self.append(list, pager);
      self.__list.el = list; self.__list.pager = pager;
      var sel = self.getAttribute("search");
      if (sel) {
        var t;
        document.addEventListener("input", function (e) { if (e.target && e.target.matches && e.target.matches(sel)) { clearTimeout(t); t = setTimeout(function () { self.__list.page = 1; self.load(); }, 250); } });
      }
      self.load();
      if (self.hasAttribute("live")) {
        var tm;
        subscribe(self.getAttribute("table"), function () { clearTimeout(tm); tm = setTimeout(function () { self.load(true); }, 150); })
          .then(function (s) { self.__list.stop = s; }).catch(function (e) { report("depof-list", e); });
      }
    };
    L.prototype.disconnectedCallback = function () { if (this.__list && this.__list.stop) this.__list.stop(); };
    L.prototype.load = function (quiet) {
      var self = this, st = self.__list;
      if (!quiet) st.el.innerHTML = st.loading;
      var sel = self.getAttribute("search");
      var input = sel ? document.querySelector(sel) : null;
      var opts = {
        where: parseAttr(self.getAttribute("where")) || {},
        order: self.getAttribute("order") || undefined,
        perPage: Number(self.getAttribute("per-page")) || 20,
        page: st.page,
        search: input ? input.value : self.getAttribute("q") || "",
        searchIn: self.getAttribute("search-in") ? self.getAttribute("search-in").split(",").map(function (s) { return s.trim(); }) : undefined,
        include: parseAttr(self.getAttribute("include")) || undefined,
      };
      if (typeof opts.include === "string") opts.include = opts.include.split(",").map(function (s) { return s.trim(); });
      query(self.getAttribute("table"), opts).then(function (r) {
        st.el.innerHTML = r.rows.length ? r.rows.map(function (row, i) {
          return tpl(st.item, Object.assign({}, row, { $index: i + 1 + (r.page - 1) * r.perPage, $json: JSON.stringify(row, null, 2), $row: row, user: user() }));
        }).join("") : st.empty;
        st.pager.innerHTML = "";
        if (r.pages > 1) {
          var mk = function (txt, page, dis) {
            var b = document.createElement("button"); b.type = "button"; b.textContent = txt; b.disabled = dis;
            b.style.cssText = "padding:6px 12px;border-radius:999px;border:1px solid currentColor;background:transparent;color:inherit;cursor:pointer;opacity:" + (dis ? ".4" : "1");
            b.onclick = function () { st.page = page; self.load(); };
            return b;
          };
          var info = document.createElement("span"); info.textContent = "Página " + r.page + " de " + r.pages;
          st.pager.append(mk("‹ Anterior", r.page - 1, r.page <= 1), info, mk("Siguiente ›", r.page + 1, r.page >= r.pages));
        }
        self.dispatchEvent(new CustomEvent("depof:loaded", { detail: r }));
      }).catch(function (e) {
        st.el.innerHTML = '<p style="color:#dc2626">' + esc(e.message) + "</p>";
        report("depof-list", e);
      });
    };
    L.prototype.reload = function () { this.load(); };
    customElements.define("depof-list", L);
  }

  // <form data-depof-form="mensajes" data-go="/gracias" data-notify="¡Enviado!">…</form>
  document.addEventListener("submit", function (e) {
    var f = e.target;
    if (!f || !f.hasAttribute || !f.hasAttribute("data-depof-form")) return;
    e.preventDefault();
    var table = f.getAttribute("data-depof-form");
    var out = {};
    Array.prototype.forEach.call(f.elements, function (el) {
      if (!el.name || el.disabled || el.type === "submit" || el.type === "button") return;
      if ((el.type === "checkbox")) out[el.name] = el.checked;
      else if (el.type === "radio") { if (el.checked) out[el.name] = el.value; }
      else if (el.type === "number" || el.type === "range") out[el.name] = el.value === "" ? null : Number(el.value);
      else out[el.name] = el.value;
    });
    var btn = f.querySelector('[type="submit"]');
    if (btn) btn.disabled = true;
    d.data.add(table, out).then(function (row) {
      if (f.getAttribute("data-notify")) notify(f.getAttribute("data-notify"), "ok");
      if (!f.hasAttribute("data-keep")) f.reset();
      f.dispatchEvent(new CustomEvent("depof:saved", { detail: row, bubbles: true }));
      if (f.getAttribute("data-go")) d.router.go(tpl(f.getAttribute("data-go"), row, true));
    }).catch(function (err) { notify(err.message, "error"); report("formulario " + table, err); })
      .then(function () { if (btn) btn.disabled = false; });
  });

  // ---------- router: varias páginas, rutas dinámicas y privadas ----------
  var routes = [];
  var guards = [];
  var leaveFns = [];
  var routeSubs = [];
  var notFound = null;
  var memoryPath = null;
  var original = null;
  var pageBox = null;
  function compile(path) {
    var keys = [];
    var norm = ("/" + String(path).replace(/^#?\/?/, "")).replace(/\/+$/, "") || "/";
    var re = norm === "*" || norm === "/*" ? "^.*$" : "^" + norm.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\/:([\w]+)\\\?/g, function (_, k) { keys.push(k); return "(?:/([^/]+))?"; })
      .replace(/:([\w]+)/g, function (_, k) { keys.push(k); return "([^/]+)"; }).replace(/\\\*$|\*$/, "(.*)") + "/?$";
    return { path: norm, re: new RegExp(re), keys: keys };
  }
  function pageMeta(html) {
    var doc = new DOMParser().parseFromString(html, "text/html");
    var meta = function (n) { var m = doc.querySelector('meta[name="depof:' + n + '"]'); return m ? m.getAttribute("content") || "true" : null; };
    return { privateRule: meta("private"), redirect: meta("redirect"), title: (doc.querySelector("title") || {}).textContent || null };
  }
  function addRoute(path, def) {
    if (typeof def === "string") def = { html: def };
    if (typeof def === "function") def = { render: def };
    var c = compile(path);
    var meta = def.html ? pageMeta(def.html) : {};
    var r = Object.assign({}, def, c, {
      privateRule: def["private"] != null ? (def["private"] === true ? "true" : def["private"]) : meta.privateRule,
      redirect: def.redirect || meta.redirect,
      title: def.title || meta.title,
    });
    routes = routes.filter(function (x) { return x.path !== c.path; });
    routes.push(r);
    // Las rutas fijas ganan a las dinámicas.
    routes.sort(function (a, b) { return (a.keys.length - b.keys.length) || (b.path.length - a.path.length); });
    if (started) render();
    return r;
  }
  function currentLocation() {
    var raw = memoryPath;
    if (raw == null) { try { raw = location.hash.charAt(1) === "/" ? location.hash.slice(1) : "/"; } catch (e) { raw = "/"; } }
    var qi = raw.indexOf("?");
    var path = (qi >= 0 ? raw.slice(0, qi) : raw).replace(/\/+$/, "") || "/";
    var query = {};
    if (qi >= 0) raw.slice(qi + 1).split("&").forEach(function (p) { if (!p) return; var kv = p.split("="); query[decodeURIComponent(kv[0])] = decodeURIComponent((kv[1] || "").replace(/\+/g, " ")); });
    return { path: path, query: query };
  }
  function findRoute(path) {
    for (var i = 0; i < routes.length; i++) {
      var m = routes[i].re.exec(path);
      if (m) {
        var params = {};
        routes[i].keys.forEach(function (k, j) { params[k] = m[j + 1] == null ? undefined : decodeURIComponent(m[j + 1]); });
        return { route: routes[i], params: params };
      }
    }
    return null;
  }
  function outlet() { return document.querySelector("depof-outlet, [data-depof-outlet], #depof-outlet"); }
  function setVisibleOriginal(visible) {
    if (!original) return;
    original.forEach(function (o) { if (o.el.style) o.el.style.display = visible ? o.display : "none"; });
    if (pageBox) pageBox.style.display = visible ? "none" : "";
  }
  function runScripts(container, file) {
    Array.prototype.forEach.call(container.querySelectorAll("script"), function (old) {
      var s = document.createElement("script");
      Array.prototype.forEach.call(old.attributes, function (a) { s.setAttribute(a.name, a.value); });
      var type = (old.getAttribute("type") || "").toLowerCase();
      var classic = !type || type === "text/javascript" || type === "application/javascript";
      s.textContent = classic && old.textContent.trim() ? "{\n" + old.textContent + "\n}\n//# sourceURL=" + (file || "pagina") : old.textContent;
      old.replaceWith(s);
    });
  }
  var rendering = 0;
  async function render() {
    var token = ++rendering;
    var loc = currentLocation();
    var from = d.router.current;
    var found = findRoute(loc.path);
    var route = found ? found.route : null;
    var params = found ? found.params : {};
    var to = { path: loc.path, params: params, query: loc.query, route: route ? route.path : null, file: route ? route.file : null };
    for (var g = 0; g < guards.length; g++) {
      var res;
      try { res = await guards[g](to, from); } catch (e) { report("guard", e); res = true; }
      if (res === false) return;
      if (typeof res === "string" && res !== loc.path) return d.router.go(res, { replace: true });
    }
    if (token !== rendering) return;
    leaveFns.splice(0).forEach(function (fn) { try { fn(); } catch (e) { report("onLeave", e); } });
    document.querySelectorAll("[data-depof-page-style]").forEach(function (n) { n.remove(); });
    d.router.current = to;
    d.router.params = params;
    d.router.query = loc.query;
    d.page = { path: to.path, params: params, query: loc.query, onLeave: function (fn) { leaveFns.push(fn); } };

    var target = outlet();
    // Sin página para "/", el inicio es el contenido original de index.html (con sus eventos intactos).
    var isHome = loc.path === "/" && !route;
    if (!target) {
      if (isHome) { setVisibleOriginal(true); afterRender(to, from); return; }
      if (!pageBox) { pageBox = document.createElement("main"); pageBox.id = "depof-page"; document.body.appendChild(pageBox); }
      setVisibleOriginal(false);
      target = pageBox;
    } else if (isHome) {
      if (target.__depofHome != null && target.__depofShowing !== "/") { target.innerHTML = target.__depofHome; runScripts(target, "index.html"); }
      target.__depofShowing = "/";
      afterRender(to, from);
      return;
    }
    if (target !== pageBox) {
      if (target.__depofHome == null) target.__depofHome = target.innerHTML;
      target.__depofShowing = loc.path;
    }

    var priv = route && route.privateRule && route.privateRule !== "false";
    if (priv && !user()) {
      if (route.redirect) return d.router.go(route.redirect, { replace: true });
      target.innerHTML = '<section style="max-width:420px;margin:12vh auto;padding:28px;border-radius:20px;text-align:center;font:16px/1.5 system-ui;box-shadow:0 20px 60px rgba(0,0,0,.15)"><div style="font-size:40px">🔒</div><h2 style="margin:8px 0">Página privada</h2><p style="opacity:.75">Inicia sesión para ver esta página.</p></section>';
      afterRender(to, from); return;
    }
    if (priv && route.privateRule !== "true" && user()) {
      var list = route.privateRule.split(",").map(function (s) { return s.trim().toLowerCase(); });
      if (list.indexOf(String(user().email || "").toLowerCase()) < 0) {
        target.innerHTML = '<section style="max-width:420px;margin:12vh auto;padding:28px;text-align:center;font:16px/1.5 system-ui"><div style="font-size:40px">⛔</div><h2>Sin acceso</h2><p style="opacity:.75">Tu cuenta no tiene permiso para esta página.</p></section>';
        afterRender(to, from); return;
      }
    }
    var ctx = { params: params, query: loc.query, user: user(), store: storeData, path: loc.path };
    try {
      if (!route) {
        if (notFound) { mountHtml(target, notFound.html, ctx, notFound.file); }
        else target.innerHTML = '<section style="max-width:480px;margin:12vh auto;text-align:center;font:16px/1.5 system-ui"><div style="font-size:48px;font-weight:800">404</div><p style="opacity:.75">No existe la página <b>' + esc(loc.path) + '</b>.</p><a href="#/" style="color:inherit">Volver al inicio</a></section>';
      } else if (route.render) {
        var out = await route.render(ctx, target);
        if (token !== rendering) return;
        if (typeof out === "string") target.innerHTML = out;
        else if (out && out.nodeType) target.replaceChildren(out);
      } else mountHtml(target, route.html, ctx, route.file);
    } catch (e) {
      report("página " + loc.path, e);
      target.innerHTML = '<pre style="color:#dc2626;padding:16px;white-space:pre-wrap">' + esc(e.stack || e.message) + "</pre>";
    }
    if (route && route.title) document.title = route.title;
    afterRender(to, from);
  }
  function mountHtml(target, html, ctx, file) {
    var doc = new DOMParser().parseFromString(html, "text/html");
    Array.prototype.forEach.call(doc.head.querySelectorAll("style, link[rel=stylesheet]"), function (n) {
      var c = n.cloneNode(true); c.setAttribute("data-depof-page-style", ""); document.head.appendChild(c);
    });
    // Solo se rellenan {{params.*}}, {{query.*}}, {{user.*}} y {{store.*}}: el resto del HTML queda igual.
    var body = doc.body.innerHTML.replace(/\{\{\{?\s*((?:params|query|user|store|path)(?:\.[\w$]+)*)\s*\}?\}\}/g, function (_, p) { return esc(show(get(ctx, p))); });
    target.innerHTML = body;
    runScripts(target, file);
  }
  function afterRender(to, from) {
    try { window.scrollTo(0, 0); } catch (e) { /* */ }
    document.querySelectorAll("a[href], [data-go]").forEach(function (a) {
      var p = linkPath(a);
      var on = p != null && (p === to.path || (p !== "/" && to.path.indexOf(p + "/") === 0));
      a.classList.toggle("depof-active", on);
      if (on && p === to.path) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    bindStore();
    routeSubs.forEach(function (fn) { try { fn(to, from); } catch (e) { report("onChange", e); } });
    d.flows.emit("route:change", { path: to.path, params: to.params, query: to.query, from: from ? from.path : null });
  }
  var fileRoutes = {};
  function linkPath(a) {
    if (a.hasAttribute("data-go")) return a.getAttribute("data-go").split("?")[0];
    var href = a.getAttribute("href");
    if (!href || a.target === "_blank" || a.hasAttribute("download")) return null;
    if (/^(?:[a-z]+:|\/\/)/i.test(href)) return null;
    if (href.indexOf("#/") === 0) return href.slice(1).split("?")[0].replace(/\/+$/, "") || "/";
    if (href.charAt(0) === "#") return null;
    var clean = href.replace(/^\.\//, "").replace(/^\//, "").split(/[?#]/)[0];
    if (fileRoutes[clean]) return fileRoutes[clean];
    if (href.charAt(0) === "/") { var p = href.split(/[?#]/)[0].replace(/\/+$/, "") || "/"; return findRoute(p) || p === "/" ? p : null; }
    return null;
  }
  document.addEventListener("click", function (e) {
    if (!started || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest ? e.target.closest("a[href], [data-go]") : null;
    if (!a || a.hasAttribute("data-flow")) return;
    var p = linkPath(a);
    if (p == null) return;
    if (a.tagName === "FORM") return;
    e.preventDefault();
    var raw = a.hasAttribute("data-go") ? a.getAttribute("data-go") : a.getAttribute("href");
    var q = raw.indexOf("?") >= 0 ? raw.slice(raw.indexOf("?")) : "";
    d.router.go(p + q);
  });
  window.addEventListener("hashchange", function () { if (started && memoryPath == null) render(); });
  d.router = {
    current: { path: "/", params: {}, query: {} },
    params: {}, query: {},
    go: function (path, opts) {
      path = String(path || "/");
      if (path.charAt(0) === "#") path = path.slice(1);
      if (path.charAt(0) !== "/") path = "/" + path;
      if (memoryPath == null) {
        try {
          if (opts && opts.replace) location.replace("#" + path); else location.hash = "#" + path;
          var now = location.hash;
          try { now = decodeURI(now); } catch (e) { /* */ }
          if (now === "#" + path || location.hash === "#" + path) return Promise.resolve();
        } catch (e) { /* sin hash: memoria */ }
      }
      memoryPath = path;
      return render();
    },
    back: function () { try { history.back(); } catch (e) { /* */ } },
    add: addRoute,
    remove: function (path) { var c = compile(path); routes = routes.filter(function (r) { return r.path !== c.path; }); },
    routes: function () { return routes.map(function (r) { return { path: r.path, file: r.file || null, private: !!(r.privateRule && r.privateRule !== "false"), module: r.module || null }; }); },
    guard: function (fn) { guards.push(fn); return function () { guards = guards.filter(function (g) { return g !== fn; }); }; },
    onChange: function (fn) { routeSubs.push(fn); return function () { routeSubs = routeSubs.filter(function (g) { return g !== fn; }); }; },
    link: function (path) { return "#" + path; },
    refresh: function () { return render(); },
  };

  // ---------- módulos ----------
  var modules = {};
  function moduleCtx(m) {
    var ns = function (k) { return m.name + "." + k; };
    return {
      name: m.name, config: m.def.config || {},
      store: {
        get: function (k, def) { return d.store.get(ns(k), def); },
        set: function (k, v) { return d.store.set(ns(k), v); },
        subscribe: function (k, fn) { return d.store.subscribe(ns(k), fn); },
      },
      on: d.flows.on, emit: d.flows.emit, flow: d.flows.define,
      route: function (p, def) { var r = addRoute(p, def); r.module = m.name; return r; },
      component: d.component, data: d.data, db: d.db, api: d.api, ai: d.ai, router: d.router, notify: notify,
      use: function (name) { return modules[name] ? modules[name].exports : undefined; },
    };
  }
  async function startModules() {
    var pending = Object.keys(modules).filter(function (n) { return modules[n].status === "registrado"; });
    var progress = true;
    while (pending.length && progress) {
      progress = false;
      for (var i = 0; i < pending.length; i++) {
        var m = modules[pending[i]];
        var deps = m.def.depends || [];
        var bad = deps.filter(function (x) { return !modules[x] || modules[x].status === "error" || modules[x].status === "bloqueado"; });
        if (bad.length && deps.every(function (x) { return !modules[x] || modules[x].status !== "registrado"; })) {
          m.status = "bloqueado"; m.error = "Depende de " + bad.join(", ") + ", que no está activo.";
          report("módulo " + m.name, new Error(m.error)); progress = true; continue;
        }
        if (deps.some(function (x) { return modules[x] && modules[x].status !== "activo"; })) continue;
        progress = true;
        await startModule(m);
      }
      pending = pending.filter(function (n) { return modules[n].status === "registrado"; });
    }
    pending.forEach(function (n) { modules[n].status = "bloqueado"; modules[n].error = "Dependencia circular o que falta."; report("módulo " + n, new Error(modules[n].error)); });
  }
  async function startModule(m) {
    m.status = "iniciando";
    var ctx = moduleCtx(m);
    try {
      var def = m.def;
      Object.keys(def.routes || {}).forEach(function (p) { ctx.route(p, def.routes[p]); });
      Object.keys(def.components || {}).forEach(function (n) { d.component(n, def.components[n]); });
      Object.keys(def.flows || {}).forEach(function (n) { d.flows.define(n, def.flows[n]); });
      Object.keys(def.on || {}).forEach(function (ev) { d.flows.on(ev, def.on[ev]); });
      Object.keys(def.api || {}).forEach(function (n) { d.api.define(n, def.api[n]); });
      if (def.setup) m.exports = await def.setup(ctx);
      if (m.exports === undefined) m.exports = def.exports;
      m.status = "activo";
      d.flows.emit("module:ready:" + m.name, { name: m.name });
    } catch (e) {
      m.status = "error"; m.error = e.message;
      report("módulo " + m.name + " (los demás siguen funcionando)", e);
      d.flows.emit("module:error:" + m.name, { name: m.name, message: e.message });
    }
  }
  d.module = function (name, def) {
    if (typeof def === "function") def = { setup: def };
    modules[name] = { name: name, def: def || {}, status: "registrado", exports: undefined };
    if (started) startModules();
    return d;
  };
  d.modules = {
    list: function () { return Object.keys(modules).map(function (n) { return { name: n, status: modules[n].status, error: modules[n].error || null, depends: modules[n].def.depends || [] }; }); },
    get: function (n) { return modules[n] ? modules[n].exports : undefined; },
  };

  // ---------- arranque ----------
  d.app = {
    kit: true, version: "1V", spaceId: SPACE,
    ready: function (fn) { if (started) setTimeout(fn, 0); else readyFns.push(fn); },
    errors: function () { return errors.slice(); },
    info: function () {
      return { version: "1V", routes: d.router.routes(), modules: d.modules.list(), components: d.component.list(), flows: d.flows.list(), apis: d.api.list(), tables: d.data.tables(), errors: errors.slice() };
    },
    start: async function () {
      if (started) return;
      (K.configErrors || []).forEach(function (m) { report("configuración", new Error(m)); });
      // Páginas de archivos: pages/*.html y otros .html del espacio.
      (K.pages || []).forEach(function (p) {
        if (p.notFound) { notFound = p; return; }
        addRoute(p.route, { html: p.html, file: p.file });
        fileRoutes[p.file] = p.route;
        fileRoutes[p.file.replace(/^pages\//, "")] = fileRoutes[p.file.replace(/^pages\//, "")] || p.route;
      });
      fileRoutes["index.html"] = "/";
      (K.components || []).forEach(function (c) {
        try { d.component(c.name, parseComponentFile(c.html)); } catch (e) { report("componente " + c.file, e); }
      });
      (K.flows || []).forEach(function (f, i) { try { d.flows.define(f.name || "flujo_" + (i + 1), f); } catch (e) { report("flujo", e); } });
      Object.keys(K.apis || {}).forEach(function (n) { d.api.define(n, K.apis[n]); });
      if (K.mode !== "react" && !outlet() && document.body) {
        original = Array.prototype.filter.call(document.body.children, function (el) { return el.tagName !== "SCRIPT" && el.id !== "depof-toasts"; })
          .map(function (el) { return { el: el, display: el.style.display }; });
      }
      started = true;
      await startModules();
      var u = user();
      if (d.auth && typeof d.auth.signOut === "function" && !d.auth.__kit) {
        var so = d.auth.signOut;
        d.auth.signOut = function () { var a = arguments, t = this; return Promise.resolve(d.flows.emit("auth:signout", { user: user() })).then(function () { return so.apply(t, a); }); };
        d.auth.__kit = true;
      }
      if (u) {
        d.flows.emit("auth:signin", { user: u });
        var flag = "depof-signup:" + SPACE + ":" + u.id;
        var fresh = u.created_at && Date.now() - new Date(u.created_at).getTime() < 10 * 60 * 1000;
        if (fresh && !safeStorage.get(flag)) { safeStorage.set(flag, "1"); d.flows.emit("auth:signup", { user: u }); }
      }
      if (handlers.some(function (h) { return /^webhook:/.test(h.pattern); })) d.webhooks._watch();
      if (K.mode !== "react") await render(); else bindStore();
      readyFns.splice(0).forEach(function (fn) { try { fn(d); } catch (e) { report("ready", e); } });
      d.flows.emit("app:ready", { version: "1V" });
    },
  };
})();
