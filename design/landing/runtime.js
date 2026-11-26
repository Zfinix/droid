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
