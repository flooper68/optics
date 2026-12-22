// Short looping videos: they play only while on screen, and one button per page stops them all.
const clips = [...document.querySelectorAll<HTMLVideoElement>('video[data-clip]')], buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-clips]')];
const seen = new Set<HTMLVideoElement>();
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const apply = () => {
  for (const v of clips) if (playing && seen.has(v)) v.play().catch(() => undefined); else v.pause();
  for (const b of buttons) { b.textContent = playing ? 'Pause the videos' : 'Play the videos'; b.hidden = false; }
};
const watch = new IntersectionObserver(entries => {
  for (const e of entries) if (e.isIntersecting) seen.add(e.target as HTMLVideoElement); else seen.delete(e.target as HTMLVideoElement);
  apply();
}, { threshold: 0.25 });
clips.forEach(v => watch.observe(v));
buttons.forEach(b => b.addEventListener('click', () => { playing = !playing; apply(); }));
apply();
