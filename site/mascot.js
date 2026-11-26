/* Prompt, alive: the Rive file plays the moods. The still image stays until the runtime has loaded, and for anyone who asks for reduced motion */
const droidMascot = (() => {
  const base = document.currentScript.src.replace(/[^/]*$/, '');
  const MOODS = { idle: 0, listen: 1, working: 2, done: 3, happy: 4, oops: 5, sleep: 6 };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let runtime;
  const load = () => runtime || (runtime = new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = `${base}vendor/rive.js`;
    s.onload = () => {
      rive.RuntimeLoader.setWasmUrl(`${base}vendor/rive.wasm`);
      rive.RuntimeLoader.setWasmFallbackUrl(`${base}vendor/rive_fallback.wasm`);
      ok(rive);
    };
    s.onerror = fail;
    document.head.append(s);
  }));

  return (host) => {
    let mood = 'idle', input;
    if (!still) load().then((rive) => {
      const canvas = document.createElement('canvas');
      let player;
      const fit = () => {
        const px = Math.round(canvas.offsetWidth * Math.min(3, devicePixelRatio || 1));
        if (!px || canvas.width === px) return;
        canvas.width = canvas.height = px;
        if (player) player.resizeToCanvas();
      };
      host.append(canvas);
      fit();
      player = new rive.Rive({
        src: `${base}mascot/prompt.riv`, canvas, stateMachines: 'Mood', autoplay: true,
        onLoad: () => {
          host.classList.add('live');
          addEventListener('resize', fit);
          input = player.stateMachineInputs('Mood').find((i) => i.name === 'mood');
          input.value = MOODS[mood];
          new IntersectionObserver(([e]) => (e.isIntersecting ? player.play('Mood') : player.pause('Mood'))).observe(host);
        },
      });
    }).catch(() => {});
    return {
      set(next) {
        if (!(next in MOODS)) return;
        mood = next;
        if (input) input.value = MOODS[next];
      },
    };
  };
})();
