/* A small renderer for the landing page's design components: it draws each component's template from its values and patches the page in place, so nodes, focus and running animations survive every update */
const DC = (() => {
  const lib = {};
  let host, main, comp, insts = {}, seen, fresh, busy = false, again = false, uid = 0;

  const get = (path, sc) => {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(path)) return +path;
    if (/^'.*'$/.test(path)) return path.slice(1, -1);
    return path.split('.').reduce((o, k) => (o == null ? o : o[k]), sc);
  };
  const interp = (s, sc) => {
    const whole = s.match(/^\s*\{\{([^}]+)\}\}\s*$/);
    if (whole) return get(whole[1], sc);
    return s.replace(/\{\{([^}]+)\}\}/g, (_, p) => { const v = get(p, sc); return v == null ? '' : v; });
  };
  const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = null; }
    setState(update, done) {
      this.state = Object.assign({}, this.state || {}, typeof update === 'function' ? update(this.state) : update);
      flush();
      if (done) done();
    }
    forceUpdate(done) { flush(); if (done) done(); }
  }

  const tplOf = (name) => {
    const L = lib[name];
    if (!L.dom) { const t = document.createElement('template'); t.innerHTML = L.tpl; L.dom = t.content; }
    return L.dom;
  };

  const listen = (el, type) => {
    if (!el.__l) el.__l = {};
    if (el.__l[type]) return;
    el.__l[type] = true;
    el.addEventListener(type, (e) => { const h = el.__h && el.__h[type]; if (h) h(e); });
  };

  function render(n, sc, out) {
    if (n.nodeType === 3) { out.appendChild(document.createTextNode(String(interp(n.data, sc) ?? ''))); return; }
    if (n.nodeType !== 1) return;
    const tag = n.localName;
    if (tag === 'sc-for') {
      const list = interp(n.getAttribute('list'), sc) || [];
      const as = n.getAttribute('as');
      list.forEach((item, i) => {
        const inner = Object.assign({}, sc, { [as]: item, $index: i, $path: sc.$path + ':' + i });
        n.childNodes.forEach((c) => render(c, inner, out));
      });
      return;
    }
    if (tag === 'sc-if') { if (interp(n.getAttribute('value'), sc)) n.childNodes.forEach((c) => render(c, sc, out)); return; }
    if (tag === 'dc-import') {
      const name = n.getAttribute('name'), L = lib[name];
      const props = Object.assign({}, L.defs);
      for (const a of n.attributes) {
        if (a.name === 'name' || a.name.startsWith('hint-')) continue;
        props[camel(a.name)] = interp(a.value, sc);
      }
      if (!n.__uid) n.__uid = ++uid;
      const id = sc.$path + '/' + n.__uid;
      let inst = insts[id];
      if (!inst) { inst = insts[id] = new L.C(props); fresh.push(inst); } else inst.props = props;
      seen.add(id);
      const inner = Object.assign({}, inst.renderVals(), { $path: id });
      tplOf(name).childNodes.forEach((c) => render(c, inner, out));
      return;
    }
    const el = document.createElementNS(n.namespaceURI, n.localName);
    el.__r = {}; el.__h = {};
    for (const a of n.attributes) {
      const v = interp(a.value, sc);
      if (a.name === 'key') { el.__k = String(v); continue; }
      if (/^on[a-z]/i.test(a.name)) { if (typeof v === 'function') { const type = a.name.slice(2).toLowerCase(); el.__h[type] = v; listen(el, type); } continue; }
      if (v == null) continue;
      el.__r[a.name] = String(v);
      el.setAttribute(a.name, String(v));
    }
    n.childNodes.forEach((c) => render(c, sc, el));
    out.appendChild(el);
  }

  const same = (o, n) => o.nodeType === n.nodeType && (o.nodeType !== 1 || (o.localName === n.localName && o.namespaceURI === n.namespaceURI && o.__k === n.__k));

  function patch(o, n) {
    if (o.nodeType !== 1) { if (o.data !== n.data) o.data = n.data; return; }
    const was = o.__r || {}, now = n.__r || {};
    for (const k in now) if (was[k] !== now[k]) o.setAttribute(k, now[k]);
    for (const k in was) if (!(k in now)) o.removeAttribute(k);
    o.__r = now;
    o.__h = n.__h || {};
    for (const type in o.__h) listen(o, type);
    if (!o.hasAttribute('data-lg')) morph(o, n);
  }

  function morph(oldP, newP) {
    let o = oldP.firstChild, n = newP.firstChild;
    while (n) {
      const next = n.nextSibling;
      if (!o) oldP.appendChild(n);
      else if (same(o, n)) { patch(o, n); o = o.nextSibling; }
      else { oldP.replaceChild(n, o); o = n.nextSibling; }
      n = next;
    }
    while (o) { const next = o.nextSibling; oldP.removeChild(o); o = next; }
  }

  function flush() {
    if (busy) { again = true; return; }
    busy = true;
    seen = new Set(); fresh = [];
    const frag = document.createDocumentFragment();
    const sc = Object.assign({}, comp.renderVals(), { $path: 'r' });
    tplOf(main).childNodes.forEach((c) => render(c, sc, frag));
    morph(host, frag);
    busy = false;
    const born = fresh;
    for (const id in insts) if (!seen.has(id)) { const gone = insts[id]; delete insts[id]; if (gone.componentWillUnmount) gone.componentWillUnmount(); }
    born.forEach((i) => i.componentDidMount && i.componentDidMount());
    if (again) { again = false; flush(); }
  }

  return {
    define(name, tpl, defs, make) { lib[name] = { tpl, defs, C: make(DCLogic) }; },
    html() {
      const kept = [seen, fresh];
      seen = new Set(); fresh = [];
      const box = document.createElement('div');
      const sc = Object.assign({}, comp.renderVals(), { $path: 'r' });
      tplOf(main).childNodes.forEach((c) => render(c, sc, box));
      [seen, fresh] = kept;
      return box.innerHTML;
    },
    mount(name, el, props) {
      host = el; main = name;
      comp = new lib[name].C(Object.assign({}, lib[name].defs, props));
      flush();
      if (comp.componentDidMount) comp.componentDidMount();
    },
  };
})();


DC.define("Screen", "<div class=\"ds\" data-theme=\"{{themeAttr}}\" style=\"display: inline-block; {{fontVars}}\">\n<div class=\"{{shellClass}}\">\n<div class=\"{{screenClass}}\" role=\"img\" aria-label=\"{{label}}\">\n\n<div class=\"sb\"><span>{{time}}</span><span class=\"r\"><svg width=\"16\" height=\"12\" viewBox=\"0 0 16 12\" aria-hidden=\"true\"><path d=\"M1 11h2V8H1zM5 11h2V6H5zM9 11h2V3.5H9zM13 11h2V1h-2z\" fill=\"currentColor\"></path></svg><svg width=\"16\" height=\"12\" viewBox=\"0 0 16 12\" aria-hidden=\"true\"><path d=\"M8 11.2 1 3.8a10 10 0 0 1 14 0z\" fill=\"currentColor\"></path></svg><svg width=\"24\" height=\"12\" viewBox=\"0 0 24 12\" aria-hidden=\"true\"><rect x=\"0.75\" y=\"0.75\" width=\"20\" height=\"10.5\" rx=\"3\" fill=\"none\" stroke=\"currentColor\" stroke-opacity=\".45\" stroke-width=\"1.5\"></rect><rect x=\"2.5\" y=\"2.5\" width=\"14\" height=\"7\" rx=\"1.6\" fill=\"currentColor\"></rect></svg></span></div>\n<span class=\"hole\"></span>\n\n<sc-if value=\"{{is.welcome}}\" hint-placeholder-val=\"{{ false }}\">\n<div style=\"flex: 1; display: flex; flex-direction: column; padding: 0 24px 30px\">\n<div style=\"flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 18px\">\n<dc-import name=\"Mascot\" mood=\"idle\" size=\"108\" hint-size=\"108px,96px\"></dc-import>\n<h1 class=\"h1\" style=\"font-size: calc(var(--ds, 26px) + 4px)\">Hi, I'm Droid.<br>I use your apps for you.</h1>\n<p class=\"lede\">Tell me what you need. I open the apps, tap, type, and come back when it's done.</p>\n<div class=\"lst\">\n<div class=\"row\"><span class=\"tile\"><svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\"></path><path d=\"m9 12 2 2 4-4\"></path></svg></span><span class=\"t\">Asks before it pays, sends or calls</span></div>\n<div class=\"row\"><span class=\"tile\"><svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"10\"></circle><rect x=\"9\" y=\"9\" width=\"6\" height=\"6\" rx=\"1\"></rect></svg></span><span class=\"t\">Stop it any time</span></div>\n<div class=\"row\"><span class=\"tile\"><svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.14-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0l1.58 6.14a2 2 0 0 0 1.44 1.44l6.14 1.58a.5.5 0 0 1 0 .96l-6.14 1.58a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0zM20 3v4M22 5h-4\"></path></svg></span><span class=\"t\">Free to start, no account</span></div>\n</div>\n</div>\n<div style=\"display: flex; flex-direction: column; gap: 8px\">\n<span class=\"btn primary\" style=\"min-height: 50px\">Get started</span>\n<span class=\"btn ghost\">I have a setup code</span>\n</div>\n</div>\n</sc-if>\n\n<sc-if value=\"{{is.model}}\" hint-placeholder-val=\"{{ false }}\">\n<div class=\"top\"><button type=\"button\" class=\"ib\" aria-label=\"Back\"><svg width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m15 18-6-6 6-6\"></path></svg></button><span class=\"steps\"><i class=\"on\"></i><i></i><i></i></span></div>\n<div class=\"pad\" style=\"flex: 1; display: flex; flex-direction: column; gap: 8px\">\n<h1 class=\"h1\">Choose a model</h1>\n<p class=\"lede\" style=\"margin-bottom: 18px\">The model does the thinking. You can change it any time.</p>\n<div class=\"stack\">\n<button type=\"button\" class=\"pk\"><span class=\"pki\"><svg width=\"42\" height=\"42\" viewBox=\"20 38 160 144\" aria-hidden=\"true\" style=\"display: block\"><rect x=\"60\" y=\"150\" width=\"26\" height=\"28\" rx=\"11\" fill=\"#0A6CF0\"></rect><rect x=\"114\" y=\"150\" width=\"26\" height=\"28\" rx=\"11\" fill=\"#0A6CF0\"></rect><rect x=\"24\" y=\"44\" width=\"152\" height=\"118\" rx=\"34\" fill=\"#0A6CF0\"></rect><g transform=\"translate(101 103) scale(1.14) translate(-101 -102)\"><path d=\"M72 87L88 102L72 117\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><rect x=\"113\" y=\"86\" width=\"18\" height=\"32\" rx=\"4\" fill=\"#FFFFFF\"></rect></g></svg></span><span style=\"display: grid; gap: 3px; min-width: 0; flex: 1; text-align: left\"><span class=\"tn\">Try it free</span><span class=\"ts\" style=\"white-space: normal\">No account. The trial service keeps logs.</span></span><svg class=\"chev\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 18 6-6-6-6\"></path></svg></button>\n<button type=\"button\" class=\"pk\"><span class=\"pki\"><img src=\"a/a4e596d7e63fadf45767c27bc715bcae.svg\" alt=\"\" style=\"width: 26px; height: 26px; object-fit: contain; display: block\"></span><span style=\"display: grid; gap: 3px; min-width: 0; flex: 1; text-align: left\"><span class=\"tn\">My computer's model</span><span class=\"ts\" style=\"white-space: normal\">Ollama or LM Studio on the same Wi-Fi.</span></span><svg class=\"chev\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 18 6-6-6-6\"></path></svg></button>\n<button type=\"button\" class=\"pk\"><span class=\"pki\"><img src=\"a/3d55722f503f88bc2834221fc156e7e8.svg\" alt=\"\" style=\"width: 26px; height: 26px; object-fit: contain; display: block\"></span><span style=\"display: grid; gap: 3px; min-width: 0; flex: 1; text-align: left\"><span class=\"tn\">Use a key</span><span class=\"ts\" style=\"white-space: normal\">OpenRouter, Gemini, Claude and others.</span></span><svg class=\"chev\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 18 6-6-6-6\"></path></svg></button>\n</div>\n</div>\n<div class=\"pad\" style=\"padding-bottom: 34px\"><span class=\"btn ghost\">Scan a setup code</span></div>\n</sc-if>\n\n<sc-if value=\"{{is.access}}\" hint-placeholder-val=\"{{ false }}\">\n<div class=\"top\"><button type=\"button\" class=\"ib\" aria-label=\"Back\"><svg width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m15 18-6-6 6-6\"></path></svg></button><span class=\"steps\"><i class=\"on\"></i><i class=\"on\"></i><i></i></span></div>\n<div class=\"pad\" style=\"flex: 1; display: flex; flex-direction: column; gap: 8px\">\n<h1 class=\"h1\">Let Droid use the screen</h1>\n<p class=\"lede\" style=\"margin-bottom: 16px\">This is how it uses your apps. Android calls it Accessibility.</p>\n<div class=\"card\">\n<div class=\"row\" style=\"padding-top: 10px; padding-bottom: 10px\"><span class=\"tile\"><svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0\"></path><circle cx=\"12\" cy=\"12\" r=\"3\"></circle></svg></span><span style=\"display: grid; gap: 1px\"><span class=\"t\">Reads what is on screen</span><span class=\"s\">Only while it works on your task</span></span></div>\n<div class=\"row\" style=\"padding-top: 10px; padding-bottom: 10px\"><span class=\"tile\"><svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M22 14a8 8 0 0 1-8 8M18 11v-1a2 2 0 0 0-4 0M14 10V9a2 2 0 0 0-4 0v1M10 9.5V4a2 2 0 0 0-4 0v10M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15\"></path></svg></span><span style=\"display: grid; gap: 1px\"><span class=\"t\">Taps, types and scrolls</span><span class=\"s\">The same way your thumb would</span></span></div>\n<div class=\"row\" style=\"padding-top: 10px; padding-bottom: 10px\"><span class=\"tile\"><svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect width=\"18\" height=\"11\" x=\"3\" y=\"11\" rx=\"2\"></rect><path d=\"M7 11V7a5 5 0 0 1 10 0v4\"></path></svg></span><span style=\"display: grid; gap: 1px\"><span class=\"t\">Keys stay on your phone</span><span class=\"s\">Nothing is sent to us</span></span></div>\n</div>\n<div class=\"alert\" style=\"margin-top: 8px\"><svg style=\"flex-shrink: 0; margin-top: 1px\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"var(--accent)\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"10\"></circle><path d=\"M12 16v-4M12 8h.01\"></path></svg><span class=\"s\" style=\"color: var(--foreground)\">Switch greyed out? Tap it once, then open App info, the three dots, and Allow restricted settings.</span></div>\n</div>\n<div class=\"pad\" style=\"padding-bottom: 30px; display: flex; flex-direction: column; gap: 8px\">\n<span class=\"btn primary\" style=\"min-height: 50px\">Open Accessibility settings</span>\n<span class=\"btn ghost\">Open App info</span>\n</div>\n</sc-if>\n\n<sc-if value=\"{{is.where}}\" hint-placeholder-val=\"{{ false }}\">\n<div class=\"top\"><button type=\"button\" class=\"ib\" aria-label=\"Back\"><svg width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m15 18-6-6 6-6\"></path></svg></button></div>\n<div class=\"pad\" style=\"flex: 1; display: flex; flex-direction: column; gap: 8px\">\n<h1 class=\"h1\">Where to talk to it</h1>\n<p class=\"lede\" style=\"margin-bottom: 18px\">You can change this later in settings.</p>\n<div class=\"stack\">\n<button type=\"button\" class=\"pk\"><span class=\"pki\"><svg width=\"42\" height=\"42\" viewBox=\"20 38 160 144\" aria-hidden=\"true\" style=\"display: block\"><rect x=\"60\" y=\"150\" width=\"26\" height=\"28\" rx=\"11\" fill=\"#0A6CF0\"></rect><rect x=\"114\" y=\"150\" width=\"26\" height=\"28\" rx=\"11\" fill=\"#0A6CF0\"></rect><rect x=\"24\" y=\"44\" width=\"152\" height=\"118\" rx=\"34\" fill=\"#0A6CF0\"></rect><g transform=\"translate(101 103) scale(1.14) translate(-101 -102)\"><path d=\"M72 87L88 102L72 117\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><rect x=\"113\" y=\"86\" width=\"18\" height=\"32\" rx=\"4\" fill=\"#FFFFFF\"></rect></g></svg></span><span style=\"display: grid; gap: 3px; min-width: 0; flex: 1; text-align: left\"><span class=\"tn\">In this app</span><span class=\"ts\" style=\"white-space: normal\">A chat inside Droid. Nothing to set up.</span></span><svg class=\"chev\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 18 6-6-6-6\"></path></svg></button>\n<button type=\"button\" class=\"pk\"><span class=\"pki\"><img src=\"a/5fe6107f3904ad4c428cffc025ea2006.svg\" alt=\"\" style=\"width: 32px; height: 32px; object-fit: contain; display: block\"></span><span style=\"display: grid; gap: 3px; min-width: 0; flex: 1; text-align: left\"><span class=\"tn\">Telegram</span><span class=\"ts\" style=\"white-space: normal\">Message it from any device with your own bot.</span></span><svg class=\"chev\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 18 6-6-6-6\"></path></svg></button>\n<button type=\"button\" class=\"pk\"><span class=\"pki\"><img src=\"a/61934ec67675fcbd408f4076ab4118b2.svg\" alt=\"\" style=\"width: 32px; height: 32px; object-fit: contain; display: block\"></span><span style=\"display: grid; gap: 3px; min-width: 0; flex: 1; text-align: left\"><span class=\"tn\">WhatsApp or iMessage</span><span class=\"ts\" style=\"white-space: normal\">Text it like a person, through Photon.</span></span><svg class=\"chev\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 18 6-6-6-6\"></path></svg></button>\n</div>\n</div>\n<div class=\"pad\" style=\"padding-bottom: 34px\"><span class=\"btn ghost\">Only let my coding agents in</span></div>\n</sc-if>\n\n<sc-if value=\"{{is.home}}\" hint-placeholder-val=\"{{ false }}\">\n<div style=\"height: 60px; flex-shrink: 0; display: flex; align-items: center; padding: 0 10px 0 20px\">\n<span class=\"h1\">Droid</span>\n<button type=\"button\" class=\"ib\" aria-label=\"Settings\" style=\"margin-left: auto\"><svg width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4\"></path></svg></button>\n</div>\n<div class=\"pad\" style=\"flex: 1; overflow: hidden; padding-top: 10px\">\n<div class=\"stack\">\n<div class=\"tl\"><span class=\"bav\"><svg width=\"42\" height=\"42\" viewBox=\"20 38 160 144\" aria-hidden=\"true\" style=\"display: block\"><rect x=\"60\" y=\"150\" width=\"26\" height=\"28\" rx=\"11\" fill=\"#FF8A00\"></rect><rect x=\"114\" y=\"150\" width=\"26\" height=\"28\" rx=\"11\" fill=\"#FF8A00\"></rect><rect x=\"24\" y=\"44\" width=\"152\" height=\"118\" rx=\"34\" fill=\"#FF8A00\"></rect><g transform=\"translate(101 103) scale(1.14) translate(-101 -102)\"><path d=\"M72 87L88 102L72 117\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><rect x=\"113\" y=\"86\" width=\"18\" height=\"32\" rx=\"4\" fill=\"#FFFFFF\"></rect></g></svg></span><span style=\"display: grid; gap: 1px; min-width: 0; flex: 1\"><span style=\"display: flex; align-items: center; gap: 7px\"><span class=\"tn\">Ordering dinner</span><span class=\"pill\">Needs you</span></span><span class=\"ts\">$21.99 at KFC, waiting on you</span></span><span class=\"tt\">now</span></div>\n<div class=\"tl\"><span class=\"bav\"><svg class=\"wk\" width=\"42\" height=\"42\" viewBox=\"20 38 160 144\" aria-hidden=\"true\" style=\"display: block\"><rect x=\"60\" y=\"150\" width=\"26\" height=\"28\" rx=\"11\" fill=\"#0A6CF0\"></rect><rect x=\"114\" y=\"150\" width=\"26\" height=\"28\" rx=\"11\" fill=\"#0A6CF0\"></rect><rect x=\"24\" y=\"44\" width=\"152\" height=\"118\" rx=\"34\" fill=\"#0A6CF0\"></rect><g transform=\"translate(101 103) scale(1.14) translate(-101 -102)\"><path d=\"M68 87L84 102L68 117\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><circle cx=\"106\" cy=\"113\" r=\"4.8\" fill=\"#FFFFFF\"></circle><circle cx=\"120\" cy=\"113\" r=\"4.8\" fill=\"#FFFFFF\"></circle><circle cx=\"134\" cy=\"113\" r=\"4.8\" fill=\"#FFFFFF\"></circle></g></svg></span><span style=\"display: grid; gap: 1px; min-width: 0; flex: 1\"><span style=\"display: flex; align-items: center; gap: 7px\"><span class=\"tn\">Tracking the driver</span></span><span class=\"ts\">6 minutes away</span></span><span class=\"tt\">now</span></div>\n<div class=\"tl\"><span class=\"bav\"><svg width=\"42\" height=\"42\" viewBox=\"20 38 160 144\" aria-hidden=\"true\" style=\"display: block\"><rect x=\"60\" y=\"150\" width=\"26\" height=\"28\" rx=\"11\" fill=\"#22B357\"></rect><rect x=\"114\" y=\"150\" width=\"26\" height=\"28\" rx=\"11\" fill=\"#22B357\"></rect><rect x=\"24\" y=\"44\" width=\"152\" height=\"118\" rx=\"34\" fill=\"#22B357\"></rect><g transform=\"translate(101 103) scale(1.14) translate(-101 -102)\"><path d=\"M70 87L86 102L70 117\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M109 103L118 112L135 92\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></g></svg></span><span style=\"display: grid; gap: 1px; min-width: 0; flex: 1\"><span style=\"display: flex; align-items: center; gap: 7px\"><span class=\"tn\">Texted Sam</span></span><span class=\"ts\">Running 10 minutes late, sorry!</span></span><span class=\"tt\">2m</span></div>\n<div class=\"tl\"><span class=\"bav\"><svg width=\"42\" height=\"42\" viewBox=\"20 38 160 144\" aria-hidden=\"true\" style=\"display: block\"><rect x=\"60\" y=\"150\" width=\"26\" height=\"28\" rx=\"11\" fill=\"#8E5CF7\"></rect><rect x=\"114\" y=\"150\" width=\"26\" height=\"28\" rx=\"11\" fill=\"#8E5CF7\"></rect><rect x=\"24\" y=\"44\" width=\"152\" height=\"118\" rx=\"34\" fill=\"#8E5CF7\"></rect><g transform=\"translate(101 103) scale(1.14) translate(-101 -102)\"><path d=\"M67 109L80 94L93 109\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M109 109L122 94L135 109\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></g></svg></span><span style=\"display: grid; gap: 1px; min-width: 0; flex: 1\"><span style=\"display: flex; align-items: center; gap: 7px\"><span class=\"tn\">Morning brief</span><span class=\"count\">2</span></span><span class=\"ts\">2 emails need a reply</span></span><span class=\"tt\">8:00</span></div>\n<div class=\"tl\"><span class=\"bav\" style=\"display: grid; place-items: center\"><span style=\"width: 44px; height: 44px; display: grid; place-items: center\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z\"></path></svg></span></span><span class=\"tn\" style=\"flex: 1\">Quiet hours</span><span class=\"sw\"><i></i></span></div>\n</div>\n</div>\n<div style=\"padding: 8px 12px 30px\"><div class=\"box\">Ask Droid to do something<span class=\"send\"><svg width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m5 12 7-7 7 7M12 19V5\"></path></svg></span></div></div>\n</sc-if>\n\n<sc-if value=\"{{is.chat}}\" hint-placeholder-val=\"{{ false }}\">\n<div style=\"height: 60px; flex-shrink: 0; display: flex; align-items: center; gap: 4px; padding: 0 14px 0 4px\">\n<button type=\"button\" class=\"ib\" aria-label=\"Back\"><svg width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m15 18-6-6 6-6\"></path></svg></button>\n<span style=\"width: 34px; height: 34px; flex-shrink: 0; display: grid; place-items: center\"><svg width=\"34\" height=\"34\" viewBox=\"20 38 160 144\" aria-hidden=\"true\" style=\"display: block\"><rect x=\"60\" y=\"150\" width=\"26\" height=\"28\" rx=\"11\" fill=\"#FF8A00\"></rect><rect x=\"114\" y=\"150\" width=\"26\" height=\"28\" rx=\"11\" fill=\"#FF8A00\"></rect><rect x=\"24\" y=\"44\" width=\"152\" height=\"118\" rx=\"34\" fill=\"#FF8A00\"></rect><g transform=\"translate(101 103) scale(1.14) translate(-101 -102)\"><path d=\"M72 87L88 102L72 117\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><rect x=\"113\" y=\"86\" width=\"18\" height=\"32\" rx=\"4\" fill=\"#FFFFFF\"></rect></g></svg></span>\n<span style=\"display: grid; margin-left: 6px\"><span class=\"t\" style=\"font-weight: 600\">Droid</span><span class=\"s\" style=\"font-size: 12px; color: #E07800\">Ordering dinner, needs you</span></span>\n<span class=\"btn danger sm\" style=\"margin-left: auto\">Stop</span>\n</div>\n<div style=\"flex: 1; padding: 16px; display: flex; flex-direction: column; justify-content: flex-end; gap: 6px; overflow: hidden\">\n<span class=\"s\" style=\"align-self: center; font-size: 12px; color: var(--text-muted); margin-bottom: 6px\">Today 12:52</span>\n<div class=\"bub mine\">Order my usual from KFC</div>\n<div class=\"bub\" style=\"align-self: flex-start; margin-top: 8px\">On it. Opening Uber Eats.</div>\n<div class=\"event\"><svg width=\"15\" height=\"15\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"var(--success)\" stroke-width=\"2.25\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M20 6 9 17l-5-5\"></path></svg>Found your last order<span style=\"margin-left: auto; color: var(--text-muted)\">3 steps</span><svg width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"var(--text-muted)\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 18 6-6-6-6\"></path></svg></div>\n<div class=\"card\" style=\"margin-top: 4px; padding: 16px; display: flex; flex-direction: column; gap: 12px\">\n<div style=\"display: grid\"><span class=\"t\" style=\"font-weight: 600; font-size: 16px\">Place this order?</span><span class=\"s\">Uber Eats · KFC</span></div>\n<div style=\"display: grid; gap: 8px; padding: 12px 0\">\n<span style=\"display: flex; justify-content: space-between\" class=\"s\"><span>12pc Chicken Bucket</span><span style=\"color: var(--foreground); font-variant-numeric: tabular-nums\">$21.99</span></span>\n<span style=\"display: flex; justify-content: space-between\" class=\"s\"><span>Pay with</span><span style=\"color: var(--foreground)\">Visa ending 4417</span></span>\n<span style=\"display: flex; justify-content: space-between\" class=\"s\"><span>Arrives</span><span style=\"color: var(--foreground)\">1:10 to 1:25 pm</span></span>\n</div>\n<div style=\"display: flex; gap: 8px\"><span class=\"btn primary\" style=\"flex: 1\">Place order</span><span class=\"btn secondary\" style=\"flex: 1\">Not now</span></div>\n</div>\n</div>\n<div style=\"padding: 8px 12px 30px\"><div class=\"box\">Add to what it's doing<span class=\"send\" style=\"background: var(--border); color: var(--text-muted)\"><svg width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m5 12 7-7 7 7M12 19V5\"></path></svg></span></div></div>\n</sc-if>\n\n<sc-if value=\"{{is.settings}}\" hint-placeholder-val=\"{{ false }}\">\n<div class=\"top\"><button type=\"button\" class=\"ib\" aria-label=\"Back\"><svg width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m15 18-6-6 6-6\"></path></svg></button><span class=\"h2\">Settings</span></div>\n<div class=\"pad\" style=\"flex: 1; overflow: hidden\">\n<div class=\"sec\" style=\"margin-top: 6px\">Appearance</div>\n<div class=\"seg\"><span class=\"{{seg.system}}\">System</span><span class=\"{{seg.light}}\">Light</span><span class=\"{{seg.dark}}\">Dark</span></div>\n<div class=\"sec\">Droid</div>\n<div class=\"card\">\n<div class=\"row\"><span class=\"t\">Model</span><span class=\"val\">Free models</span><svg class=\"chev\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 18 6-6-6-6\"></path></svg></div>\n<div class=\"row\"><span class=\"t\">Talk to it in</span><span class=\"val\">This app</span><svg class=\"chev\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 18 6-6-6-6\"></path></svg></div>\n<div class=\"row\"><span class=\"t\">Screen access</span><span class=\"badge\" style=\"--b: var(--success); margin-left: auto\">On</span></div>\n<div class=\"row\"><span class=\"t\">Computers</span><span class=\"val\">Off</span><svg class=\"chev\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 18 6-6-6-6\"></path></svg></div>\n</div>\n<div class=\"sec\">Alerts</div>\n<div class=\"card\">\n<div class=\"row\"><span class=\"t\">Notify me</span><span class=\"sw on\"><i></i></span></div>\n<div class=\"row\"><span class=\"t\">Read notifications</span><span class=\"sw\"><i></i></span></div>\n</div>\n<div class=\"sec\">About</div>\n<div class=\"card\">\n<div class=\"row\"><span class=\"t\">Version</span><span class=\"val\">0.3.2</span></div>\n<div class=\"row\"><span class=\"t\">Privacy</span><svg class=\"chev\" style=\"margin-left: auto\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 18 6-6-6-6\"></path></svg></div>\n</div>\n</div>\n</sc-if>\n\n<span class=\"gest\"></span>\n</div>\n</div>\n</div>", {"screen":"home","theme":"Light","frame":true,"display":"Inter Display"}, (DCLogic) => {
class Component extends DCLogic {
  renderVals() {
    const screen = this.props.screen ?? 'home';
    const dark = (this.props.theme ?? 'Light') === 'Dark';
    const frame = this.props.frame ?? true;
    const LABEL = { welcome: 'Droid welcome screen', model: 'Choosing a model', access: 'Turning on screen access', where: 'Choosing where to talk to Droid', home: 'Droid home screen while it orders dinner', chat: 'Droid asking before it places an order', settings: 'Droid settings' };
    const TIME = { welcome: '9:41', model: '9:42', access: '9:43', where: '9:44', home: '12:52', chat: '12:53', settings: '12:55' };
    const is = {};
    Object.keys(LABEL).forEach((k) => { is[k] = k === screen; });
    const FONTS = { 'Geist': ['"Geist", system-ui, sans-serif', 600, '-0.03em', '26px'], 'Instrument Serif': ['"Instrument Serif", Georgia, serif', 400, '-0.01em', '34px'], 'Bricolage Grotesque': ['"Bricolage Grotesque", system-ui, sans-serif', 650, '-0.03em', '26px'], 'Inter Display': ['InterVariable, system-ui, sans-serif', 550, '-0.035em', '28px'] };
    const f = FONTS[this.props.display] || FONTS['Inter Display'];
    return {
      fontVars: '--font-display: ' + f[0] + '; --dw: ' + f[1] + '; --dt: ' + f[2] + '; --ds: ' + f[3],
      themeAttr: dark ? 'dark' : 'light',
      shellClass: frame ? 'bezel' : '',
      screenClass: frame ? 'scr round' : 'scr',
      label: LABEL[screen] || 'Droid',
      time: TIME[screen] || '12:52',
      is,
      seg: { system: '', light: dark ? '' : 'on', dark: dark ? 'on' : '' }
    };
  }
}
return Component;
});

DC.define("Mascot", "<button type=\"button\" class=\"mm-btn\" onClick=\"{{poke}}\" aria-label=\"{{label}}\" style=\"width: {{box}}; {{tint}}\">\n<svg class=\"{{cls}}\" viewBox=\"20 40 160 142\" aria-hidden=\"true\" data-poke=\"{{pokeAt}}\">\n<g class=\"mm-all\">\n<rect class=\"mm-fl mm-fill\" x=\"60\" y=\"150\" width=\"26\" height=\"28\" rx=\"11\" fill=\"#0A6CF0\"></rect>\n<rect class=\"mm-fr mm-fill\" x=\"114\" y=\"150\" width=\"26\" height=\"28\" rx=\"11\" fill=\"#0A6CF0\"></rect>\n<g class=\"mm-body\">\n<rect class=\"mm-fill\" x=\"24\" y=\"44\" width=\"152\" height=\"118\" rx=\"34\" fill=\"#0A6CF0\"></rect>\n<g class=\"mm-look\">\n<g transform=\"translate(101 103) scale(1.14) translate(-101 -102)\" fill=\"none\" stroke=\"#ffffff\" stroke-width=\"9\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n<g class=\"mm-lid\">\n<g class=\"g g-gt\"><path d=\"M72 87L88 102L72 117\"></path></g>\n<g class=\"g g-block\"><rect x=\"113\" y=\"86\" width=\"18\" height=\"32\" rx=\"4\" fill=\"#ffffff\" stroke=\"none\"></rect></g>\n<g class=\"g g-dots\" fill=\"#ffffff\" stroke=\"none\"><circle class=\"d1\" cx=\"106\" cy=\"113\" r=\"4.8\"></circle><circle class=\"d2\" cx=\"120\" cy=\"113\" r=\"4.8\"></circle><circle class=\"d3\" cx=\"134\" cy=\"113\" r=\"4.8\"></circle></g>\n<g class=\"g g-check\"><path d=\"M109 103L118 112L135 92\"></path></g>\n<g class=\"g g-hat\"><path d=\"M67 109L80 94L93 109\"></path><path d=\"M109 109L122 94L135 109\"></path></g>\n<g class=\"g g-x\"><path d=\"M71 93L89 111M89 93L71 111\"></path><path d=\"M113 93L131 111M131 93L113 111\"></path></g>\n<g class=\"g g-dash\"><path d=\"M70 106H90\"></path><path d=\"M112 106H132\"></path></g>\n</g>\n</g>\n</g>\n</g>\n</g>\n</svg>\n</button>", {"mood":"idle","size":240,"tint":""}, (DCLogic) => {
const MOODS = ['idle', 'listen', 'working', 'happy', 'done', 'oops', 'sleep'];
const ORDER = ['idle', 'happy', 'working', 'done', 'oops', 'sleep', 'listen'];
const TAU = Math.PI * 2;
const up = (v) => Math.max(0, v);
const ease = (c, a, b) => { const p = Math.min(1, Math.max(0, (c - a) / (b - a))); return p * p * (3 - 2 * p); };

/* every value comes from the clock, so a mascot drawn or redrawn at any moment is already mid-motion */
function pose(mood, t) {
  const p = { x: 0, y: 0, r: 0, sx: 1, sy: 1, lx: 0, ly: 0, lid: 1, cur: 1, d1: 0, d2: 0, d3: 0, tl: 0, tr: 0 };
  let breath = 0.02, pace = 3.4;
  if (mood === 'idle') {
    const c = t % 6.4;
    p.y = -3 * up(Math.sin(TAU * t / 1.6));
    if (c > 3.9 && c < 4.5) { const q = (c - 3.9) / 0.6; p.y = -12 * Math.sin(Math.PI * q); p.r = -4 * Math.sin(TAU * q); }
    p.lx = -8 * (ease(c, 0.4, 0.8) - ease(c, 1.7, 2.1)) + 8 * (ease(c, 2.4, 2.8) - ease(c, 3.3, 3.7));
  } else if (mood === 'listen') {
    p.r = -5; p.lx = -6; p.ly = 3; p.y = -1.5 * up(Math.sin(TAU * t / 1.6));
  } else if (mood === 'working') {
    p.tl = -6 * up(Math.sin(TAU * t / 0.6)); p.tr = -6 * up(Math.sin(TAU * t / 0.6 + Math.PI));
    p.d1 = -6 * up(Math.sin(TAU * t / 1.1)); p.d2 = -6 * up(Math.sin(TAU * t / 1.1 - 0.9)); p.d3 = -6 * up(Math.sin(TAU * t / 1.1 - 1.8));
    p.y = -2 * Math.abs(Math.sin(TAU * t / 0.6));
  } else if (mood === 'happy') {
    p.y = -14 * Math.abs(Math.sin(Math.PI * t / 0.75)); p.r = 4 * Math.sin(TAU * t / 1.5); breath = 0.035; pace = 0.75;
  } else if (mood === 'oops') {
    p.x = 2.5 * Math.sin(TAU * t / 0.9) * up(Math.sin(TAU * t / 3.6)); p.r = -2;
  } else if (mood === 'sleep') {
    p.r = 3; p.y = 2; p.ly = 3; breath = 0.035; pace = 5.2;
  }
  p.sy = 1 + breath * Math.sin(TAU * t / pace);
  p.sx = 1 - (p.sy - 1) * 0.6;
  if (mood === 'idle' || mood === 'listen' || mood === 'working' || mood === 'done') {
    const b = t % 4.3;
    if (b < 0.17) p.lid = 1 - 0.9 * Math.sin(Math.PI * b / 0.17);
  }
  if (mood === 'idle' || mood === 'listen') {
    const c = t % 1.3;
    p.cur = 1 - 0.86 * (ease(c, 0.72, 0.8) - ease(c, 1.2, 1.28));
  }
  return p;
}

class Component extends DCLogic {
  componentDidMount() {
    const root = document.documentElement;
    if (root.dataset.mmLoop || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    root.dataset.mmLoop = '1';
    const mem = new WeakMap();
    let last = performance.now();
    let ptr = null;
    addEventListener('pointermove', (e) => { ptr = { x: e.clientX, y: e.clientY, at: performance.now() }; }, { passive: true });
    const tick = (now) => {
      requestAnimationFrame(tick);
      const k = 1 - Math.exp(-Math.min(0.05, (now - last) / 1000) * 14);
      last = now;
      document.querySelectorAll('svg.mm').forEach((el) => {
        const mood = MOODS.find((m) => el.classList.contains(m)) || 'idle';
        const to = pose(mood, now / 1000);
        if (ptr && now - ptr.at < 2600 && mood !== 'sleep') {
          const b = el.getBoundingClientRect();
          const dx = ptr.x - (b.left + b.width / 2), dy = ptr.y - (b.top + b.height / 2);
          const d = Math.hypot(dx, dy) || 1, reach = Math.min(1, d / 160);
          to.lx = dx / d * 9 * reach; to.ly = dy / d * 6 * reach; to.r += dx / d * 3 * reach;
        }
        const q = (now - (+el.dataset.poke || -1e9)) / 520;
        let s = mem.get(el);
        if (!s) { s = Object.assign({}, to); mem.set(el, s); }
        for (const key in to) {
          s[key] = key === 'lid' || key === 'cur' ? to[key] : s[key] + (to[key] - s[key]) * k;
          let v = s[key];
          if (q >= 0 && q < 1) {
            if (key === 'y') v -= 16 * Math.sin(Math.PI * q);
            if (key === 'sy') v += 0.09 * Math.sin(TAU * q);
            if (key === 'sx') v -= 0.06 * Math.sin(TAU * q);
          }
          el.style.setProperty('--mm-' + key, v.toFixed(3));
        }
      });
    };
    requestAnimationFrame(tick);
  }
  renderVals() {
    const s = this.state || {};
    const given = MOODS.includes(this.props.mood) ? this.props.mood : 'idle';
    const mood = s.pick && s.from === given ? s.pick : given;
    const size = this.props.size ?? 240;
    const tint = this.props.tint ? '--mm-tint: ' + this.props.tint : '';
    const first = !s.pick || s.from !== given;
    const next = first && mood !== 'happy' ? 'happy' : ORDER[(ORDER.indexOf(mood) + 1) % ORDER.length];
    const poke = () => this.setState({ pick: next, from: given, at: performance.now() });
    return { cls: 'mm ' + mood, box: size + 'px', tint, poke, pokeAt: s.at || 0, label: 'Droid mascot, ' + mood + '. Press to change its mood' };
  }
}
return Component;
});

DC.define("Hero", "<div class=\"hs-card {{tone}}\" data-theme=\"light\" style=\"background: {{bg}}\">\n<sc-if value=\"{{photo}}\" hint-placeholder-val=\"{{ false }}\"><img src=\"{{photo}}\" alt=\"\" style=\"position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: {{heroPos}}\"></sc-if><sc-if value=\"{{grain}}\" hint-placeholder-val=\"{{ true }}\"><div class=\"grain\" aria-hidden=\"true\"></div></sc-if>\n<div class=\"hs-grid\">\n<div class=\"hs-col l\">\n<p class=\"hs-label\">Talk to it in</p>\n<div class=\"hs-stack\" role=\"tablist\" aria-label=\"Chat app\"><span class=\"lgm\" aria-hidden=\"true\"></span>\n<sc-for list=\"{{channels}}\" as=\"c\" hint-placeholder-count=\"4\">\n<button type=\"button\" role=\"tab\" class=\"hs-tile {{c.cls}}\" aria-selected=\"{{c.on}}\" onClick=\"{{c.pick}}\"><span class=\"hs-ic\" style=\"background: {{c.bg}}; color: #fff\"><sc-if value=\"{{c.img}}\" hint-placeholder-val=\"{{ false }}\"><img src=\"{{c.img}}\" alt=\"\"></sc-if><sc-if value=\"{{c.glyph}}\" hint-placeholder-val=\"{{ true }}\"><span class=\"hs-glyph {{c.glyph}}\"></span></sc-if></span><span class=\"hs-tx\"><strong>{{c.label}}</strong><small>{{c.note}}</small></span><span class=\"hs-rail\"><span style=\"transform: scaleX({{c.progress}})\"></span></span></button>\n</sc-for>\n</div>\n</div>\n<div style=\"display: flex; justify-content: center\">\n<div class=\"sim\" data-theme=\"light\">\n<div class=\"ios {{phoneCls}}\" role=\"img\" aria-label=\"{{phoneLabel}}\"><span class=\"ios-key l action\"></span><span class=\"ios-key l vup\"></span><span class=\"ios-key l vdown\"></span><span class=\"ios-key r side\"></span><span class=\"ios-key r camera\"></span>\n<div class=\"ios-screen\"><div class=\"ios-ui app-{{app}}\">\n<sc-if value=\"{{isTg}}\" hint-placeholder-val=\"{{ false }}\"><div class=\"tg-wall\"></div></sc-if>\n<div class=\"i-scroll\"><div class=\"i-track\">\n<sc-for list=\"{{items}}\" as=\"m\" hint-placeholder-count=\"4\">\n<div key=\"{{m.key}}\" class=\"{{m.cls}}\">{{m.text}}<sc-if value=\"{{m.dots}}\" hint-placeholder-val=\"{{ false }}\"><i></i><i></i><i></i></sc-if><sc-if value=\"{{m.hasTm}}\" hint-placeholder-val=\"{{ false }}\"><span class=\"tm\">{{m.tm}}<sc-if value=\"{{m.ticks}}\" hint-placeholder-val=\"{{ false }}\"><svg viewBox=\"0 0 17 11\" aria-hidden=\"true\"><path d=\"M1 5.8 4 8.8 10.4 1.6M6.4 8.2l.6.6 6.4-7.2\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></sc-if></span></sc-if><sc-if value=\"{{m.keys}}\" hint-placeholder-val=\"{{ false }}\"><span class=\"{{m.hit}}\">{{m.yes}}</span><span>Not now</span></sc-if></div>\n</sc-for>\n</div></div>\n\n<sc-if value=\"{{isIm}}\" hint-placeholder-val=\"{{ false }}\">\n<div class=\"i-fade\"></div>\n<span class=\"i-cap g im-back\"><span class=\"lgm\" aria-hidden=\"true\"></span><svg width=\"12\" height=\"20\" viewBox=\"0 0 12 20\" aria-hidden=\"true\"><path d=\"M10 2 2.5 10 10 18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg><span class=\"im-badge\">4</span></span>\n<img class=\"i-avatar im-avatar\" src=\"a/76a053a3dff7d6a7cd35900afef7e348.svg\" alt=\"\">\n<span class=\"i-cap g im-name\"><span class=\"lgm\" aria-hidden=\"true\"></span>Droid <svg width=\"7\" height=\"12\" viewBox=\"0 0 7 12\" aria-hidden=\"true\"><path d=\"M1.5 1.5 5.5 6l-4 4.5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></span>\n<span class=\"i-circ g im-video\"><span class=\"lgm\" aria-hidden=\"true\"></span><svg width=\"27\" height=\"19\" viewBox=\"0 0 28 20\" aria-hidden=\"true\"><rect x=\"1.2\" y=\"2.2\" width=\"17.6\" height=\"15.6\" rx=\"4.5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.1\"></rect><path d=\"M20 8.3 26.5 4.2v11.6L20 11.7z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.1\" stroke-linejoin=\"round\"></path></svg></span>\n<span class=\"i-circ g im-plus\"><span class=\"lgm\" aria-hidden=\"true\"></span><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-hidden=\"true\"><path d=\"M10 2.5v15M2.5 10h15\" stroke=\"currentColor\" stroke-width=\"2.1\" stroke-linecap=\"round\"></path></svg></span>\n<span class=\"i-cap g im-field\"><span class=\"lgm\" aria-hidden=\"true\"></span><span class=\"{{fieldCls}}\">{{fieldText}}</span><sc-if value=\"{{typing}}\" hint-placeholder-val=\"{{ false }}\"><span class=\"im-send {{sendCls}}\"><svg width=\"17\" height=\"17\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 19V5M5 12l7-7 7 7\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></span></sc-if><sc-if value=\"{{idle}}\" hint-placeholder-val=\"{{ true }}\"><svg width=\"22\" height=\"18\" viewBox=\"0 0 22 18\" aria-hidden=\"true\"><path d=\"M2 7v4M6 4v10M10 1.5v15M14 5v8M18 3v12\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"></path></svg></sc-if></span>\n</sc-if>\n\n<sc-if value=\"{{isWa}}\" hint-placeholder-val=\"{{ false }}\">\n<div class=\"wa-bar\"></div>\n<span class=\"i-circ wa-back\"><svg width=\"12\" height=\"20\" viewBox=\"0 0 12 20\" aria-hidden=\"true\"><path d=\"M10 2 2.5 10 10 18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></span>\n<img class=\"i-avatar wa-avatar\" src=\"a/76a053a3dff7d6a7cd35900afef7e348.svg\" alt=\"\">\n<span class=\"wa-who\"><strong>Droid</strong><small class=\"sub\">{{sub}}</small></span>\n<span class=\"i-cap wa-calls\"><svg width=\"27\" height=\"19\" viewBox=\"0 0 28 20\" aria-hidden=\"true\"><rect x=\"1.2\" y=\"2.2\" width=\"17.6\" height=\"15.6\" rx=\"4.5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.1\"></rect><path d=\"M20 8.3 26.5 4.2v11.6L20 11.7z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.1\" stroke-linejoin=\"round\"></path></svg><svg width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M6.6 2.8 9 2.3l2 4.6-2.3 1.6a11.5 11.5 0 0 0 6.8 6.8l1.6-2.3 4.6 2-.5 2.4a2.4 2.4 0 0 1-2.4 1.9A17.4 17.4 0 0 1 2.7 5.2a2.4 2.4 0 0 1 1.9-2.4z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\"></path></svg></span>\n<div class=\"wa-compose\"></div>\n<span class=\"wa-plus\"><svg width=\"25\" height=\"25\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 3v18M3 12h18\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"></path></svg></span>\n<span class=\"wa-field\"><span class=\"host {{fieldCls}}\">{{typedText}}</span><svg width=\"22\" height=\"22\" viewBox=\"0 0 22 22\" aria-hidden=\"true\"><path d=\"M20 11.5V7a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v8a5 5 0 0 0 5 5h4.5z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linejoin=\"round\"></path><path d=\"M11.5 20v-3.5a5 5 0 0 1 5-5H20\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\"></path></svg></span>\n<span class=\"wa-cam\"><svg width=\"27\" height=\"23\" viewBox=\"0 0 26 22\" aria-hidden=\"true\"><path d=\"M2.5 6.5h4.2l2-3h8.6l2 3h4.2v12.5H2.5z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\"></path><circle cx=\"13\" cy=\"12.4\" r=\"4\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"></circle></svg></span>\n<span class=\"wa-mic {{sendCls}}\"><sc-if value=\"{{typing}}\" hint-placeholder-val=\"{{ false }}\"><svg width=\"17\" height=\"17\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M21.5 2.6 2.8 10.1c-.9.4-.9 1.6 0 1.9l4.7 1.6 1.8 5.6c.3.9 1.4 1.1 2 .4l2.6-2.7 4.8 3.5c.7.5 1.7.1 1.9-.8l3.1-15.6c.2-1-.8-1.8-1.7-1.4zM9.5 14.2l8.6-7.4-6.8 8.7-.4 3.1z\" fill=\"currentColor\"></path></svg></sc-if><sc-if value=\"{{idle}}\" hint-placeholder-val=\"{{ true }}\"><svg width=\"15\" height=\"21\" viewBox=\"0 0 16 22\" aria-hidden=\"true\"><rect x=\"4\" y=\"1.2\" width=\"8\" height=\"12.6\" rx=\"4\" fill=\"currentColor\"></rect><path d=\"M1.2 10a6.8 6.8 0 0 0 13.6 0M8 17v3.8\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"></path></svg></sc-if></span>\n</sc-if>\n\n<sc-if value=\"{{isTg}}\" hint-placeholder-val=\"{{ false }}\">\n<div class=\"i-fade\" style=\"opacity: .35\"></div>\n<span class=\"i-circ g tg-back\"><span class=\"lgm\" aria-hidden=\"true\"></span><svg width=\"12\" height=\"20\" viewBox=\"0 0 12 20\" aria-hidden=\"true\"><path d=\"M10 2 2.5 10 10 18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></span>\n<span class=\"i-cap g tg-name\"><span class=\"lgm\" aria-hidden=\"true\"></span><strong>Droid</strong><small class=\"sub\">{{sub}}</small></span>\n<img class=\"i-avatar tg-avatar\" src=\"a/76a053a3dff7d6a7cd35900afef7e348.svg\" alt=\"\">\n<span class=\"i-circ tg-menu\"><svg width=\"18\" height=\"14\" viewBox=\"0 0 18 14\" aria-hidden=\"true\"><path d=\"M1.5 1.5h15M1.5 7h15M1.5 12.5h15\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"></path></svg></span>\n<span class=\"i-circ g tg-clip\"><span class=\"lgm\" aria-hidden=\"true\"></span><svg width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"m20.5 11.4-8.6 8.6a5.8 5.8 0 0 1-8.2-8.2l8.6-8.6a3.9 3.9 0 0 1 5.5 5.5l-8.6 8.6a1.9 1.9 0 0 1-2.7-2.7l7.9-7.9\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"></path></svg></span>\n<span class=\"i-cap g tg-field\"><span class=\"lgm\" aria-hidden=\"true\"></span><span class=\"{{fieldCls}}\">{{fieldText}}</span><span class=\"e\"><svg width=\"23\" height=\"23\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"9.5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"></circle><circle cx=\"8.8\" cy=\"10\" r=\"1.2\" fill=\"currentColor\"></circle><circle cx=\"15.2\" cy=\"10\" r=\"1.2\" fill=\"currentColor\"></circle><path d=\"M8 14.2a4.6 4.6 0 0 0 8 0\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\"></path></svg></span><span class=\"tg-send {{sendCls}}\"><svg width=\"17\" height=\"17\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M21.5 2.6 2.8 10.1c-.9.4-.9 1.6 0 1.9l4.7 1.6 1.8 5.6c.3.9 1.4 1.1 2 .4l2.6-2.7 4.8 3.5c.7.5 1.7.1 1.9-.8l3.1-15.6c.2-1-.8-1.8-1.7-1.4zM9.5 14.2l8.6-7.4-6.8 8.7-.4 3.1z\" fill=\"currentColor\"></path></svg></span></span>\n</sc-if>\n\n<sc-if value=\"{{isApp}}\" hint-placeholder-val=\"{{ false }}\">\n<div class=\"d-top\"><span class=\"d-back\"><svg width=\"27\" height=\"27\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m15 18-6-6 6-6\"></path></svg></span><span class=\"d-av\"><dc-import name=\"Mascot\" mood=\"{{perchMood}}\" size=\"38\" hint-size=\"38px,34px\"></dc-import></span><span class=\"d-who\"><strong>Droid</strong><small class=\"sub\">{{sub}}</small></span><sc-if value=\"{{busy}}\" hint-placeholder-val=\"{{ false }}\"><span class=\"d-stop\">Stop</span></sc-if></div>\n<span class=\"d-box\"><span class=\"{{fieldCls}}\">{{fieldText}}</span><span class=\"d-send {{sendCls}}\"><svg width=\"17\" height=\"17\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 19V5M5 12l7-7 7 7\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></span></span>\n</sc-if>\n\n<div class=\"i-status\"><span>{{clock}}</span><span class=\"r\"><svg width=\"19\" height=\"12\" viewBox=\"0 0 19 12\" aria-hidden=\"true\"><rect x=\"0\" y=\"8\" width=\"3.2\" height=\"4\" rx=\"1\" fill=\"currentColor\"></rect><rect x=\"5\" y=\"5.5\" width=\"3.2\" height=\"6.5\" rx=\"1\" fill=\"currentColor\"></rect><rect x=\"10\" y=\"3\" width=\"3.2\" height=\"9\" rx=\"1\" fill=\"currentColor\"></rect><rect x=\"15\" y=\"0\" width=\"3.2\" height=\"12\" rx=\"1\" fill=\"currentColor\"></rect></svg><svg width=\"17\" height=\"12\" viewBox=\"0 0 17 12\" aria-hidden=\"true\"><path d=\"M8.5 2.4c2.4 0 4.6.9 6.3 2.5l1.2-1.3A10.8 10.8 0 0 0 8.5.6 10.8 10.8 0 0 0 1 3.6l1.2 1.3a9 9 0 0 1 6.3-2.5zm0 3.6c1.4 0 2.7.5 3.7 1.4l1.2-1.3a7.2 7.2 0 0 0-9.8 0l1.2 1.3c1-.9 2.3-1.4 3.7-1.4zm0 3.5L6.4 7.8a3 3 0 0 1 4.2 0z\" fill=\"currentColor\"></path></svg><span class=\"i-batt\">85</span></span></div>\n<span class=\"i-home\"></span>\n</div></div>\n<span class=\"ios-island\"></span>\n</div>\n<div class=\"perch\" aria-hidden=\"true\"><dc-import name=\"Mascot\" mood=\"{{perchMood}}\" size=\"{{perchSize}}\" hint-size=\"118px,105px\"></dc-import></div>\n<div class=\"floor\" aria-hidden=\"true\"></div>\n</div>\n</div>\n<div class=\"hs-col r\">\n<p class=\"hs-label\">Ask it to</p>\n<div class=\"hs-stack\" role=\"tablist\" aria-label=\"Example task\"><span class=\"lgm\" aria-hidden=\"true\"></span>\n<sc-for list=\"{{tasks}}\" as=\"t\" hint-placeholder-count=\"4\">\n<button type=\"button\" role=\"tab\" class=\"hs-tile {{t.cls}}\" aria-selected=\"{{t.on}}\" onClick=\"{{t.pick}}\"><span class=\"hs-fill\" style=\"color: {{t.color}}\"><span class=\"hs-glyph {{t.glyph}}\"></span></span><span class=\"hs-tx\"><strong>{{t.label}}</strong><small>{{t.note}}</small></span></button>\n</sc-for>\n</div>\n<p class=\"hs-models\">Works with<span class=\"hs-glyph si-claude\" style=\"color: #d97757\"></span><span class=\"hs-glyph si-gemini\" style=\"color: #4f6bed\"></span><span class=\"hs-glyph si-gpt\" style=\"color: #111113\"></span><span class=\"hs-glyph si-llama\" style=\"color: #0467df\"></span>and more</p>\n</div>\n</div>\n</div>", {"photo":"","bg":"#52706a","tone":"dark","pos":"50% 100%"}, (DCLogic) => {
const LIVE = {
  food: [
    { me: 'Order my usual from KFC' },
    { them: 'On it. Opening Uber Eats.' },
    { them: '12pc Chicken Bucket for $21.99, down from $34.99. Place the order?', ask: true },
    { me: 'Yes', reply: true },
    { them: 'Placed. It arrives between 1:10 and 1:25 pm. I will check on the driver every 8 minutes.', done: true }
  ],
  driver: [
    { me: 'Where is my driver?' },
    { them: 'Checking Uber Eats.' },
    { them: 'About 6 minutes away, two streets over. I will tell you when he pulls up.' },
    { them: 'He is outside now.', done: true }
  ],
  music: [
    { me: 'Play my focus playlist, not too loud' },
    { them: 'Opening Spotify.' },
    { them: 'Focus is playing at 40% volume. Tell me when to stop.', done: true }
  ],
  habit: [
    { me: 'I like a quiet phone after 10 pm' },
    { them: 'Noted. After 10 pm I will keep things quiet.' },
    { me: 'Make that a routine' },
    { them: 'Saved a skill called quiet mode. It turns on Do Not Disturb and lowers the ring volume.', done: true }
  ]
};
const ORDER = { ch: ['whatsapp', 'imessage', 'telegram', 'app'], model: ['claude', 'gemini', 'gpt', 'llama'], task: ['food', 'driver', 'music', 'habit'] };
const DEF = { ch: 'whatsapp', model: 'claude', task: 'food' };
const IDLE_SUB = { whatsapp: 'online', telegram: 'bot', app: 'Running on your phone', imessage: '' };
const BUSY_SUB = { whatsapp: 'typing…', telegram: 'typing…', app: 'Working on it' };
const BUNNY = 'a/b96ca2b2df1f9dbc9f9c8b840e872f5b.svg';
const BUNNY_HAPPY = 'a/0b2cf696e63eaeef9ae3e3917bb43095.svg';

class Component extends DCLogic {
  componentDidMount() {
    this.run = 0;
    this.serial = 0;
    this.nudge = 0;
    this.sim = { items: [], typed: null, busy: false, press: false, clock: 52, phone: '', happy: false };
    this.reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.kick = setTimeout(() => this.play(DEF.ch, DEF.task), 700);
    this.startTilt();
    this.loadGlass();
  }
  async loadGlass() {
    try {
      const React = await import('https://cdn.jsdelivr.net/npm/react@19.3.1/+esm');
      const { createRoot } = await import('https://cdn.jsdelivr.net/npm/react-dom@19.3.1/client/+esm');
      const { Glass } = await import('https://cdn.jsdelivr.net/npm/glisse@0.6.0/+esm');
      if (this.dead) return;
      const mount = () => {
        document.querySelectorAll('.pe .sim .lgm:not([data-lg]), .pe .hs-stack > .lgm:not([data-lg])').forEach((n) => {
          n.setAttribute('data-lg', '');
          createRoot(n).render(React.createElement(Glass, { style: { position: 'absolute', inset: 0, borderRadius: 'inherit' } }));
        });
      };
      mount();
      this.glassTimer = setInterval(mount, 400);
    } catch (e) {}
  }
  wait(ms) {
    return new Promise((r) => setTimeout(r, this.reduce ? 0 : ms));
  }
  paint(done) {
    if (!this.dead) this.setState({ tick: ((this.state && this.state.tick) || 0) + 1 }, done);
  }
  glide(mutate) {
    const track = document.querySelector('.pe .sim .i-track');
    const before = track ? track.offsetHeight : 0;
    let carry = 0;
    if (track) { try { carry = new DOMMatrixReadOnly(getComputedStyle(track).transform).m42 || 0; } catch (e) {} }
    mutate();
    this.paint(() => {
      const t = document.querySelector('.pe .sim .i-track');
      if (!t || this.reduce) return;
      const delta = t.offsetHeight - before + carry;
      if (Math.abs(delta) < 0.5) return;
      t.style.transition = 'none';
      t.style.transform = 'translateY(' + delta + 'px)';
      t.offsetHeight;
      t.style.transition = 'transform 420ms cubic-bezier(.23,1,.32,1)';
      t.style.transform = 'translateY(0)';
    });
  }
  cur(key) {
    return (this.state && this.state[key]) || DEF[key];
  }
  add(item, drops) {
    item.key = ++this.serial;
    item.at = Date.now();
    this.glide(() => {
      (drops || []).forEach((k) => this.drop(k));
      this.sim.items.push(item);
    });
    return item;
  }
  drop(kind) {
    this.sim.items = this.sim.items.filter((x) => x.kind !== kind);
  }
  cheer() {
    this.sim.happy = true;
    this.paint();
    clearTimeout(this.cheerT);
    this.cheerT = setTimeout(() => { this.sim.happy = false; this.paint(); }, 1800);
  }
  async play(app, task) {
    const id = ++this.run;
    const live = () => id === this.run && !this.dead;
    const buttons = app === 'telegram' || app === 'app';
    Object.assign(this.sim, { items: [], typed: null, busy: false, press: false, clock: 52, progress: 0 });
    this.add({ kind: 'day' });
    await this.wait(500);
    const lines = LIVE[task];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (!live()) return;
      if (l.me) {
        const keys = this.sim.items.find((x) => x.kind === 'keys');
        if (l.reply && keys) {
          keys.hit = true; this.paint();
          await this.wait(260);
          keys.gone = true; this.paint();
          await this.wait(200);
          if (!live()) return;
          this.glide(() => this.drop('keys'));
        } else {
          this.sim.typed = '';
          for (const c of l.me) {
            if (!live()) return;
            this.sim.typed += c; this.paint();
            await this.wait(34 + Math.random() * 46);
          }
          await this.wait(260);
          if (!live()) return;
          this.sim.press = true; this.paint();
          await this.wait(130);
          if (!live()) return;
          this.sim.press = false;
          this.sim.typed = null;
          this.add({ kind: 'me', text: l.me, t: this.sim.clock }, ['delivered']);
          if (app === 'imessage') {
            await this.wait(380);
            if (!live()) return;
            this.add({ kind: 'delivered' });
          }
        }
      } else {
        if (app === 'imessage') this.add({ kind: 'dots' });
        else { this.sim.busy = true; this.paint(); }
        await this.wait(l.ask ? 1100 : 900);
        if (!live()) return;
        this.sim.busy = false;
        const text = l.ask && !buttons ? l.them.replace('Place the order?', 'Reply yes to place the order.') : l.them;
        this.add({ kind: 'them', text, t: this.sim.clock }, ['dots', 'delivered']);
        if (l.ask && buttons) {
          await this.wait(160);
          if (!live()) return;
          this.add({ kind: 'keys' });
        }
        if (l.done) this.cheer();
        this.sim.clock += 1;
      }
      this.sim.progress = (i + 1) / lines.length;
      this.paint();
      await this.wait(l.me ? 520 : l.ask ? 1500 : 900);
    }
    if (this.reduce || (this.state && this.state.locked)) return;
    await this.wait(3000);
    if (!live() || (this.state && this.state.locked)) return;
    const step = (k) => ORDER[k][(ORDER[k].indexOf(this.cur(k)) + 1) % ORDER[k].length];
    const ch = step('ch');
    this.switchTo(ch === ORDER.ch[0] ? { ch, task: step('task') } : { ch });
  }
  async switchTo(patch) {
    const ch = patch.ch || this.cur('ch');
    const task = patch.task || this.cur('task');
    this.run += 1;
    const ticket = this.run;
    this.nudge = 5;
    if (this.reduce) { this.setState(patch); this.play(ch, task); return; }
    this.sim.phone = 'leaving'; this.paint();
    await this.wait(220);
    if (ticket !== this.run || this.dead) return;
    this.sim.items = [];
    this.sim.typed = null;
    const tr = document.querySelector('.pe .sim .i-track');
    if (tr) { tr.style.transition = 'none'; tr.style.transform = 'none'; }
    this.sim.phone = 'entering';
    this.setState(patch);
    requestAnimationFrame(() => requestAnimationFrame(() => { this.sim.phone = ''; this.paint(); }));
    this.play(ch, task);
  }
  pick(key, id) {
    if (id === this.cur(key) && this.state && this.state.locked) return;
    this.switchTo({ [key]: id, locked: true });
  }
  startTilt() {
    if (this.reduce || !(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches)) return;
    let tx = -14, ty = 6, x = -14, y = 6, vx = 0, vy = 0;
    this.onMove = (e) => {
      tx = -14 + (e.clientX / window.innerWidth - 0.5) * 16;
      ty = 6 - (e.clientY / window.innerHeight - 0.5) * 9;
    };
    window.addEventListener('pointermove', this.onMove);
    const tick = () => {
      if (!this.phoneEl || !this.phoneEl.isConnected) {
        this.phoneEl = document.querySelector('.pe .sim .ios');
        if (this.phoneEl) this.phoneEl.style.transition = 'none';
      }
      const ax = (tx + this.nudge - x) * 0.06 - vx * 0.28;
      const ay = (ty - y) * 0.06 - vy * 0.28;
      vx += ax; vy += ay; x += vx; y += vy;
      this.nudge *= 0.9;
      if (this.phoneEl) {
        this.phoneEl.style.setProperty('--ry', x.toFixed(2) + 'deg');
        this.phoneEl.style.setProperty('--rx', y.toFixed(2) + 'deg');
        this.phoneEl.style.setProperty('--gx', (50 + (x + 14) * 5).toFixed(1) + '%');
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }
  simVals(app) {
    const sim = this.sim || { items: [], typed: null, busy: false, press: false, clock: 52, phone: '', happy: false };
    const BUB = { imessage: 'imb', whatsapp: 'wab', telegram: 'tgb', app: 'ddb' };
    const its = sim.items;
    const items = its.map((it, i) => {
      const pop = Date.now() - (it.at || 0) < 450 ? (it.key % 2 ? ' pa' : ' pb') : '';
      const base = { key: String(it.key), text: '', dots: false, hasTm: false, ticks: false, keys: false, tm: '', hit: '', yes: '' };
      if (it.kind === 'day') return { ...base, cls: ({ imessage: 'stamp', app: 'stamp', whatsapp: 'wa-day', telegram: 'tg-day' })[app] + pop, text: app === 'imessage' || app === 'app' ? 'Today 12:52 PM' : 'Today' };
      if (it.kind === 'delivered') return { ...base, cls: 'im-delivered' + pop, text: 'Delivered' };
      if (it.kind === 'dots') return { ...base, cls: 'imb them typing mt' + pop, dots: true };
      if (it.kind === 'keys') return { ...base, cls: (app === 'telegram' ? 'tg-keys' : 'd-keys') + (it.gone ? ' gone' : '') + pop, keys: true, hit: it.hit ? 'hit' : '', yes: app === 'telegram' ? '✓ Place order' : 'Place order' };
      const who = it.kind;
      const prev = its[i - 1];
      const next = its[i + 1];
      const last = !next || next.kind !== who;
      const mt = !prev || prev.kind !== who;
      const hasTm = app === 'whatsapp' || app === 'telegram';
      return { ...base, cls: BUB[app] + ' ' + who + (last ? ' last' : '') + (mt ? ' mt' : '') + pop, text: it.text, hasTm, tm: '12:' + String(Math.min(59, it.t)) + (app === 'whatsapp' ? ' PM' : ''), ticks: hasTm && who === 'me' };
    });
    const typing = sim.typed !== null;
    const placeholder = ({ imessage: 'iMessage', telegram: 'Message', app: sim.busy ? "Add to what it's doing" : 'Ask Droid to do something', whatsapp: '' })[app];
    return {
      app,
      isIm: app === 'imessage', isWa: app === 'whatsapp', isTg: app === 'telegram', isApp: app === 'app',
      items,
      typing,
      idle: !typing,
      fieldText: typing ? sim.typed : placeholder,
      typedText: typing ? sim.typed : '',
      fieldCls: typing ? 'typed' : '',
      sendCls: sim.press ? 'pz' : '',
      busy: sim.busy,
      sub: sim.busy ? BUSY_SUB[app] : IDLE_SUB[app],
      clock: '12:' + String(Math.min(59, sim.clock)),
      phoneCls: sim.phone,
      perchMood: sim.happy ? 'happy' : sim.busy ? 'working' : typing ? 'listen' : 'idle',
      perchSize: 118,
      progress: sim.progress || 0
    };
  }
  componentWillUnmount() {
    this.run += 1;
    this.dead = true;
    clearTimeout(this.kick);
    clearInterval(this.glassTimer);
    clearTimeout(this.cheerT);
    cancelAnimationFrame(this.raf);
    window.removeEventListener('pointermove', this.onMove);
  }
  renderVals() {
    const s = this.state || {};
    const ch = s.ch || 'whatsapp';
    const task = s.task || 'food';
    const sv = this.simVals(ch);
    const LABEL = { food: 'Order dinner', driver: 'Track the driver', music: 'Play focus music', habit: 'Remember a habit' };
    return {
      photo: this.props.photo || '',
      grain: !this.props.photo,
      bg: this.props.bg || '#52706a',
      tone: this.props.tone || 'dark',
      heroPos: this.props.pos || '50% 100%',
      channels: [
        ['whatsapp', 'WhatsApp', 'Through a Photon account', 'a/2b2586b9a1c3e1d689829b5c4bb1f099.svg'],
        ['imessage', 'iMessage', 'Through a Photon account', 'a/5cf0bc716a3a000befbf9f3191afa859.svg'],
        ['telegram', 'Telegram', 'Your own bot, two minutes', 'a/82e3ece9595f6751d14547c766e908d2.svg'],
        ['app', 'The Droid app', 'Nothing to set up', 'a/76a053a3dff7d6a7cd35900afef7e348.svg']
      ].map(([id, label, note, img]) => ({
        label, note, img,
        bg: 'transparent',
        glyph: '',
        on: String(id === ch),
        cls: id === ch ? 'on' : '',
        progress: id === ch ? String(sv.progress) : '0',
        pick: () => this.pick('ch', id)
      })),
      tasks: [
        ['food', 'Order dinner', 'Your usual, from Uber Eats', 'fi-food', '#FF8A00'],
        ['driver', 'Track the driver', 'Checks in every 8 minutes', 'fi-pin', '#FF3B30'],
        ['music', 'Play focus music', 'Spotify, at 40% volume', 'fi-music', '#22B357'],
        ['habit', 'Remember a habit', 'Saved as a skill', 'fi-moon', '#8E5CF7']
      ].map(([id, label, note, glyph, color]) => ({
        label, note, glyph, color,
        on: String(id === task),
        cls: id === task ? 'on' : '',
        pick: () => this.pick('task', id)
      })),
      ...sv,
      phoneLabel: 'Droid in ' + ch + ': ' + LABEL[task]
    };
  }
}
return Component;
});

DC.define("Paper", "<div class=\"pe\" style=\"font-family: InterVariable, system-ui, sans-serif; letter-spacing: -0.011em; color: var(--ink); background: var(--surface); min-height: 100%; {{tokens}}\">\n\n<nav style=\"position: relative; z-index: 2; max-width: 1200px; margin: 0 auto; padding: 18px 40px; height: 76px; box-sizing: border-box; display: flex; align-items: center; gap: 24px\">\n<a href=\"#top\" style=\"display: flex; align-items: center; gap: 10px; text-decoration: none; font-weight: 600; font-size: 19px; letter-spacing: -0.02em\"><img src=\"a/76a053a3dff7d6a7cd35900afef7e348.svg\" alt=\"\" style=\"width: 30px; height: 30px; border-radius: 8px\">Droid</a>\n<div class=\"navlinks\" style=\"display: flex; gap: 28px; font-size: 15px; font-weight: 500; margin: 0 auto\">\n<a class=\"dim\" href=\"#how\" style=\"text-decoration: none\">How it works</a>\n<a class=\"dim\" href=\"#install\" style=\"text-decoration: none\">Install</a>\n<a class=\"dim\" href=\"https://droid.withaster.dev/privacy\" style=\"text-decoration: none\">Privacy</a>\n</div>\n<a class=\"btn-dark press\" href=\"#install\" style=\"height: 40px; padding: 0 20px; border-radius: 14px; display: inline-flex; align-items: center; text-decoration: none; font-size: 15px; font-weight: 500\">Download</a>\n</nav>\n\n<header id=\"top\" style=\"position: relative; z-index: 1; padding: 44px 24px 0; display: flex; flex-direction: column; align-items: center; text-align: center\">\n<a href=\"https://github.com/Zfinix/droid/releases/latest\" class=\"dim\" style=\"display: inline-flex; align-items: center; gap: 10px; text-decoration: none; font-size: 15px; font-weight: 500\"><span style=\"height: 26px; padding: 0 10px; border-radius: 999px; display: inline-flex; align-items: center; font-size: 13.5px; box-shadow: inset 0 0 0 1px rgba(0,0,0,.12)\">New</span>Droid 0.3.2, ready in three steps</a>\n<h1 style=\"margin: 24px 0 0; font-size: clamp(48px, 6.2vw, 86px); line-height: 1; letter-spacing: -0.045em; color: var(--ink); text-wrap: balance\">Your phone. Any agent.</h1>\n<p style=\"margin: 20px auto 0; max-width: 38em; font-size: 19px; line-height: 1.5; letter-spacing: -0.014em; color: var(--body); text-wrap: pretty\">A free, open source app that runs an AI agent on your Android phone. Text it from the chat app you already use, and it taps through your apps for you.</p>\n<div style=\"margin-top: 28px; display: flex; gap: 12px; flex-wrap: wrap; justify-content: center\">\n<a class=\"btn-dark press\" href=\"https://droid.withaster.dev/download\" style=\"height: 48px; padding: 0 32px; border-radius: 16px; display: inline-flex; align-items: center; gap: 10px; text-decoration: none; font-size: 16px; font-weight: 500\"><span class=\"and\" aria-hidden=\"true\"></span>Download for Android</a>\n<a class=\"btn-light press\" href=\"https://github.com/Zfinix/droid\" style=\"height: 48px; padding: 0 28px; border-radius: 16px; display: inline-flex; align-items: center; gap: 10px; text-decoration: none; font-size: 16px; font-weight: 500\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\" style=\"flex-shrink: 0\"><path d=\"M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12\"></path></svg>Star on GitHub</a>\n</div>\n<p style=\"margin: 16px 0 0; font-size: 14px; font-weight: 500; color: var(--muted)\">Android 8 and up. Free, no account.</p>\n\n<div style=\"width: calc(100% + 48px); margin: 40px -24px 0; padding: 0 24px; box-sizing: border-box\">\n<dc-import name=\"Hero\" photo=\"{{photo}}\" pos=\"{{heroPos}}\" bg=\"{{bg}}\" tone=\"{{tone}}\" hint-size=\"1288px,880px\"></dc-import>\n</div>\n</header>\n\n<section id=\"how\" style=\"max-width: 1200px; margin: 0 auto; padding: 140px 40px 40px; display: flex; flex-direction: column; gap: 144px\">\n<div style=\"height: 1px; background: rgba(0,0,0,.1); margin-bottom: -80px\"></div>\n\n<div class=\"row\" style=\"display: flex; align-items: center; gap: 72px\">\n<div style=\"flex: 1 1 0; min-width: 0; height: 480px; border-radius: 28px; overflow: hidden; position: relative; box-shadow: inset 0 0 0 1px rgba(0,0,0,.06); background: {{card1}}\">\n<div class=\"grain\" aria-hidden=\"true\"></div>\n<div style=\"position: absolute; left: 50%; top: 52px; width: 410px; margin-left: -205px; transform: scale(.8); transform-origin: top center\"><dc-import name=\"Screen\" screen=\"where\" theme=\"Light\" hint-size=\"410px,864px\"></dc-import></div>\n</div>\n<div style=\"flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 16px\">\n<h2 style=\"margin: 0; font-size: 36px; line-height: 1.15; letter-spacing: -0.03em; font-weight: 600; color: var(--ink)\">Text it like a friend</h2>\n<p style=\"margin: 0; font-size: 18px; line-height: 1.55; font-weight: 500; color: var(--body)\">Chat in the app with nothing to set up, or message it from iMessage, WhatsApp or Telegram. It answers from your phone.</p>\n<a class=\"dim\" href=\"https://github.com/Zfinix/droid/blob/main/docs/SETUP.md\" style=\"font-size: 16px; font-weight: 500; color: var(--link); text-decoration: none\">How to connect a chat app →</a>\n</div>\n</div>\n\n<div class=\"row-rev\" style=\"display: flex; flex-direction: row-reverse; align-items: center; gap: 72px\">\n<div style=\"flex: 1 1 0; min-width: 0; height: 480px; border-radius: 28px; overflow: hidden; position: relative; box-shadow: inset 0 0 0 1px rgba(0,0,0,.06); background: {{card2}}\">\n<div class=\"grain\" aria-hidden=\"true\"></div>\n<div style=\"position: absolute; left: 50%; top: 52px; width: 410px; margin-left: -205px; transform: scale(.8); transform-origin: top center\"><dc-import name=\"Screen\" screen=\"model\" theme=\"Light\" hint-size=\"410px,864px\"></dc-import></div>\n</div>\n<div style=\"flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 16px\">\n<h2 style=\"margin: 0; font-size: 36px; line-height: 1.15; letter-spacing: -0.03em; font-weight: 600; color: var(--ink)\">Free to start, any model after</h2>\n<p style=\"margin: 0; font-size: 18px; line-height: 1.55; font-weight: 500; color: var(--body)\">Try it on free models with no account. Switch to Ollama or LM Studio on your computer, or any provider key, whenever you like.</p>\n<a class=\"dim\" href=\"https://github.com/Zfinix/droid/blob/main/docs/PROVIDERS.md\" style=\"font-size: 16px; font-weight: 500; color: var(--link); text-decoration: none\">See every provider →</a>\n</div>\n</div>\n\n<div class=\"row\" style=\"display: flex; align-items: center; gap: 72px\">\n<div style=\"flex: 1 1 0; min-width: 0; height: 480px; border-radius: 28px; overflow: hidden; position: relative; box-shadow: inset 0 0 0 1px rgba(0,0,0,.06); background: {{card3}}\">\n<div class=\"grain\" aria-hidden=\"true\"></div>\n<div style=\"position: absolute; left: 50%; top: 52px; width: 410px; margin-left: -205px; transform: scale(.8); transform-origin: top center\"><dc-import name=\"Screen\" screen=\"chat\" theme=\"Light\" hint-size=\"410px,864px\"></dc-import></div>\n</div>\n<div style=\"flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 16px\">\n<h2 style=\"margin: 0; font-size: 36px; line-height: 1.15; letter-spacing: -0.03em; font-weight: 600; color: var(--ink)\">It asks before anything risky</h2>\n<p style=\"margin: 0; font-size: 18px; line-height: 1.55; font-weight: 500; color: var(--body)\">Before it pays, sends or calls, it shows you exactly what will happen and waits for your yes. Stop is always one tap away.</p>\n</div>\n</div>\n\n<div class=\"row-rev\" style=\"display: flex; flex-direction: row-reverse; align-items: center; gap: 72px\">\n<div style=\"flex: 1 1 0; min-width: 0; height: 480px; border-radius: 28px; overflow: hidden; position: relative; box-shadow: inset 0 0 0 1px rgba(0,0,0,.06); background: {{card4}}\">\n<div class=\"grain\" aria-hidden=\"true\"></div>\n<div style=\"position: absolute; left: 50%; top: 52px; width: 410px; margin-left: -205px; transform: scale(.8); transform-origin: top center\"><dc-import name=\"Screen\" screen=\"home\" theme=\"Light\" hint-size=\"410px,864px\"></dc-import></div>\n</div>\n<div style=\"flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 16px\">\n<h2 style=\"margin: 0; font-size: 36px; line-height: 1.15; letter-spacing: -0.03em; font-weight: 600; color: var(--ink)\">Your phone, your keys</h2>\n<p style=\"margin: 0; font-size: 18px; line-height: 1.55; font-weight: 500; color: var(--body)\">It runs on your Android, not someone's cloud. Keys stay on the phone, the code is open, and Stop is one tap.</p>\n<a class=\"dim\" href=\"https://droid.withaster.dev/privacy\" style=\"font-size: 16px; font-weight: 500; color: var(--link); text-decoration: none\">Read the privacy page →</a>\n</div>\n</div>\n</section>\n\n<section id=\"gallery\" style=\"padding: 140px 0 0\">\n<div style=\"max-width: 1200px; margin: 0 auto; padding: 0 40px; display: flex; flex-wrap: wrap; align-items: flex-end; gap: 24px\">\n<div style=\"flex: 1 1 420px; min-width: 0; display: flex; flex-direction: column; gap: 14px\">\n<h2 style=\"margin: 0; font-size: 44px; line-height: 1.08; letter-spacing: -0.03em; font-weight: 600; color: var(--ink); text-wrap: balance\">Have a look around</h2>\n<p style=\"margin: 0; font-size: 18px; line-height: 1.55; font-weight: 500; color: var(--body); text-wrap: pretty\">Every screen of the real app, from the first hello to settings. Scroll through, then flip it to dark.</p>\n</div>\n<div style=\"display: flex; align-items: center; gap: 12px\">\n<div role=\"group\" aria-label=\"Theme\" style=\"display: flex; gap: 4px; padding: 4px; border-radius: 14px; background: rgba(0,0,0,.05)\">\n<sc-for list=\"{{galThemes}}\" as=\"t\" hint-placeholder-count=\"2\">\n<button type=\"button\" class=\"press\" onClick=\"{{t.pick}}\" aria-pressed=\"{{t.on}}\" style=\"{{t.style}}\">{{t.label}}</button>\n</sc-for>\n</div>\n<div class=\"gal-arrows\" style=\"display: flex; gap: 8px\">\n<button type=\"button\" class=\"gal-arrow press\" onClick=\"{{galPrev}}\" aria-label=\"Previous screens\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m15 18-6-6 6-6\"></path></svg></button>\n<button type=\"button\" class=\"gal-arrow press\" onClick=\"{{galNext}}\" aria-label=\"Next screens\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 18 6-6-6-6\"></path></svg></button>\n</div>\n</div>\n</div>\n<div id=\"gal-strip\" class=\"gal\" style=\"margin-top: 44px\">\n<sc-for list=\"{{galShots}}\" as=\"g\" hint-placeholder-count=\"7\">\n<figure class=\"gal-shot\">\n<div class=\"gal-ph\"><div><dc-import name=\"Screen\" screen=\"{{g.id}}\" theme=\"{{galTheme}}\" hint-size=\"410px,864px\"></dc-import></div></div>\n<figcaption style=\"display: flex; flex-direction: column; gap: 3px; padding: 0 6px\"><span style=\"font-size: 16px; font-weight: 600; letter-spacing: -0.015em; color: var(--ink)\">{{g.name}}</span><span style=\"font-size: 14.5px; line-height: 1.45; font-weight: 500; color: var(--muted)\">{{g.sub}}</span></figcaption>\n</figure>\n</sc-for>\n</div>\n</section>\n\n<section id=\"compare\" style=\"max-width: 1100px; margin: 0 auto; padding: 140px 40px 0\">\n<h2 style=\"margin: 0; font-size: 44px; line-height: 1.08; letter-spacing: -0.03em; font-weight: 600; color: var(--ink); text-align: center; text-wrap: balance\">Your agent doesn't need a computer</h2>\n<p style=\"margin: 14px auto 0; text-align: center; font-size: 18px; line-height: 1.55; font-weight: 500; color: var(--body)\">Others need a computer or a rented phone. Droid lives on yours.</p>\n<div style=\"margin-top: 44px; padding: 6px; border-radius: 26px; background: rgba(0,0,0,.035); box-shadow: inset 0 0 0 1px rgba(0,0,0,.05); overflow-x: auto\"><div style=\"min-width: 860px; border-radius: 20px; background: var(--surface); box-shadow: 0 1px 2px rgba(0,0,0,.06), inset 0 1px 0 #fff; overflow: hidden\">\n<div style=\"display: grid; grid-template-columns: minmax(0, 1.3fr) repeat(4, minmax(0, 1fr)); box-shadow: inset 0 -1px 0 rgba(0,0,0,.07)\"><div></div><div style=\"display: flex; align-items: center; gap: 9px; padding: 20px 18px; background: rgba(10,108,240,.045); font-size: 15.5px; font-weight: 600; color: var(--ink); white-space: nowrap\"><img src=\"a/76a053a3dff7d6a7cd35900afef7e348.svg\" alt=\"\" style=\"width: 24px; height: 24px; border-radius: 7px; flex-shrink: 0\">Droid</div><div style=\"display: flex; align-items: center; gap: 9px; padding: 20px 18px; font-size: 15.5px; font-weight: 600; color: var(--ink); white-space: nowrap\"><img src=\"a/5dd1ae604bcf24d92c4478839a765578.png\" alt=\"\" style=\"width: 24px; height: 24px; border-radius: 7px; flex-shrink: 0\">OpenClaw</div><div style=\"display: flex; align-items: center; gap: 9px; padding: 20px 18px; font-size: 15.5px; font-weight: 600; color: var(--ink); white-space: nowrap\"><img src=\"a/93b9ce892b2f91c79c08b8eabb292e9a.png\" alt=\"\" style=\"width: 24px; height: 24px; border-radius: 7px; flex-shrink: 0; box-shadow: inset 0 0 0 1px rgba(0,0,0,.1), 0 0 0 .5px rgba(0,0,0,.12)\">Phone Harness</div><div style=\"display: flex; align-items: center; gap: 9px; padding: 20px 18px; font-size: 15.5px; font-weight: 600; color: var(--ink); white-space: nowrap\"><img src=\"a/3cabcb7b55733c4d05d8accc29693030.png\" alt=\"\" style=\"width: 24px; height: 24px; border-radius: 7px; flex-shrink: 0\">Mobilerun</div></div>\n<div style=\"display: grid; grid-template-columns: minmax(0, 1.3fr) repeat(4, minmax(0, 1fr)); box-shadow: inset 0 -1px 0 rgba(0,0,0,.06)\"><div style=\"display: flex; align-items: center; padding: 15px 24px; font-size: 15px; font-weight: 600; color: var(--ink)\">On the phone itself</div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px; background: rgba(10,108,240,.045);\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"No\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#FF453A\"></circle><path d=\"M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\"></path></svg><span style=\"font-size: 13.5px; font-weight: 500; color: var(--muted); white-space: nowrap\">Computer</span></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"No\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#FF453A\"></circle><path d=\"M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\"></path></svg><span style=\"font-size: 13.5px; font-weight: 500; color: var(--muted); white-space: nowrap\">Computer</span></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"No\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#FF453A\"></circle><path d=\"M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\"></path></svg><span style=\"font-size: 13.5px; font-weight: 500; color: var(--muted); white-space: nowrap\">Cloud</span></div></div><div style=\"display: grid; grid-template-columns: minmax(0, 1.3fr) repeat(4, minmax(0, 1fr)); box-shadow: inset 0 -1px 0 rgba(0,0,0,.06)\"><div style=\"display: flex; align-items: center; padding: 15px 24px; font-size: 15px; font-weight: 600; color: var(--ink)\">Free</div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px; background: rgba(10,108,240,.045);\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg><span style=\"font-size: 13.5px; font-weight: 500; color: var(--muted); white-space: nowrap\">+ a computer</span></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"No\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#FF453A\"></circle><path d=\"M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\"></path></svg><span style=\"font-size: 13.5px; font-weight: 500; color: var(--muted); white-space: nowrap\">$50/mo</span></div></div><div style=\"display: grid; grid-template-columns: minmax(0, 1.3fr) repeat(4, minmax(0, 1fr)); box-shadow: inset 0 -1px 0 rgba(0,0,0,.06)\"><div style=\"display: flex; align-items: center; padding: 15px 24px; font-size: 15px; font-weight: 600; color: var(--ink)\">Any app</div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px; background: rgba(10,108,240,.045);\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"No\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#FF453A\"></circle><path d=\"M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div></div><div style=\"display: grid; grid-template-columns: minmax(0, 1.3fr) repeat(4, minmax(0, 1fr)); box-shadow: inset 0 -1px 0 rgba(0,0,0,.06)\"><div style=\"display: flex; align-items: center; padding: 15px 24px; font-size: 15px; font-weight: 600; color: var(--ink)\">Model included</div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px; background: rgba(10,108,240,.045);\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"No\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#FF453A\"></circle><path d=\"M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"No\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#FF453A\"></circle><path d=\"M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"No\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#FF453A\"></circle><path d=\"M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\"></path></svg></div></div><div style=\"display: grid; grid-template-columns: minmax(0, 1.3fr) repeat(4, minmax(0, 1fr)); box-shadow: inset 0 -1px 0 rgba(0,0,0,.06)\"><div style=\"display: flex; align-items: center; padding: 15px 24px; font-size: 15px; font-weight: 600; color: var(--ink)\">Chat apps</div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px; background: rgba(10,108,240,.045);\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"No\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#FF453A\"></circle><path d=\"M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"No\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#FF453A\"></circle><path d=\"M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\"></path></svg></div></div><div style=\"display: grid; grid-template-columns: minmax(0, 1.3fr) repeat(4, minmax(0, 1fr)); box-shadow: inset 0 -1px 0 rgba(0,0,0,.06)\"><div style=\"display: flex; align-items: center; padding: 15px 24px; font-size: 15px; font-weight: 600; color: var(--ink)\">Away from your desk</div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px; background: rgba(10,108,240,.045);\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"No\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#FF453A\"></circle><path d=\"M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg><span style=\"font-size: 13.5px; font-weight: 500; color: var(--muted); white-space: nowrap\">Paid</span></div></div><div style=\"display: grid; grid-template-columns: minmax(0, 1.3fr) repeat(4, minmax(0, 1fr)); box-shadow: inset 0 -1px 0 rgba(0,0,0,.06)\"><div style=\"display: flex; align-items: center; padding: 15px 24px; font-size: 15px; font-weight: 600; color: var(--ink)\">Coding agents</div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px; background: rgba(10,108,240,.045);\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"No\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#FF453A\"></circle><path d=\"M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div></div><div style=\"display: grid; grid-template-columns: minmax(0, 1.3fr) repeat(4, minmax(0, 1fr)); box-shadow: inset 0 -1px 0 rgba(0,0,0,.06)\"><div style=\"display: flex; align-items: center; padding: 15px 24px; font-size: 15px; font-weight: 600; color: var(--ink)\">iPhone</div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px; background: rgba(10,108,240,.045);\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"No\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#FF453A\"></circle><path d=\"M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"No\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#FF453A\"></circle><path d=\"M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div></div><div style=\"display: grid; grid-template-columns: minmax(0, 1.3fr) repeat(4, minmax(0, 1fr))\"><div style=\"display: flex; align-items: center; padding: 15px 24px; font-size: 15px; font-weight: 600; color: var(--ink)\">Open source</div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px; background: rgba(10,108,240,.045);\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg></div><div style=\"display: flex; gap: 9px; align-items: center; padding: 15px 18px;\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" aria-label=\"Yes\" style=\"flex-shrink: 0\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#22B357\"></circle><path d=\"M5.8 10.4l2.7 2.7 5.7-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></svg><span style=\"font-size: 13.5px; font-weight: 500; color: var(--muted); white-space: nowrap\">Partly</span></div></div>\n</div></div>\n<p style=\"margin: 14px 0 0; text-align: center; font-size: 13.5px; font-weight: 500; color: var(--muted)\">From each project's README and site, November 2026.</p>\n</section>\n\n<section id=\"install\" style=\"max-width: 1200px; margin: 0 auto; padding: 140px 40px 120px; display: flex; flex-direction: column; align-items: center; text-align: center\">\n<dc-import name=\"Mascot\" mood=\"done\" size=\"120\" hint-size=\"120px,107px\"></dc-import>\n<h2 style=\"margin: 18px 0 0; font-size: 44px; line-height: 1.08; letter-spacing: -0.03em; font-weight: 600; color: var(--ink)\">Get started with one download</h2>\n<p style=\"margin: 14px 0 0; font-size: 18px; line-height: 1.55; font-weight: 500; color: var(--body)\">Droid is not on the Play Store yet, so Android asks two extra questions.</p>\n<div class=\"steps\" style=\"margin-top: 48px; width: 100%; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; text-align: left\">\n<div style=\"padding: 6px; border-radius: 26px; background: rgba(0,0,0,.035); box-shadow: inset 0 0 0 1px rgba(0,0,0,.05)\"><div style=\"height: 100%; box-sizing: border-box; padding: 26px; border-radius: 20px; background: var(--surface); box-shadow: 0 1px 2px rgba(0,0,0,.06), inset 0 1px 0 #fff; display: flex; flex-direction: column; gap: 10px\"><strong style=\"font-size: 20px; font-weight: 600; letter-spacing: -0.02em\">Download the app</strong><span style=\"font-size: 16px; line-height: 1.5; font-weight: 500; color: var(--body)\">One file, about 56 MB, straight to your phone.</span></div></div>\n<div style=\"padding: 6px; border-radius: 26px; background: rgba(0,0,0,.035); box-shadow: inset 0 0 0 1px rgba(0,0,0,.05)\"><div style=\"height: 100%; box-sizing: border-box; padding: 26px; border-radius: 20px; background: var(--surface); box-shadow: 0 1px 2px rgba(0,0,0,.06), inset 0 1px 0 #fff; display: flex; flex-direction: column; gap: 10px\"><strong style=\"font-size: 20px; font-weight: 600; letter-spacing: -0.02em\">Allow the install</strong><span style=\"font-size: 16px; line-height: 1.5; font-weight: 500; color: var(--body)\">If Play Protect warns, tap More details, then Install anyway.</span></div></div>\n<div style=\"padding: 6px; border-radius: 26px; background: rgba(0,0,0,.035); box-shadow: inset 0 0 0 1px rgba(0,0,0,.05)\"><div style=\"height: 100%; box-sizing: border-box; padding: 26px; border-radius: 20px; background: var(--surface); box-shadow: 0 1px 2px rgba(0,0,0,.06), inset 0 1px 0 #fff; display: flex; flex-direction: column; gap: 10px\"><strong style=\"font-size: 20px; font-weight: 600; letter-spacing: -0.02em\">Turn on Screen access</strong><span style=\"font-size: 16px; line-height: 1.5; font-weight: 500; color: var(--body)\">Pick the free models and say hi. That is it.</span></div></div>\n</div>\n<div style=\"margin-top: 40px; display: flex; gap: 12px; flex-wrap: wrap; justify-content: center\">\n<a class=\"btn-dark press\" href=\"https://droid.withaster.dev/download\" style=\"height: 48px; padding: 0 32px; border-radius: 16px; display: inline-flex; align-items: center; gap: 10px; text-decoration: none; font-size: 16px; font-weight: 500\"><span class=\"and\" aria-hidden=\"true\"></span>Download for Android</a>\n<a class=\"btn-light press\" href=\"https://github.com/Zfinix/droid\" style=\"height: 48px; padding: 0 28px; border-radius: 16px; display: inline-flex; align-items: center; gap: 10px; text-decoration: none; font-size: 16px; font-weight: 500\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\" style=\"flex-shrink: 0\"><path d=\"M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12\"></path></svg>Star on GitHub</a>\n</div>\n<p style=\"margin: 16px 0 0; font-size: 14.5px; font-weight: 500; color: var(--muted)\">Android 8 and up, 64-bit phones. Not on iPhone.</p>\n</section>\n\n<footer style=\"background: var(--page); box-shadow: 0 -1px 0 rgba(0,0,0,.06)\">\n<div style=\"max-width: 1200px; margin: 0 auto; padding: 32px 40px 44px; display: flex; flex-wrap: wrap; gap: 16px 28px; align-items: center; justify-content: space-between; font-size: 15px; font-weight: 500; color: var(--body)\">\n<span style=\"display: inline-flex; align-items: center; gap: 8px\"><img src=\"a/76a053a3dff7d6a7cd35900afef7e348.svg\" alt=\"\" style=\"width: 22px; height: 22px; border-radius: 6px\">Droid by <a class=\"dim\" href=\"https://withaster.dev\" style=\"color: var(--ink); text-decoration: none\">Aster</a></span>\n<nav aria-label=\"Footer\" style=\"display: flex; flex-wrap: wrap; align-items: center; gap: 4px 24px\">\n<a class=\"dim\" href=\"https://droid.withaster.dev/privacy\" style=\"color: var(--body); text-decoration: none; display: inline-flex; align-items: center; gap: 7px; min-height: 32px\">Privacy</a>\n<a class=\"dim\" href=\"https://github.com/Zfinix/droid/issues\" style=\"color: var(--body); text-decoration: none; display: inline-flex; align-items: center; gap: 7px; min-height: 32px\">Report a bug</a>\n<a class=\"dim\" href=\"https://github.com/Zfinix/droid\" style=\"color: var(--body); text-decoration: none; display: inline-flex; align-items: center; gap: 7px; min-height: 32px\"><svg width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\" style=\"flex-shrink: 0\"><path d=\"M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12\"></path></svg>GitHub</a>\n</nav>\n</div>\n</footer>\n\n</div>", {"palette":"Ink","photo":"Clouds"}, (DCLogic) => {
class Component extends DCLogic {
  renderVals() {
    const PAL = {
      Ink: { page: '#f5f5f7', surface: '#ffffff', ink: '#111113', body: '#5f5f63', muted: '#838388', link: '#111113', d1: '#2c2c2f', d2: '#1f1f22', d3: '#111113', dring: '#000000', l1: '#ffffff', l2: '#f7f7f9', l3: '#efeff2', l4: '#e7e7eb', chip: '#ffffff' },
      Blue: { page: '#f5f5f7', surface: '#ffffff', ink: '#111113', body: '#5f5f63', muted: '#838388', link: '#0a6cf0', d1: '#2b8cff', d2: '#177cf7', d3: '#0a6cf0', dring: '#0a63dc', l1: '#ffffff', l2: '#f7f7f9', l3: '#efeff2', l4: '#e7e7eb', chip: '#ffffff' },
      Clay: { page: '#f3ece3', surface: '#fbf8f3', ink: '#231c17', body: 'rgba(35,28,23,.68)', muted: 'rgba(35,28,23,.48)', link: '#a9481f', d1: '#4b3a30', d2: '#392b23', d3: '#271c16', dring: '#56443a', l1: '#fdfaf5', l2: '#f1e9de', l3: '#e2d6c7', l4: '#d5c7b5', chip: '#fdfaf5' },
      Sage: { page: '#e9ede5', surface: '#f7f8f4', ink: '#15211b', body: 'rgba(21,33,27,.68)', muted: 'rgba(21,33,27,.48)', link: '#1f6e52', d1: '#2f4c3f', d2: '#223a30', d3: '#152820', dring: '#3a594b', l1: '#fbfcf9', l2: '#e8ece3', l3: '#d6ddd0', l4: '#c7cfbf', chip: '#fbfcf9' },
      Graphite: { page: '#eeebe6', surface: '#fffdfa', ink: '#1a1f2b', body: 'rgba(0,0,0,.62)', muted: 'rgba(0,0,0,.45)', link: '#4281af', d1: '#3a3a3a', d2: '#2c2c2c', d3: '#1f1f1f', dring: '#353535', l1: '#f4f3f1', l2: '#edecea', l3: '#dcdcdc', l4: '#cfcfcf', chip: '#fffdfa' }
    };
    const BACKDROP = {
      Pine: { tone: 'dark', bg: 'radial-gradient(38% 42% at 46% 46%, #263a33 0%, rgba(38,58,51,0) 100%), radial-gradient(34% 40% at 82% 88%, #273a33 0%, rgba(39,58,51,0) 100%), radial-gradient(46% 42% at 96% 8%, #7a998d 0%, rgba(122,153,141,0) 100%), radial-gradient(40% 38% at 6% 96%, #6a8a7e 0%, rgba(106,138,126,0) 100%), #52706a' },
      Indigo: { tone: 'dark', bg: 'radial-gradient(48% 62% at 96% 58%, #8d82bb 0%, rgba(141,130,187,0) 100%), radial-gradient(30% 34% at 0% 0%, #5c5290 0%, rgba(92,82,144,0) 100%), radial-gradient(28% 30% at 0% 100%, #6b609c 0%, rgba(107,96,156,0) 100%), radial-gradient(40% 40% at 40% 30%, #221d45 0%, rgba(34,29,69,0) 100%), #2c2654' },
      Plum: { tone: 'dark', bg: 'radial-gradient(44% 50% at 90% 20%, #b58aa8 0%, rgba(181,138,168,0) 100%), radial-gradient(40% 42% at 40% 60%, #3a2236 0%, rgba(58,34,54,0) 100%), radial-gradient(36% 40% at 8% 92%, #8c6383 0%, rgba(140,99,131,0) 100%), #5b3a54' },
      Dusk: { tone: 'light', bg: 'radial-gradient(50% 50% at 25% 20%, #f3dcc2 0%, rgba(243,220,194,0) 100%), radial-gradient(45% 50% at 85% 85%, #b9785a 0%, rgba(185,120,90,0) 100%), radial-gradient(40% 40% at 90% 15%, #e6b99a 0%, rgba(230,185,154,0) 100%), #d49e7e' },
      Dunes: { tone: 'light', photo: 'a/b2a552d706cad0243363b243de595f9a.jpg', hero: '50% 100%', bg: '#d8c3a8' },
      Clouds: { tone: 'light', photo: 'a/e934e057fd7435f3e546c489229cda98.jpg', hero: '50% 100%', bg: '#cfdbe8' },
      Ocean: { tone: 'light', photo: 'a/4d4aafad7e99102d167bd51473cbc117.jpg', hero: '50% 40%', bg: '#7fc4d8' },
      Hills: { tone: 'dark', photo: 'a/6da6d7fc5cc3058f782c5fd5b2fcc9b2.jpg', hero: '50% 55%', bg: '#3d5a2a' }
    };
    const pal = PAL[this.props.palette] || PAL.Ink;
    const bd = BACKDROP[this.props.photo] || BACKDROP.Clouds;
    const tokens = Object.keys(pal).map((k) => '--' + k + ': ' + pal[k]).join('; ');
    const galTheme = (this.state && this.state.galTheme) || 'Light';
    const galBy = (dir) => () => {
      const strip = document.getElementById('gal-strip');
      if (strip) strip.scrollBy({ left: dir * 340, behavior: 'smooth' });
    };
    return {
      galTheme,
      galThemes: ['Light', 'Dark'].map((m) => ({
        label: m,
        on: String(m === galTheme),
        pick: () => this.setState({ galTheme: m }),
        style: 'height: 36px; padding: 0 18px; border: 0; border-radius: 10px; font: inherit; font-size: 14.5px; font-weight: 500; cursor: pointer; ' + (m === galTheme ? 'background: var(--surface); color: var(--ink); box-shadow: 0 1px 2px rgba(0,0,0,.12)' : 'background: transparent; color: var(--muted)')
      })),
      galPrev: galBy(-1),
      galNext: galBy(1),
      galShots: [
        { id: 'welcome', name: 'Welcome', sub: 'What it does, and what it always asks first' },
        { id: 'model', name: 'Pick a model', sub: 'Free to start, or bring your own' },
        { id: 'access', name: 'Screen access', sub: 'One switch, and what it is for' },
        { id: 'where', name: 'Where to talk', sub: 'This app, Telegram or WhatsApp' },
        { id: 'home', name: 'Home', sub: 'What it is doing, and what needs you' },
        { id: 'chat', name: 'Chat', sub: 'It asks before it pays' },
        { id: 'settings', name: 'Settings', sub: 'Light, dark and everything else' }
      ],
      tokens,
      photo: bd.photo || '',
      heroPos: bd.hero || '50% 50%',
      bg: bd.bg,
      tone: bd.tone,
      grain: !bd.photo,
      card1: BACKDROP.Pine.bg,
      card2: BACKDROP.Indigo.bg,
      card3: BACKDROP.Dusk.bg,
      card4: BACKDROP.Plum.bg
    };
  }
}
return Component;
});

DC.mount("Paper", document.getElementById('root'), {});
