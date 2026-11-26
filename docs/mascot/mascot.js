/* Prompt, alive: one inline drawing whose face morphs between moods on springs, and that breathes, blinks, glances around and watches the pointer */
const droidMascot = (() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const BLUE = '#0A6CF0';
  const SVG = `<svg viewBox="20 40 160 142" aria-hidden="true"><g class="mm-all"><rect class="mm-fl" x="60" y="150" width="26" height="28" rx="11" fill="${BLUE}"/><rect class="mm-fr" x="114" y="150" width="26" height="28" rx="11" fill="${BLUE}"/><g class="mm-body"><rect x="24" y="44" width="152" height="118" rx="34" fill="${BLUE}"/><g class="mm-face" fill="#fff" stroke="#fff" stroke-width="9" stroke-linecap="round"><g class="mm-le"><line/><line/></g><g class="mm-re"><rect class="mm-block" x="-9" y="-16" width="18" height="32" rx="4" stroke="none"/><g class="mm-rs"><line/><line/></g><g class="mm-dots" stroke="none"><circle/><circle/><circle/></g></g></g></g></g></svg>`;

  const GT = [-8, -15, 8, 0, -8, 15, 8, 0];
  const HAT = [-13, 7, 0, -8, 13, 7, 0, -8];
  const CROSS = [-9, -9, 9, 9, -9, 9, 9, -9];
  const DASH = [-10, 4, 0, 4, 10, 4, 0, 4];
  const CHECK = [-13, 1, -4, 10, 13, -10, -4, 10];
  const NONE = [0, 0, 0, 0, 0, 0, 0, 0];
  /* left strokes, right strokes, left x, right x, right strokes shown, cursor block, dots, lean */
  const MOODS = {
    idle: [...GT, ...NONE, 80, 122, 0, 1, 0, 0],
    listen: [...GT, ...NONE, 80, 122, 0, 1, 0, -5],
    working: [...GT, ...NONE, 76, 120, 0, 0, 1, 0],
    done: [...GT, ...CHECK, 78, 122, 1, 0, 0, 0],
    happy: [...HAT, ...HAT, 80, 122, 1, 0, 0, 0],
    oops: [...CROSS, ...CROSS, 80, 122, 1, 0, 0, 0],
    sleep: [...DASH, ...DASH, 80, 122, 1, 0, 0, 3],
  };
  const BLINKS = { idle: 1, listen: 1, working: 1, done: 1 };
  const TAU = Math.PI * 2;
  const r = (n) => Math.round(n * 100) / 100;
  const rand = (a, b) => a + Math.random() * (b - a);

  return (host) => {
    host.innerHTML = SVG;
    const q = (s) => host.querySelector(s);
    const all = q('.mm-all'), body = q('.mm-body'), face = q('.mm-face'), le = q('.mm-le'), re = q('.mm-re');
    const fl = q('.mm-fl'), fr = q('.mm-fr'), block = q('.mm-block'), rs = q('.mm-rs');
    const lines = [...le.querySelectorAll('line'), ...rs.querySelectorAll('line')];
    const dots = [...host.querySelectorAll('.mm-dots circle')];

    let mood = 'idle';
    const x = MOODS.idle.slice(), v = x.map(() => 0);
    const look = [0, 0], lookV = [0, 0], aim = [0, 0];
    let burst = null, cursor = 1, blinkAt = rand(1.5, 4), glanceAt = rand(3, 6), glance = null, pointerAt = -9;
    let t = 0, last = 0, raf = 0, frame = 0, seen = true;

    const draw = () => {
      let y = 0, sx = 1, sy = 1, shake = 0, tapL = 0, tapR = 0, sway = 0, breath = 0.012, pace = 3.4;
      if (mood === 'sleep') { breath = 0.03; pace = 5.2; y = 2; }
      if (mood === 'happy') { sway = 2.4 * Math.sin(TAU * t / 1.5); y = -2.5 * Math.abs(Math.sin(TAU * t / 1.5)); }
      if (mood === 'working') { tapL = 3.5 * Math.max(0, Math.sin(TAU * t / 0.6)); tapR = 3.5 * Math.max(0, Math.sin(TAU * t / 0.6 + Math.PI)); }
      sy += breath * Math.sin(TAU * t / pace);
      if (burst) {
        const p = (t - burst.at) / burst.for;
        if (p >= 1) burst = null;
        else if (burst.kind === 'hop') {
          if (p < 0.15) sy -= 0.08 * Math.sin(Math.PI * p / 0.15);
          else if (p < 0.75) { const a = Math.sin(Math.PI * (p - 0.15) / 0.6); y -= 16 * a; sy += 0.05 * a; }
          else sy -= 0.07 * Math.sin(Math.PI * (p - 0.75) / 0.25);
        } else if (burst.kind === 'shake') shake = 7 * Math.sin(p * Math.PI * 7) * (1 - p);
        else { const a = Math.sin(Math.PI * p); y += 4 * a; sy -= 0.04 * a; }
      }
      sx += (1 - sy) * 0.6;
      let lid = 1;
      if (BLINKS[mood] && t > blinkAt) {
        const p = (t - blinkAt) / 0.17;
        if (p >= 1) blinkAt = t + rand(2.4, 6); else lid = 1 - 0.88 * Math.sin(Math.PI * p);
      }
      all.setAttribute('transform', `translate(${r(shake)} ${r(y)}) rotate(${r(x[21] + sway)} 100 172)`);
      body.setAttribute('transform', `translate(100 162) scale(${r(sx)} ${r(sy)}) translate(-100 -162)`);
      face.setAttribute('transform', `translate(${r(101 + look[0])} ${r(103 + look[1])}) scale(1.14 ${r(1.14 * lid)}) translate(-101 -102)`);
      le.setAttribute('transform', `translate(${r(x[16])} 102)`);
      re.setAttribute('transform', `translate(${r(x[17])} 102)`);
      lines.forEach((l, i) => {
        const o = i * 4;
        l.setAttribute('x1', r(x[o])); l.setAttribute('y1', r(x[o + 1])); l.setAttribute('x2', r(x[o + 2])); l.setAttribute('y2', r(x[o + 3]));
      });
      rs.setAttribute('opacity', r(Math.max(0, Math.min(1, x[18]))));
      block.setAttribute('transform', `scale(1 ${r(Math.max(0, x[19]))})`);
      block.setAttribute('opacity', r(Math.max(0, Math.min(1, x[19])) * cursor));
      dots.forEach((d, i) => {
        d.setAttribute('cx', (i - 1) * 14);
        d.setAttribute('cy', r(11 - 3.4 * Math.max(0, Math.sin(TAU * t / 1.1 - i * 0.9))));
        d.setAttribute('r', r(4.8 * Math.max(0, x[20])));
      });
      fl.setAttribute('transform', `translate(0 ${r(-tapL)})`);
      fr.setAttribute('transform', `translate(0 ${r(-tapR)})`);
    };

    const step = (now) => {
      raf = requestAnimationFrame(step);
      if (frame++ % 20 === 0) { const b = host.getBoundingClientRect(); seen = b.bottom > 0 && b.top < innerHeight; }
      if (!seen) { last = now; return; }
      const dt = Math.min(0.033, (now - last) / 1000 || 0.016);
      last = now; t += dt;
      const to = MOODS[mood];
      for (let i = 0; i < x.length; i++) { v[i] += ((to[i] - x[i]) * 210 - v[i] * 21) * dt; x[i] += v[i] * dt; }
      if (mood === 'listen') { aim[0] = -7; aim[1] = 3; }
      else if (mood === 'sleep') { aim[0] = 0; aim[1] = 3; }
      else if (t - pointerAt > 2.5) {
        if (glance && t > glance.until) glance = null;
        if (!glance && mood === 'idle' && t > glanceAt) { glance = { x: rand(-6, 6), y: rand(-2, 2), until: t + rand(0.8, 1.4) }; glanceAt = t + rand(4, 8); }
        aim[0] = glance ? glance.x : 0; aim[1] = glance ? glance.y : 0;
      }
      for (let i = 0; i < 2; i++) { lookV[i] += ((aim[i] - look[i]) * 120 - lookV[i] * 17) * dt; look[i] += lookV[i] * dt; }
      const lit = mood === 'idle' || mood === 'listen' ? (Math.sin(TAU * t / 1.3) > -0.2 ? 1 : 0.12) : 1;
      cursor += (lit - cursor) * Math.min(1, dt * 14);
      draw();
    };
    const play = () => { if (!raf && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(step); } };
    const pause = () => { cancelAnimationFrame(raf); raf = 0; };

    if (still) draw();
    else {
      addEventListener('pointermove', (e) => {
        const b = host.getBoundingClientRect();
        if (!b.width) return;
        aim[0] = Math.max(-6, Math.min(6, (e.clientX - b.left - b.width / 2) / 45));
        aim[1] = Math.max(-4, Math.min(4, (e.clientY - b.top - b.height / 2) / 60));
        pointerAt = t;
      }, { passive: true });
      document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));
      play();
    }

    const kick = (kind, ms) => { burst = { kind, at: t, for: ms / 1000 }; };
    return {
      set(next) {
        if (!MOODS[next] || next === mood) return;
        mood = next;
        if (still) { MOODS[mood].forEach((n, i) => { x[i] = n; }); draw(); return; }
        if (mood === 'happy') kick('hop', 620);
        if (mood === 'oops') kick('shake', 600);
        if (mood === 'done') kick('nod', 420);
      },
      hop() { if (!still) kick('hop', 620); },
    };
  };
})();
