// Feel: synthesised card sounds (no audio files), drifting ember motes,
// floating damage numbers, bursts and screen shake. Everything is generated
// in code, so the game loads nothing from the network.

let audioCtx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ctx() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx?.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

/** One soft synth note with a quick decay envelope. */
function tone(freq, { type = 'sine', dur = 0.16, gain = 0.12, slide = 0, delay = 0 } = {}) {
  if (muted) return;
  const ac = ctx();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

/** A short noise swish, for cards sliding across the felt. */
function swish(dur = 0.14, gain = 0.05) {
  if (muted) return;
  const ac = ctx();
  if (!ac) return;
  const buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1400;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start();
}

/** Named sound cues the controller fires for each engine event. */
export const sfx = {
  draw: () => swish(0.1, 0.035),
  play: () => { swish(0.16, 0.06); tone(196, { type: 'triangle', dur: 0.14, gain: 0.1 }); },
  cast: () => { tone(660, { type: 'sine', dur: 0.22, slide: 440, gain: 0.09 }); tone(990, { dur: 0.18, delay: 0.06, gain: 0.06 }); },
  attack: () => { swish(0.12, 0.07); tone(140, { type: 'sawtooth', dur: 0.12, slide: -70, gain: 0.07 }); },
  hit: () => tone(90, { type: 'square', dur: 0.14, slide: -40, gain: 0.09 }),
  heal: () => { tone(523, { dur: 0.2, gain: 0.07 }); tone(784, { dur: 0.26, delay: 0.09, gain: 0.07 }); },
  death: () => tone(320, { type: 'triangle', dur: 0.32, slide: -240, gain: 0.09 }),
  kindred: () => { tone(587, { dur: 0.16, gain: 0.08 }); tone(880, { dur: 0.24, delay: 0.08, gain: 0.08 }); },
  ward: () => tone(1244, { type: 'sine', dur: 0.3, gain: 0.07 }),
  freeze: () => tone(1568, { type: 'sine', dur: 0.34, slide: -700, gain: 0.06 }),
  error: () => tone(160, { type: 'square', dur: 0.12, gain: 0.05 }),
  turn: () => tone(440, { type: 'triangle', dur: 0.14, gain: 0.06 }),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.4, delay: i * 0.13, gain: 0.1 })),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.42, delay: i * 0.15, gain: 0.09 })),
};

/** A rising damage/heal number pinned to a board element. */
export function floater(text, element, kind = 'damage') {
  if (!element) return;
  const layer = document.getElementById('floaters');
  const rect = element.getBoundingClientRect();
  const stage = document.getElementById('stage').getBoundingClientRect();
  const el = document.createElement('div');
  el.className = `floater floater-${kind}`;
  el.textContent = text;
  el.style.left = `${rect.left - stage.left + rect.width / 2}px`;
  el.style.top = `${rect.top - stage.top + 6}px`;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 1150);
}

/** Centre-screen announcement ("YOUR TURN", "KINDRED! …") that fades itself out. */
let bannerTimer = null;
export function showBanner(text) {
  const banner = document.getElementById('banner');
  banner.textContent = text;
  banner.classList.remove('banner-show');
  void banner.offsetWidth; // restart the animation
  banner.classList.add('banner-show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => banner.classList.remove('banner-show'), 1500);
}

export function shakeTable(big = false) {
  const stage = document.getElementById('stage');
  stage.classList.remove('shake', 'shake-big');
  void stage.offsetWidth;
  stage.classList.add(big ? 'shake-big' : 'shake');
  setTimeout(() => stage.classList.remove('shake', 'shake-big'), 460);
}

/** Confetti burst for the victory screen, drawn on the mote canvas. */
const bursts = [];
export function burst(x, y, colours, count = 90) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.5 + Math.random() * 5;
    bursts.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 2.4,
      life: 1, size: 2 + Math.random() * 3.4,
      colour: colours[Math.floor(Math.random() * colours.length)],
    });
  }
}

/** The ambient ember-mote canvas behind the table, plus any live bursts. */
export function startMotes() {
  const canvas = document.getElementById('motes');
  const g = canvas.getContext('2d');
  let motes = [];
  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    motes = Array.from({ length: 70 }, () => ({
      x: Math.random() * canvas.width, y: Math.random() * canvas.height,
      r: 0.8 + Math.random() * 2.2, vy: -(0.12 + Math.random() * 0.4),
      sway: Math.random() * Math.PI * 2, hue: 18 + Math.random() * 36,
    }));
  };
  resize();
  window.addEventListener('resize', resize);
  const frame = () => {
    g.clearRect(0, 0, canvas.width, canvas.height);
    for (const m of motes) {
      m.y += m.vy;
      m.sway += 0.008;
      m.x += Math.sin(m.sway) * 0.24;
      if (m.y < -6) { m.y = canvas.height + 6; m.x = Math.random() * canvas.width; }
      g.beginPath();
      g.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      g.fillStyle = `hsla(${m.hue}, 95%, 64%, 0.5)`;
      g.fill();
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const p = bursts[i];
      p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.life -= 0.012;
      if (p.life <= 0) { bursts.splice(i, 1); continue; }
      g.globalAlpha = Math.max(0, p.life);
      g.fillStyle = p.colour;
      g.fillRect(p.x, p.y, p.size, p.size * 0.62);
      g.globalAlpha = 1;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
