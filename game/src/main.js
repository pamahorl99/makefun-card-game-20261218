// Emberfall controller: screens (title, duel, victory, defeat), mouse and
// keyboard input, targeting, and turning engine events into sound and motion.
import { instantiate, SUITS } from './cards.js';
import {
  attack, canAttack, createGame, endTurn, legalAttackTargets,
  playBlocker, playCard, useHeroPower, DIFFICULTIES,
} from './engine.js';
import { takeWardenTurn } from './ai.js';
import { cardHtml, logHtml, tableHtml } from './render.js';
import { burst, floater, isMuted, setMuted, shakeTable, showBanner, sfx, startMotes } from './effects.js';
import { stageShot } from './shots.js';

const tableEl = document.getElementById('table');
const logEl = document.getElementById('log-panel');
const overlayEl = document.getElementById('overlay');
const statusEl = document.getElementById('status');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const DEFAULT_MESSAGE = 'Play a glowing card, attack with a green-ringed creature, or end your turn.';

let game = createGame('warden', 7);
let screen = 'title';
let difficulty = 'warden';
const ui = {
  selectedUid: null,        // hand card being targeted, or creature about to attack
  targetingSpellUid: null,  // set while a targeted spell waits for its target
  busy: false,
  message: DEFAULT_MESSAGE,
  muted: false,
  shotHighlights: null,     // screenshot staging only
  shotHeroes: null,
};

/* ---------------- rendering + event playback ---------------- */

function legalSpellTargets(card) {
  const creatures = [];
  const heroes = new Set();
  const add = (hero) => hero.board.forEach((c) => creatures.push(c.uid));
  if (card.needsTarget === 'any') { add(game.player); add(game.enemy); heroes.add('player'); heroes.add('enemy'); }
  if (card.needsTarget === 'creature') { add(game.player); add(game.enemy); }
  if (card.needsTarget === 'enemyCreature') add(game.enemy);
  if (card.needsTarget === 'friendlyCreature') add(game.player);
  return { creatures: new Set(creatures), heroes };
}

function currentHighlights() {
  if (ui.shotHighlights) return { uids: ui.shotHighlights, heroes: ui.shotHeroes ?? new Set() };
  if (ui.targetingSpellUid) {
    const card = game.player.hand.find((c) => c.uid === ui.targetingSpellUid);
    if (card) { const t = legalSpellTargets(card); return { uids: t.creatures, heroes: t.heroes }; }
  }
  const attacker = game.player.board.find((c) => c.uid === ui.selectedUid);
  if (attacker && canAttack(attacker)) {
    const legal = legalAttackTargets(game, game.player);
    return {
      uids: new Set(legal.creatures.map((c) => c.uid)),
      heroes: legal.hero ? new Set(['enemy']) : new Set(),
    };
  }
  return { uids: new Set(), heroes: new Set() };
}

function spellHasTarget(card) {
  if (!card.needsTarget) return true;
  const t = legalSpellTargets(card);
  return t.creatures.size > 0 || t.heroes.size > 0;
}

function render() {
  const highlights = currentHighlights();
  const playableUids = new Set(game.player.hand
    .filter((c) => !playBlocker(game, game.player, c) && spellHasTarget(c))
    .map((c) => c.uid));
  tableEl.innerHTML = tableHtml(game, {
    selectedUid: ui.selectedUid,
    highlightUids: highlights.uids,
    highlightHeroes: highlights.heroes,
    playableUids,
    busy: ui.busy,
    message: ui.message,
    muted: ui.muted,
  });
  logEl.innerHTML = logHtml(game);
  statusEl.textContent = `${ui.message} You ${Math.max(0, game.player.hp)} life, Warden ${Math.max(0, game.enemy.hp)} life.`;
  // Landing animation plays once; clear the flag so re-renders stay still.
  setTimeout(() => {
    for (const hero of [game.player, game.enemy]) hero.board.forEach((c) => { c.justPlayed = false; });
  }, 480);
}

const elForUid = (uid) => tableEl.querySelector(`[data-uid="${uid}"]`);
const elForHero = (side) => tableEl.querySelector(`[data-hero="${side}"]`);

/** Play back queued engine events as floaters, sounds, banners and shake. */
function drainEvents() {
  const events = game.events.splice(0);
  for (const ev of events) {
    if (ev.type === 'banner') { showBanner(ev.text); if (ev.text.includes('KINDRED')) sfx.kindred(); }
    else if (ev.type === 'play') sfx.play();
    else if (ev.type === 'cast') sfx.cast();
    else if (ev.type === 'attack') sfx.attack();
    else if (ev.type === 'heroDamage') {
      floater(`−${ev.amount}`, elForHero(ev.side), 'damage');
      sfx.hit();
      if (ev.amount >= 4) shakeTable(true);
    } else if (ev.type === 'heroHeal') { floater(`+${ev.amount}`, elForHero(ev.side), 'heal'); sfx.heal(); }
    else if (ev.type === 'creatureDamage') { floater(`−${ev.amount}`, elForUid(ev.uid), 'damage'); sfx.hit(); }
    else if (ev.type === 'buff') floater(`+${ev.amount}/+${ev.amount}`, elForUid(ev.uid), 'heal');
    else if (ev.type === 'ward') { floater('WARD!', elForUid(ev.uid), 'info'); sfx.ward(); }
    else if (ev.type === 'freeze') { floater('❄', elForUid(ev.uid), 'info'); sfx.freeze(); }
    else if (ev.type === 'death') { sfx.death(); shakeTable(false); }
  }
}

function refresh() { render(); drainEvents(); }

/* ---------------- screens ---------------- */

function titleHtml() {
  const fanIds = ['phoenix-moth', 'pearl-warden', 'briar-stag', 'cloud-wolf', 'moon-reaper'];
  const fan = fanIds.map((id, i) => {
    const card = instantiate(id);
    const tilt = (i - 2) * 6;
    return `<div class="hand-slot" style="--tilt:${tilt}deg;--lift:${Math.abs(i - 2) * 7}px">
      ${cardHtml(card, { mode: 'hand', classes: 'is-playable' })}</div>`;
  }).join('');
  const suits = Object.values(SUITS)
    .map((s) => `<span style="color:${s.colour}">${s.shape}</span>`).join(' ');
  const buttons = Object.entries(DIFFICULTIES).map(([key, d]) => `
    <button class="difficulty-btn" data-difficulty="${key}">
      <b>${key === 'apprentice' ? '🌱' : key === 'warden' ? '⚔' : '☾'} ${d.label}</b><span>${d.blurb}</span>
    </button>`).join('');
  return `<div class="panel">
    <h1 class="game-title">EMBERFALL</h1>
    <p class="game-subtitle">DUEL OF THE FIVE SUITS</p>
    <div class="title-suits">${suits}</div>
    <div class="title-fan">${fan}</div>
    <div class="how-row">
      <div class="how-card"><h3>⚔ The duel</h3>Outlast the Warden: bring its life to <b>0</b> before yours.
        Spend mana on creatures and spells, then attack — <b>Guard</b> creatures must be answered first.</div>
      <div class="how-card"><h3>★ Kindred combos</h3>A creature landing beside a <b>suit-mate</b> grows
        <b>+1/+1</b>. Chain spells in one turn and <b>Resonance</b> makes each next spell cost 1 less.</div>
      <div class="how-card"><h3>☾ Read the Warden</h3>It saves removal for your biggest threat, takes
        favourable trades and races when you are low. Bait its spells, then land your titan.</div>
    </div>
    <div class="difficulty-row">${buttons}</div>
  </div>`;
}

function endHtml() {
  const won = game.winner === 'player';
  const drew = game.winner === 'draw';
  const s = game.stats;
  const stats = [
    [game.turnNo, 'TURNS'], [s.damageDealt, 'DAMAGE DEALT'], [s.cardsPlayed, 'CARDS PLAYED'],
    [s.kindred, 'KINDRED ★'], [s.spellsChained, 'SPELLS CHAINED'], [s.creaturesSlain, 'WARDEN CREATURES SLAIN'],
  ].map(([v, label]) => `<div class="stat-box"><b>${v}</b><span>${label}</span></div>`).join('');
  return `<div class="panel">
    <h1 class="end-title ${won ? 'win' : 'lose'}">${drew ? '⚖ DRAW' : won ? '🏆 VICTORY!' : '☾ DEFEAT'}</h1>
    <p class="end-line">${drew
      ? 'Both heroes fall together. The gate stands open — and unclaimed.'
      : won
        ? `The Warden shatters on turn ${game.turnNo}. The Five Suits sing your name, Kindler!`
        : `Your light gutters out on turn ${game.turnNo}. The Warden keeps the gate… this time.`}</p>
    <p class="end-line">Final life — You ♥ ${Math.max(0, game.player.hp)} · The Warden ♥ ${Math.max(0, game.enemy.hp)}</p>
    <div class="stat-row">${stats}</div>
    <button class="big-btn" data-action="again">↻ Duel again (${DIFFICULTIES[difficulty].label})</button>
    <button class="big-btn ghost" data-action="title">Change difficulty</button>
  </div>`;
}

function showOverlay(html) { overlayEl.innerHTML = html; }
function hideOverlay() { overlayEl.innerHTML = ''; }

async function finishDuel() {
  ui.busy = true;
  render();
  await wait(950);
  screen = 'end';
  showOverlay(endHtml());
  if (game.winner === 'player') {
    sfx.win();
    burst(window.innerWidth / 2, window.innerHeight * 0.32,
      ['#ffd97a', '#ff7a2f', '#2fa8ff', '#43d17c', '#a678ff', '#ff4fa3'], 140);
  } else if (game.winner === 'enemy') sfx.lose();
  ui.busy = false;
}

function startDuel(nextDifficulty) {
  difficulty = nextDifficulty;
  game = createGame(difficulty);
  screen = 'table';
  ui.selectedUid = null;
  ui.targetingSpellUid = null;
  ui.busy = false;
  ui.shotHighlights = null;
  ui.message = `Your move, Kindler. You have ${game.player.mana} mana — play a glowing card, or end the turn to grow.`;
  hideOverlay();
  refresh();
  showBanner('YOUR TURN');
  sfx.turn();
}

/* ---------------- player actions ---------------- */

function clearSelection(message = DEFAULT_MESSAGE) {
  ui.selectedUid = null;
  ui.targetingSpellUid = null;
  ui.message = message;
}

async function afterPlayerAction() {
  refresh();
  if (game.over) await finishDuel();
}

async function playHandCard(card) {
  const blocker = playBlocker(game, game.player, card);
  if (blocker) { ui.message = blocker; sfx.error(); render(); return; }
  if (!spellHasTarget(card)) {
    ui.message = `${card.name} has no legal target right now.`;
    sfx.error(); render(); return;
  }
  if (card.type === 'spell' && card.needsTarget) {
    ui.targetingSpellUid = card.uid;
    ui.selectedUid = card.uid;
    ui.message = `${card.name}: choose a target (red rings), or click the card again to cancel.`;
    sfx.draw();
    render();
    return;
  }
  clearSelection(card.type === 'creature'
    ? `${card.name} lands${card.keywords.includes('rush') ? ' — Rush! It can attack now.' : '. It attacks from next turn.'}`
    : `${card.name} resolves. ${game.player.spellsCast >= 0 ? 'Chain another spell for Resonance!' : ''}`);
  playCard(game, game.player, card);
  await afterPlayerAction();
}

async function castTargetedSpell(card, target) {
  clearSelection(`${card.name} strikes true.`);
  const result = playCard(game, game.player, card, target);
  if (!result.ok) { ui.message = result.why; sfx.error(); render(); return; }
  await afterPlayerAction();
}

async function attackWith(attacker, target) {
  ui.busy = true;
  clearSelection(`${attacker.name} lunges!`);
  render();
  // Lunge: slide the attacker most of the way to its target, then resolve.
  const fromEl = elForUid(attacker.uid);
  const toEl = target.kind === 'hero' ? elForHero('enemy') : elForUid(target.uid);
  if (fromEl && toEl) {
    const a = fromEl.getBoundingClientRect();
    const b = toEl.getBoundingClientRect();
    fromEl.style.transition = 'transform .24s cubic-bezier(.3,1.4,.5,1)';
    fromEl.style.zIndex = '7';
    fromEl.style.transform = `translate(${(b.left - a.left) * 0.62}px, ${(b.top - a.top) * 0.62}px) scale(1.08)`;
    sfx.attack();
    await wait(270);
  }
  const result = attack(game, game.player, attacker, target);
  ui.busy = false;
  if (!result.ok) { ui.message = result.why; sfx.error(); render(); return; }
  ui.message = game.over ? '' : 'Strike landed. Anything else, Kindler?';
  await afterPlayerAction();
}

async function endPlayerTurn() {
  if (ui.busy || game.over || game.turn !== 'player') return;
  clearSelection('The Warden broods over its hand…');
  ui.busy = true;
  endTurn(game);
  refresh();
  sfx.turn();
  await takeWardenTurn(game, refresh);
  if (game.over) { await finishDuel(); return; }
  endTurn(game);
  ui.busy = false;
  ui.message = `Turn ${game.turnNo}: ${game.player.mana} mana. The Warden has ${Math.max(0, game.enemy.hp)} life — press the attack!`;
  refresh();
  sfx.turn();
}

/* ---------------- input ---------------- */

function onTableClick(event) {
  const button = event.target.closest('[data-action]');
  if (button) {
    const action = button.dataset.action;
    if (action === 'end-turn') endPlayerTurn();
    else if (action === 'power' && !ui.busy) {
      const result = useHeroPower(game, game.player);
      ui.message = result.ok ? 'Ember Bolt singes the Warden for 1.' : result.why;
      if (!result.ok) sfx.error();
      afterPlayerAction();
    } else if (action === 'mute') {
      ui.muted = !ui.muted;
      setMuted(ui.muted);
      render();
    } else if (action === 'restart') startDuel(difficulty);
    return;
  }
  if (screen !== 'table' || ui.busy || game.over || game.turn !== 'player') return;

  const heroEl = event.target.closest('[data-hero]');
  const cardEl = event.target.closest('[data-uid]');
  const uid = cardEl ? Number(cardEl.dataset.uid) : null;
  const handCard = uid ? game.player.hand.find((c) => c.uid === uid) : null;
  const ownCreature = uid ? game.player.board.find((c) => c.uid === uid) : null;
  const foeCreature = uid ? game.enemy.board.find((c) => c.uid === uid) : null;

  // A targeted spell is waiting: this click is its target (or a cancel).
  if (ui.targetingSpellUid) {
    const spell = game.player.hand.find((c) => c.uid === ui.targetingSpellUid);
    if (handCard?.uid === spell?.uid) { clearSelection(); render(); return; }
    if (spell && heroEl && legalSpellTargets(spell).heroes.has(heroEl.dataset.hero)) {
      castTargetedSpell(spell, { kind: 'hero', side: heroEl.dataset.hero });
      return;
    }
    if (spell && uid && legalSpellTargets(spell).creatures.has(uid)) {
      castTargetedSpell(spell, { kind: 'creature', side: ownCreature ? 'player' : 'enemy', uid });
      return;
    }
    ui.message = 'That is not a legal target — pick a red-ringed card or hero, or Esc to cancel.';
    sfx.error(); render(); return;
  }

  // A creature is picked to attack: this click is its victim (or a re-pick).
  const attacker = game.player.board.find((c) => c.uid === ui.selectedUid);
  if (attacker && canAttack(attacker)) {
    const legal = legalAttackTargets(game, game.player);
    if (foeCreature && legal.creatures.some((c) => c.uid === foeCreature.uid)) {
      attackWith(attacker, { kind: 'creature', side: 'enemy', uid: foeCreature.uid });
      return;
    }
    if (heroEl?.dataset.hero === 'enemy' && legal.hero) {
      attackWith(attacker, { kind: 'hero', side: 'enemy' });
      return;
    }
    if (foeCreature || heroEl?.dataset.hero === 'enemy') {
      ui.message = 'A GUARD creature must be attacked first — it is ringed in red.';
      sfx.error(); render(); return;
    }
  }

  if (handCard) { playHandCard(handCard); return; }
  if (ownCreature) {
    if (canAttack(ownCreature)) {
      ui.selectedUid = ownCreature.uid;
      const legal = legalAttackTargets(game, game.player);
      ui.message = legal.guarded
        ? `${ownCreature.name} is ready — but GUARD must be attacked first.`
        : `${ownCreature.name} is ready. Click an enemy creature, or the Warden itself!`;
      sfx.draw();
    } else {
      ui.message = ownCreature.frozen
        ? `${ownCreature.name} is frozen and cannot attack.`
        : `${ownCreature.name} just landed — it attacks from next turn (Rush creatures strike at once).`;
      sfx.error();
    }
    render();
    return;
  }
  if (foeCreature || heroEl) {
    ui.message = 'Pick one of your green-ringed creatures first, then choose its target.';
    render();
  }
}

function onOverlayClick(event) {
  const difficultyBtn = event.target.closest('[data-difficulty]');
  if (difficultyBtn) { startDuel(difficultyBtn.dataset.difficulty); return; }
  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (button.dataset.action === 'again') startDuel(difficulty);
  if (button.dataset.action === 'title') {
    screen = 'title';
    game = createGame(difficulty, 7);
    ui.shotHighlights = null;
    clearSelection();
    render();
    showOverlay(titleHtml());
  }
}

function onKey(event) {
  if (screen === 'title' && ['1', '2', '3'].includes(event.key)) {
    startDuel(['apprentice', 'warden', 'archon'][Number(event.key) - 1]);
    return;
  }
  if (screen === 'end' && (event.key === 'r' || event.key === 'R' || event.key === 'Enter')) {
    startDuel(difficulty);
    return;
  }
  if (screen !== 'table' || ui.busy) return;
  if (event.key === 'Escape') { clearSelection(); render(); }
  else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); endPlayerTurn(); }
  else if (event.key === 'h' || event.key === 'H') {
    const result = useHeroPower(game, game.player);
    ui.message = result.ok ? 'Ember Bolt singes the Warden for 1.' : result.why;
    if (!result.ok) sfx.error();
    afterPlayerAction();
  } else if (event.key === 'm' || event.key === 'M') {
    ui.muted = !ui.muted;
    setMuted(ui.muted);
    render();
  } else if (/^[1-9]$/.test(event.key)) {
    const card = game.player.hand[Number(event.key) - 1];
    if (card) playHandCard(card);
  }
}

/* ---------------- boot ---------------- */

function boot() {
  startMotes();
  tableEl.addEventListener('click', onTableClick);
  overlayEl.addEventListener('click', onOverlayClick);
  window.addEventListener('keydown', onKey);
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  if (shot) {
    const staged = stageShot(shot);
    game = staged.game;
    screen = staged.screen;
    ui.selectedUid = staged.selectedUid;
    ui.shotHighlights = staged.highlightUids;
    ui.shotHeroes = staged.highlightHeroes;
    ui.message = staged.message || DEFAULT_MESSAGE;
    render();
    if (screen === 'title') showOverlay(titleHtml());
    if (screen === 'end') showOverlay(endHtml());
    return;
  }
  render();
  showOverlay(titleHtml());
}

boot();
