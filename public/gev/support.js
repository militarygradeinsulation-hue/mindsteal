/*
 * Standalone runtime for the MindPrint Omni View mockups (*.dc.html).
 * The mockups were authored for Claude's design canvas, whose pages load
 * "./support.js". This file plays that role outside the canvas so the exact
 * mockup source runs in any browser from a static server.
 *
 * Template features supported (all the mockups use):
 *   <x-dc> root, <helmet> (moved into <head>), {{path}} bindings in text and
 *   attributes, on<Event>="{{fn}}" handlers, ref="{{fn}}", <sc-for list as>,
 *   <sc-if value>, and one <script type="text/x-dc" data-dc-script> that
 *   defines `class Component extends DCLogic` with renderVals(), setState(),
 *   componentDidMount() and componentWillUnmount().
 * Props come from data-props defaults; ?mode=flir style query values override.
 */
(function () {
  "use strict";
  // Live data from the MINDPRINT app (same origin only), sent by the parent page.
  window.__MP_LIVE = window.__MP_LIVE || {};
  // Screens write to the profile's shared learning loop through the gated parent app only.
  var inFrame = window.parent !== window && /[?&]live=1\b/.test(location.search);
  // Results a screen wants the dashboard's live feed to show (no profile data is written).
  window.__mpEvent = function (ev) { if (inFrame) window.parent.postMessage(Object.assign({}, ev, { type: "mp-gev-event" }), location.origin); };
  // Tile mode (the One View dashboard): draw at about 11 frames a second so nine screens can run at once.
  window.__mpTile = /[?&]tile=1\b/.test(location.search);
  var rafNative = window.requestAnimationFrame.bind(window), cafNative = window.cancelAnimationFrame.bind(window), OFF = 1e9;
  window.requestAnimationFrame = function (cb) { if (window.__mpTile) return OFF + setTimeout(function () { cb(performance.now()); }, 90); return rafNative(cb); };
  window.cancelAnimationFrame = function (id) { if (id >= OFF) clearTimeout(id - OFF); else cafNative(id); };
  window.__mpLog = function (msg) { if (window.parent !== window && /[?&]live=1\b/.test(location.search)) window.parent.postMessage(Object.assign({}, msg, { type: "mp-gev-log" }), location.origin); };
  var hide = document.createElement("style");
  hide.textContent = "x-dc{display:none!important}";
  document.head.appendChild(hide);

  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    var next = typeof patch === "function" ? patch(this.state, this.props) : patch;
    this.state = Object.assign({}, this.state, next);
    if (this.__schedule) this.__schedule();
  };
  window.DCLogic = DCLogic;

  var ONE = /^\{\{\s*([^}]+?)\s*\}\}$/, ANY = /\{\{\s*([^}]+?)\s*\}\}/g;
  function read(scope, expr) {
    expr = expr.trim();
    if (expr === "true") return true;
    if (expr === "false") return false;
    if (expr === "null") return null;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    if (/^(['"]).*\1$/.test(expr)) return expr.slice(1, -1);
    if (expr.charAt(0) === "!") return !read(scope, expr.slice(1));
    return expr.split(".").reduce(function (o, k) { return o == null ? undefined : o[k]; }, scope);
  }
  function value(text, scope) {
    var one = ONE.exec(text);
    if (one) return read(scope, one[1]);
    return text.replace(ANY, function (_, e) { var v = read(scope, e); return v == null || v === false ? "" : String(v); });
  }
  var EVENTS = { doubleclick: "dblclick" };
  function eventName(attr, el) {
    var n = attr.slice(2).toLowerCase();
    if (n === "change" && /^(INPUT|TEXTAREA)$/.test(el.tagName)) return "input";
    return EVENTS[n] || n;
  }

  // mount(node, scope) → { nodes: [...], update(scope) }
  function mount(node, scope) {
    if (node.nodeType === 3) {
      if (node.data.indexOf("{{") < 0) return { nodes: [document.createTextNode(node.data)], update: function () {} };
      var t = document.createTextNode("");
      var upd = function (s) { var v = value(node.data, s); v = v == null ? "" : String(v); if (t.data !== v) t.data = v; };
      upd(scope);
      return { nodes: [t], update: upd };
    }
    if (node.nodeType !== 1) return { nodes: [], update: function () {} };
    var tag = node.localName;
    if (tag === "sc-for") return mountFor(node, scope);
    if (tag === "sc-if") return mountIf(node, scope);
    var el = document.importNode(node, false), binds = [], handlers = {};
    Array.prototype.slice.call(node.attributes).forEach(function (a) {
      if (a.name.indexOf("hint-") === 0) { el.removeAttribute(a.name); return; }
      if (a.value.indexOf("{{") < 0 && !/^on/.test(a.name)) return;
      el.removeAttribute(a.name);
      if (a.name === "ref") { var f = read(scope, ONE.exec(a.value)[1]); if (typeof f === "function") setTimeout(function () { f(el); }); return; }
      if (/^on/.test(a.name)) {
        var ev = eventName(a.name, el), m = ONE.exec(a.value);
        if (!m) return;
        handlers[ev] = read(scope, m[1]);
        el.addEventListener(ev, function (e) { var h = handlers[ev]; if (typeof h === "function") h(e); });
        binds.push(function (s) { handlers[ev] = read(s, m[1]); });
        return;
      }
      var last;
      var set = function (s) {
        var v = value(a.value, s);
        if (v === last) return;
        last = v;
        if (a.name === "value" && "value" in el) { if (String(el.value) !== String(v)) el.value = v == null ? "" : v; return; }
        if (a.name === "checked" || a.name === "disabled" || a.name === "hidden") { el[a.name] = !!v; return; }
        if (v == null || v === false) el.removeAttribute(a.name); else el.setAttribute(a.name, String(v));
      };
      set(scope);
      binds.push(set);
    });
    var kids = mountChildren(node, scope);
    kids.nodes.forEach(function (n) { el.appendChild(n); });
    return { nodes: [el], update: function (s) { binds.forEach(function (b) { b(s); }); kids.update(s); } };
  }
  function mountChildren(parent, scope) {
    var parts = Array.prototype.map.call(parent.childNodes, function (c) { return mount(c, scope); });
    return {
      nodes: parts.reduce(function (all, p) { return all.concat(p.nodes); }, []),
      update: function (s) { parts.forEach(function (p) { p.update(s); }); },
    };
  }
  function anchorAfter(anchor, nodes) {
    var ref = anchor.nextSibling;
    nodes.forEach(function (n) { anchor.parentNode.insertBefore(n, ref); });
  }
  function mountFor(node, scope) {
    var anchor = document.createComment("sc-for"), as = node.getAttribute("as") || "item", expr = node.getAttribute("list");
    var items = [];
    function child(s, item, i) { var c = Object.create(s); c[as] = item; c.$index = i; return c; }
    function update(s) {
      var list = value(expr, s) || [];
      if (!anchor.parentNode) return;
      // Reuse rows by position so focus and in-flight clicks survive updates.
      while (items.length > list.length) items.pop().nodes.forEach(function (n) { n.remove(); });
      items.forEach(function (it, i) { it.update(child(s, list[i], i)); });
      for (var i = items.length; i < list.length; i++) {
        var made = mountChildren(node, child(s, list[i], i));
        var prev = items.length ? items[items.length - 1].nodes : [];
        anchorAfter(prev.length ? prev[prev.length - 1] : anchor, made.nodes);
        items.push(made);
      }
    }
    setTimeout(function () { update(scope); });
    return { nodes: [anchor], update: update };
  }
  function mountIf(node, scope) {
    var anchor = document.createComment("sc-if"), expr = node.getAttribute("value"), shown = null;
    function update(s) {
      if (!anchor.parentNode) return;
      var on = !!value(expr, s);
      if (on && !shown) { shown = mountChildren(node, s); anchorAfter(anchor, shown.nodes); }
      else if (!on && shown) { shown.nodes.forEach(function (n) { n.remove(); }); shown = null; }
      else if (shown) shown.update(s);
    }
    setTimeout(function () { update(scope); });
    return { nodes: [anchor], update: update };
  }

  function boot() {
    var root = document.querySelector("x-dc");
    if (!root) return;
    var script = root.querySelector("script[data-dc-script]") || document.querySelector("script[data-dc-script]");
    var defaults = {};
    try {
      var spec = JSON.parse((script && script.getAttribute("data-props")) || "{}");
      Object.keys(spec).forEach(function (k) { if (k.charAt(0) !== "$") defaults[k] = spec[k]["default"]; });
    } catch (e) { /* no props */ }
    new URLSearchParams(location.search).forEach(function (v, k) { defaults[k] = v === "true" ? true : v === "false" ? false : v; });
    var Component = new Function("DCLogic", (script ? script.textContent : "") + "\n;return typeof Component==='function'?Component:null;")(DCLogic);
    var helmet = root.querySelector("helmet");
    if (helmet) Array.prototype.slice.call(helmet.childNodes).forEach(function (n) { document.head.appendChild(document.importNode(n, true)); });
    var tpl = document.createElement("template");
    tpl.innerHTML = root.innerHTML;
    var t = tpl.content;
    Array.prototype.forEach.call(t.querySelectorAll("helmet,script[data-dc-script]"), function (n) { n.remove(); });
    root.remove();
    if (script && script.parentNode) script.remove();
    var instance = Component ? new Component(defaults) : new DCLogic(defaults);
    instance.props = defaults;
    var scopeOf = function () { var s = Object.create(instance); s.live = window.__MP_LIVE; var v = instance.renderVals ? instance.renderVals() : {}; Object.keys(v || {}).forEach(function (k) { s[k] = v[k]; }); return s; };
    var view = mountChildren(t, scopeOf());
    view.nodes.forEach(function (n) { document.body.appendChild(n); });
    var queued = false;
    instance.__schedule = function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () { queued = false; view.update(scopeOf()); });
    };
    setTimeout(function () { if (instance.componentDidMount) instance.componentDidMount(); view.update(scopeOf()); });
    // Fixed-size screens (1440×900) shrink to fit a phone or a narrow frame instead of cropping.
    var fit = function () {
      var el = view.nodes.filter(function (n) { return n.nodeType === 1 && /px/.test(n.style && n.style.width || ""); })[0];
      // A responsive screen (Brain) gets the design size in a dashboard tile, so the whole screen shows.
      if (!el && /[?&]tile=1\b/.test(location.search)) {
        el = view.nodes.filter(function (n) { return n.nodeType === 1 && n.style; })[0];
        if (el) { el.style.width = "1440px"; el.style.height = (parseFloat(el.style.minHeight) || 900) + "px"; el.style.overflow = "hidden"; }
      }
      if (!el) return;
      var w = parseFloat(el.style.width), h = parseFloat(el.style.height) || 0;
      var z = Math.min(1, window.innerWidth / w, h ? Math.max(window.innerHeight, 1) / h : 1);
      document.documentElement.style.zoom = z < 0.999 ? String(z) : "";
    };
    fit(); window.addEventListener("resize", fit);
    // Commands from the gated dashboard: tile on/off, or a screen action from the conversation.
    if (inFrame) window.addEventListener("message", function (e) {
      if (e.origin !== location.origin || e.source !== window.parent || !e.data || e.data.type !== "mp-gev-cmd" || !e.data.cmd) return;
      var c = e.data.cmd;
      if (c.kind === "tile") { window.__mpTile = !!c.on; return; }
      try { if (instance.onCommand) instance.onCommand(c); } catch (err) { console.error(err); }
      view.update(scopeOf());
    });
    window.addEventListener("pagehide", function () { if (instance.componentWillUnmount) instance.componentWillUnmount(); });
  }
  function start() {
    if (!/[?&]live=1\b/.test(location.search) || window.parent === window) return boot();
    var done = false;
    window.addEventListener("message", function (e) {
      if (done || e.origin !== location.origin || !e.data || e.data.type !== "mp-gev") return;
      done = true;
      window.__MP_LIVE = e.data.live || {};
      boot();
    });
    window.parent.postMessage({ type: "mp-gev-ready" }, location.origin);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
