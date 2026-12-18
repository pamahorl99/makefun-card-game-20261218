// Rendering the table: hero bars, both boards, the player's fanned hand,
// the Warden's card backs, mana crystals and the battle log.
// Pure string building from state — main.js owns clicks and animation timing.
import { SUITS } from './cards.js';
import { BOARD_MAX, HERO_POWER_COST, canAttack, effectiveCost } from './engine.js';

const KEYWORD_LABEL = {
  rush: 'RUSH', guard: 'GUARD', drain: 'DRAIN', ward: 'WARD', thorns: 'THORNS',
  spark1: 'SPARK 1', bloom2: 'BLOOM 2', insight: 'INSIGHT',
};

/** One card face. `mode` is 'hand' (full text) or 'board' (compact, live stats). */
export function cardHtml(card, { mode = 'hand', hero = null, classes = '' } = {}) {
  const suit = SUITS[card.suit];
  const cost = hero ? effectiveCost(hero, card) : card.cost;
  const discounted = cost < card.cost;
  const chips = card.keywords.map((k) => `<span class="chip">${KEYWORD_LABEL[k] ?? k}</span>`).join('');
  const stats = card.type === 'creature'
    ? `<span class="badge badge-atk" title="Attack">⚔ ${card.atk}</span>
       <span class="badge badge-hp ${card.hp < card.maxHp ? 'badge-hurt' : ''}" title="Health">♥ ${card.hp}</span>`
    : `<span class="badge badge-spell">✦ SPELL</span>`;
  const overlays = [
    card.frozen ? '<span class="card-veil veil-frozen">❄ FROZEN</span>' : '',
    card.wardUp ? '<span class="ward-bubble" title="Ward: ignores the first hit">◯</span>' : '',
    mode === 'board' && card.sick && !card.frozen ? '<span class="sick-mark" title="Just played — attacks next turn">💤</span>' : '',
    card.kindred ? '<span class="kindred-mark" title="Kindred: grew +1/+1">★</span>' : '',
  ].join('');
  return `
  <article class="card card-${mode} suit-${card.suit} ${classes}"
      data-uid="${card.uid}" style="--suit:${suit.colour};--deep:${suit.deep};--glow:${suit.glow}"
      aria-label="${card.name}, ${suit.name} ${card.type}, cost ${cost}${card.type === 'creature' ? `, ${card.atk} attack, ${card.hp} health` : ''}. ${card.text}">
    <header class="card-top">
      <span class="cost-gem ${discounted ? 'cost-cut' : ''}" title="Mana cost">${cost}</span>
      <span class="card-name">${card.name}</span>
      <span class="suit-mark" title="${suit.name}">${suit.shape}</span>
    </header>
    <div class="card-art"><span class="card-art-glyph">${card.art}</span>
      <span class="card-art-shape">${suit.shape}</span></div>
    ${mode === 'hand' ? `<p class="card-text">${card.text}</p>` : `<div class="card-chips">${chips || '<span class="chip chip-plain">' + suit.name.toUpperCase() + '</span>'}</div>`}
    <footer class="card-foot">${stats}</footer>
    ${overlays}
  </article>`;
}

/** A face-down Warden card: crescent back, count readable at a glance. */
function cardBackHtml(index) {
  return `<div class="card-back" style="--tilt:${(index - 2) * 3}deg" aria-hidden="true"><span>☾</span></div>`;
}

/** Hero portrait chip with life total, mana and deck count. */
function heroHtml(game, hero, ui) {
  const isEnemy = hero.side === 'enemy';
  const hpPct = Math.max(0, Math.min(100, (hero.hp / hero.maxHp) * 100));
  const targetable = ui.highlightHeroes.has(hero.side);
  const crystals = Array.from({ length: hero.maxMana }, (_, i) =>
    `<span class="crystal ${i < hero.mana ? 'crystal-full' : ''}">◆</span>`).join('');
  return `
  <div class="hero ${isEnemy ? 'hero-enemy' : 'hero-player'} ${targetable ? 'is-target' : ''} ${game.turn === hero.side && !game.over ? 'hero-active' : ''}"
       data-hero="${hero.side}" role="button" aria-label="${hero.name}, ${Math.max(0, hero.hp)} life, ${hero.mana} of ${hero.maxMana} mana">
    <span class="hero-portrait">${hero.portrait}</span>
    <span class="hero-meta">
      <span class="hero-name">${hero.name}</span>
      <span class="hp-bar"><span class="hp-fill ${hpPct <= 30 ? 'hp-low' : ''}" style="width:${hpPct}%"></span></span>
      <span class="hero-sub">🂠 ${hero.deck.length} in deck · ✋ ${hero.hand.length}</span>
    </span>
    <span class="hero-life" title="Life total">♥ ${Math.max(0, hero.hp)}</span>
    <span class="hero-mana" title="Mana">${crystals}<b>${hero.mana}/${hero.maxMana}</b></span>
  </div>`;
}

function boardRowHtml(game, hero, ui) {
  const cells = [];
  for (let i = 0; i < BOARD_MAX; i++) {
    const card = hero.board[i];
    if (!card) { cells.push('<div class="slot" aria-hidden="true"></div>'); continue; }
    const classes = [
      ui.selectedUid === card.uid ? 'is-selected' : '',
      ui.highlightUids.has(card.uid) ? 'is-target' : '',
      hero.side === 'player' && canAttack(card) && game.turn === 'player' && !ui.busy ? 'can-attack' : '',
      card.justPlayed ? 'just-played' : '',
    ].join(' ');
    cells.push(cardHtml(card, { mode: 'board', classes }));
  }
  return `<div class="board-row board-${hero.side}">${cells.join('')}</div>`;
}

function handHtml(game, ui) {
  const hero = game.player;
  const n = hero.hand.length;
  const cards = hero.hand.map((card, i) => {
    const playable = ui.playableUids.has(card.uid);
    const tilt = n > 1 ? (i - (n - 1) / 2) * 2.4 : 0;
    const lift = n > 1 ? Math.abs(i - (n - 1) / 2) * 3 : 0;
    const classes = [
      playable && !ui.busy ? 'is-playable' : 'is-dim',
      ui.selectedUid === card.uid ? 'is-selected' : '',
    ].join(' ');
    return `<div class="hand-slot" style="--tilt:${tilt}deg;--lift:${lift}px" data-hand-index="${i}">
      ${cardHtml(card, { mode: 'hand', hero, classes })}</div>`;
  }).join('');
  return `<div class="hand-row" aria-label="Your hand">${cards || '<p class="hand-empty">Your hand is empty — end the turn to draw.</p>'}</div>`;
}

/** The whole table. `ui` carries selection, highlights and button states. */
export function tableHtml(game, ui) {
  const resonance = game.player.spellsCast > 0
    ? `<span class="resonance" title="Each further spell this turn costs 1 less">✦ Resonance ×${game.player.spellsCast} · next spell −${game.player.spellsCast}</span>` : '';
  const powerReady = game.turn === 'player' && !game.player.powerUsed && game.player.mana >= HERO_POWER_COST && !ui.busy;
  return `
  <div class="felt">
    <header class="top-bar">
      ${heroHtml(game, game.enemy, ui)}
      <div class="enemy-hand" aria-label="The Warden holds ${game.enemy.hand.length} cards">
        ${game.enemy.hand.map((_, i) => cardBackHtml(i)).join('')}
      </div>
      <div class="top-controls">
        <span class="logo">▲ EMBERFALL ☾</span>
        <span class="difficulty-tag">${game.difficulty.toUpperCase()} · TURN ${game.turnNo}</span>
        <button class="icon-btn" data-action="mute" title="Sound on/off (M)">${ui.muted ? '🔇' : '🔊'}</button>
        <button class="icon-btn" data-action="restart" title="Restart duel">↻</button>
      </div>
    </header>
    ${boardRowHtml(game, game.enemy, ui)}
    <div class="centre-bar">
      <span class="turn-pill ${game.turn === 'player' ? 'turn-yours' : 'turn-wardens'}">
        ${game.over ? 'DUEL OVER' : game.turn === 'player' ? '⚔ YOUR TURN' : '☾ WARDEN’S TURN'}</span>
      <p class="message">${ui.message}</p>
      ${resonance}
      <button class="power-btn" data-action="power" ${powerReady ? '' : 'disabled'}
        title="Ember Bolt: deal 1 to the Warden (${HERO_POWER_COST} mana, once a turn)">
        🔥 Ember Bolt · ${HERO_POWER_COST}◆</button>
      <button class="end-btn" data-action="end-turn" ${game.turn === 'player' && !ui.busy && !game.over ? '' : 'disabled'}>
        END TURN ⏎</button>
    </div>
    ${boardRowHtml(game, game.player, ui)}
    ${handHtml(game, ui)}
    <footer class="bottom-bar">
      ${heroHtml(game, game.player, ui)}
      <p class="keys-hint">Click a glowing card to play it · click a ready creature, then its target ·
        <b>1–9</b> hand · <b>H</b> hero power · <b>Enter</b> end turn · <b>Esc</b> cancel</p>
    </footer>
  </div>`;
}

/** The right-hand battle log, newest first. */
export function logHtml(game) {
  const items = game.log.slice(0, 16).map((line, i) =>
    `<li class="${i === 0 ? 'log-new' : ''}">${line}</li>`).join('');
  return `<h2>⚔ Battle Log</h2><ul>${items}</ul>
    <div class="log-legend">
      <h3>The Five Suits</h3>
      ${Object.values(SUITS).map((s) => `<span class="legend-suit" style="--suit:${s.colour}">${s.shape} ${s.name}</span>`).join('')}
      <p><b>Kindred ★</b> — a creature landing beside a suit-mate grows +1/+1.</p>
      <p><b>Resonance ✦</b> — each spell after the first this turn costs 1 less.</p>
      <p><b>Guard</b> must be attacked first. <b>Ward ◯</b> ignores one hit.</p>
    </div>`;
}
