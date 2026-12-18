// Emberfall rules: turns, mana, Kindred, Resonance, combat and the win check.
// The engine mutates one plain state object and queues events (damage, heal,
// banners…) that main.js turns into floaters, sounds and shakes after rendering.
import { buildDeck, sparkWisp } from './cards.js';

export const BOARD_MAX = 5;
export const HAND_MAX = 9;
export const HERO_POWER_COST = 2;

export const DIFFICULTIES = {
  apprentice: { label: 'Apprentice', wardenHp: 26, blurb: 'The Warden is learning. 26 life, gentle plays.' },
  warden:     { label: 'Warden',     wardenHp: 30, blurb: 'A fair duel. 30 life, sharp trades.' },
  archon:     { label: 'Archon',     wardenHp: 36, blurb: 'The Warden at full power. 36 life, ruthless.' },
};

/** Small seeded random so screenshot scenes and tests are reproducible. */
export function seededRandom(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeHero(name, portrait, hp, side, random) {
  return {
    side, name, portrait, hp, maxHp: hp,
    mana: 0, maxMana: 0, deck: buildDeck(side, random), hand: [], board: [],
    fatigue: 0, powerUsed: false, spellsCast: 0,
  };
}

/** A new duel. The player moves first; the Warden starts with an extra card. */
export function createGame(difficulty = 'warden', seed = Date.now() % 2147483647) {
  const random = seededRandom(seed);
  const game = {
    difficulty, random, turn: 'player', turnNo: 1, over: false, winner: null,
    player: makeHero('You — the Kindler', '🧙', 30, 'player', random),
    enemy: makeHero('The Warden', '👁️', DIFFICULTIES[difficulty].wardenHp, 'enemy', random),
    log: [], events: [], message: '',
    stats: { cardsPlayed: 0, damageDealt: 0, kindred: 0, spellsChained: 0, creaturesSlain: 0 },
  };
  for (let i = 0; i < 4; i++) drawCard(game, game.player, true);
  for (let i = 0; i < 5; i++) drawCard(game, game.enemy, true);
  startTurn(game, game.player, true);
  say(game, 'The duel begins. Kindred pairs grow +1/+1; chained spells cost less.');
  return game;
}

export const foeOf = (game, hero) => (hero === game.player ? game.enemy : game.player);
export const heroOf = (game, side) => game[side];

export function say(game, text) {
  game.log.unshift(text);
  if (game.log.length > 40) game.log.length = 40;
}

function emit(game, event) { game.events.push(event); }

/** Resonance: each spell after the first this turn costs 1 less (minimum 0). */
export function effectiveCost(hero, card) {
  if (card.type !== 'spell') return card.cost;
  return Math.max(0, card.cost - hero.spellsCast);
}

export function drawCard(game, hero, silent = false) {
  if (hero.deck.length === 0) {
    hero.fatigue += 1;
    hurtHero(game, hero, hero.fatigue, 'fatigue');
    if (!silent) say(game, `${hero.name} has no cards left — fatigue bites for ${hero.fatigue}.`);
    return null;
  }
  const card = hero.deck.pop();
  if (hero.hand.length >= HAND_MAX) {
    if (!silent) say(game, `${hero.name}'s hand is full — ${card.name} burns away.`);
    return null;
  }
  hero.hand.push(card);
  return card;
}

function startTurn(game, hero, firstTurn = false) {
  hero.maxMana = Math.min(10, hero.maxMana + 1);
  hero.mana = hero.maxMana;
  hero.powerUsed = false;
  hero.spellsCast = 0;
  for (const c of hero.board) {
    c.sick = false;
    c.ready = !c.frozen;
    if (c.frozen) { c.frozen = false; say(game, `${c.name} thaws out, too late to attack.`); }
  }
  if (!firstTurn) drawCard(game, hero);
}

/** Hand the turn over; returns the hero who moves next. */
export function endTurn(game) {
  if (game.over) return null;
  const next = game.turn === 'player' ? game.enemy : game.player;
  game.turn = next.side;
  if (next.side === 'player') game.turnNo += 1;
  startTurn(game, next);
  say(game, next.side === 'player' ? `— Your turn ${game.turnNo} · ${next.mana} mana —` : '— The Warden broods… —');
  emit(game, { type: 'banner', text: next.side === 'player' ? 'YOUR TURN' : 'WARDEN’S TURN' });
  return next;
}

export function canAfford(hero, card) { return effectiveCost(hero, card) <= hero.mana; }
export function boardFull(hero) { return hero.board.length >= BOARD_MAX; }

/** Why a hand card cannot be played right now, or null when it can. */
export function playBlocker(game, hero, card) {
  if (game.over) return 'The duel is over.';
  if (game.turn !== hero.side) return 'Not your turn.';
  if (!canAfford(hero, card)) return `Needs ${effectiveCost(hero, card)} mana — you have ${hero.mana}.`;
  if (card.type === 'creature' && boardFull(hero)) return 'Your board is full (5 creatures).';
  return null;
}

/**
 * Play a card from hand. Creatures land (Kindred may grow them); spells resolve
 * at once, or wait for a target: pass target as {kind:'hero'|'creature', side, uid}.
 */
export function playCard(game, hero, card, target = null) {
  const blocker = playBlocker(game, hero, card);
  if (blocker) return { ok: false, why: blocker };
  if (card.type === 'spell' && card.needsTarget && !target) return { ok: false, why: 'Choose a target.' };
  const foe = foeOf(game, hero);
  hero.mana -= effectiveCost(hero, card);
  hero.hand = hero.hand.filter((c) => c.uid !== card.uid);
  if (hero.side === 'player') game.stats.cardsPlayed += 1;

  if (card.type === 'creature') {
    card.justPlayed = true;
    // Kindred: a creature landing beside a suit-mate grows +1/+1.
    if (hero.board.some((c) => c.suit === card.suit)) {
      card.atk += 1; card.hp += 1; card.maxHp += 1; card.kindred = true;
      if (hero.side === 'player') game.stats.kindred += 1;
      emit(game, { type: 'banner', text: `KINDRED! ${card.name} +1/+1` });
      say(game, `Kindred! ${card.name} lands beside a suit-mate and grows to ${card.atk}/${card.hp}.`);
    } else {
      say(game, `${hero.name} plays ${card.name} (${card.atk}/${card.hp}).`);
    }
    card.sick = !card.keywords.includes('rush');
    card.ready = !card.sick;
    hero.board.push(card);
    emit(game, { type: 'play', side: hero.side, uid: card.uid });
    for (const kw of card.keywords) {
      if (kw === 'spark1') hurtHero(game, foe, 1, card.name);
      if (kw === 'bloom2') healHero(game, hero, 2, card.name);
      if (kw === 'insight') { drawCard(game, hero); say(game, `${card.name} brings insight — a card drawn.`); }
    }
  } else {
    if (hero.spellsCast > 0 && hero.side === 'player') game.stats.spellsChained += 1;
    hero.spellsCast += 1;
    say(game, `${hero.name} casts ${card.name}${hero.spellsCast > 1 ? ` (Resonance ×${hero.spellsCast})` : ''}.`);
    emit(game, { type: 'cast', side: hero.side, suit: card.suit });
    resolveSpell(game, hero, card, target);
  }
  sweepDeaths(game);
  checkEnd(game);
  return { ok: true };
}

function resolveSpell(game, hero, card, target) {
  const foe = foeOf(game, hero);
  const targetCreature = target?.kind === 'creature'
    ? heroOf(game, target.side).board.find((c) => c.uid === target.uid) : null;
  switch (card.effect) {
    case 'damage':
      if (target?.kind === 'hero') hurtHero(game, heroOf(game, target.side), card.amount, card.name);
      else if (targetCreature) hurtCreature(game, targetCreature, card.amount, card.name);
      break;
    case 'aoe':
      for (const c of [...foe.board]) hurtCreature(game, c, card.amount, card.name);
      break;
    case 'nova':
      for (const c of [...hero.board, ...foe.board]) hurtCreature(game, c, card.amount, card.name);
      break;
    case 'freeze':
      if (targetCreature) {
        targetCreature.frozen = true; targetCreature.ready = false;
        emit(game, { type: 'freeze', side: foe.side, uid: targetCreature.uid });
        say(game, `${targetCreature.name} is frozen solid.`);
      }
      break;
    case 'buff':
      if (targetCreature) {
        targetCreature.atk += card.amount; targetCreature.hp += card.amount; targetCreature.maxHp += card.amount;
        emit(game, { type: 'buff', side: hero.side, uid: targetCreature.uid, amount: card.amount });
        say(game, `${targetCreature.name} swells to ${targetCreature.atk}/${targetCreature.hp}.`);
      }
      break;
    case 'draw':
      for (let i = 0; i < card.amount; i++) drawCard(game, hero);
      break;
    case 'healDraw':
      healHero(game, hero, card.amount, card.name);
      drawCard(game, hero);
      break;
    case 'drainSpell':
      hurtHero(game, foe, card.amount, card.name);
      healHero(game, hero, card.amount, card.name);
      break;
    case 'summon': {
      let summoned = 0;
      while (summoned < card.amount && !boardFull(hero)) { hero.board.push(sparkWisp()); summoned += 1; }
      say(game, `${summoned} Spark Wisp${summoned === 1 ? '' : 's'} flare into being, ready to strike.`);
      break;
    }
    default: break;
  }
}

/** Hero power, once a turn for 2 mana: the Kindler bolts, the Warden drains. */
export function useHeroPower(game, hero) {
  if (game.over || game.turn !== hero.side) return { ok: false, why: 'Not your turn.' };
  if (hero.powerUsed) return { ok: false, why: 'Hero power already used this turn.' };
  if (hero.mana < HERO_POWER_COST) return { ok: false, why: `Hero power needs ${HERO_POWER_COST} mana.` };
  hero.mana -= HERO_POWER_COST;
  hero.powerUsed = true;
  const foe = foeOf(game, hero);
  if (hero.side === 'player') {
    say(game, 'Ember Bolt! 1 damage to the Warden.');
    hurtHero(game, foe, 1, 'Ember Bolt');
  } else {
    say(game, 'The Warden drains 1 life from you.');
    hurtHero(game, foe, 1, 'Void Drain');
    healHero(game, hero, 1, 'Void Drain');
  }
  checkEnd(game);
  return { ok: true };
}

/** Creatures the given attacker may legally strike (Guard must be answered first). */
export function legalAttackTargets(game, hero) {
  const foe = foeOf(game, hero);
  const guards = foe.board.filter((c) => c.keywords.includes('guard'));
  if (guards.length > 0) return { creatures: guards, hero: false, guarded: true };
  return { creatures: [...foe.board], hero: true, guarded: false };
}

export function canAttack(creature) {
  return creature.ready && !creature.sick && !creature.frozen && creature.atk > 0;
}

/** One creature attacks a creature or the enemy hero. Damage is simultaneous. */
export function attack(game, hero, attacker, target) {
  if (game.over || game.turn !== hero.side) return { ok: false, why: 'Not your turn.' };
  if (!canAttack(attacker)) return { ok: false, why: `${attacker.name} cannot attack yet.` };
  const foe = foeOf(game, hero);
  const legal = legalAttackTargets(game, hero);
  if (target.kind === 'hero' && !legal.hero) return { ok: false, why: 'A Guard creature must be attacked first.' };
  if (target.kind === 'creature' && !legal.creatures.some((c) => c.uid === target.uid)) {
    return { ok: false, why: 'A Guard creature must be attacked first.' };
  }
  attacker.ready = false;
  emit(game, { type: 'attack', side: hero.side, uid: attacker.uid, target });
  if (target.kind === 'hero') {
    say(game, `${attacker.name} strikes ${foe.name} for ${attacker.atk}.`);
    hurtHero(game, foe, attacker.atk, attacker.name);
    if (attacker.keywords.includes('drain')) healHero(game, hero, attacker.atk, attacker.name);
  } else {
    const defender = foe.board.find((c) => c.uid === target.uid);
    say(game, `${attacker.name} (${attacker.atk}/${attacker.hp}) attacks ${defender.name} (${defender.atk}/${defender.hp}).`);
    hurtCreature(game, defender, attacker.atk, attacker.name);
    hurtCreature(game, attacker, defender.atk, defender.name);
    if (attacker.keywords.includes('drain')) healHero(game, hero, attacker.atk, attacker.name);
    if (defender.keywords.includes('thorns')) hurtCreature(game, attacker, 1, 'Thorns');
  }
  sweepDeaths(game);
  checkEnd(game);
  return { ok: true };
}

export function hurtHero(game, hero, amount, source) {
  if (amount <= 0 || game.over) return;
  hero.hp -= amount;
  if (hero.side === 'enemy') game.stats.damageDealt += amount;
  emit(game, { type: 'heroDamage', side: hero.side, amount, source });
  say(game, `${source} hits ${hero.name} for ${amount} — ${Math.max(0, hero.hp)} life left.`);
}

export function healHero(game, hero, amount, source) {
  const healed = Math.min(amount, hero.maxHp - hero.hp);
  if (healed <= 0) return;
  hero.hp += healed;
  emit(game, { type: 'heroHeal', side: hero.side, amount: healed, source });
  say(game, `${source} restores ${healed} life to ${hero.name} (${hero.hp}).`);
}

export function hurtCreature(game, creature, amount, source) {
  if (amount <= 0) return;
  if (creature.wardUp) {
    creature.wardUp = false;
    emit(game, { type: 'ward', uid: creature.uid, side: creatureSide(game, creature) });
    say(game, `${creature.name}'s Ward shatters, swallowing ${source}'s blow.`);
    return;
  }
  creature.hp -= amount;
  emit(game, { type: 'creatureDamage', uid: creature.uid, side: creatureSide(game, creature), amount, source });
}

function creatureSide(game, creature) {
  return game.player.board.includes(creature) ? 'player' : 'enemy';
}

function sweepDeaths(game) {
  for (const hero of [game.player, game.enemy]) {
    const dead = hero.board.filter((c) => c.hp <= 0);
    for (const c of dead) {
      say(game, `${c.name} falls.`);
      emit(game, { type: 'death', side: hero.side, uid: c.uid, name: c.name });
      if (hero.side === 'enemy') game.stats.creaturesSlain += 1;
    }
    hero.board = hero.board.filter((c) => c.hp > 0);
  }
}

export function checkEnd(game) {
  if (game.over) return;
  if (game.enemy.hp <= 0 && game.player.hp <= 0) {
    game.over = true; game.winner = 'draw';
    say(game, 'Both heroes fall together — a draw.');
  } else if (game.enemy.hp <= 0) {
    game.over = true; game.winner = 'player';
    say(game, 'The Warden shatters. The Five Suits are yours!');
  } else if (game.player.hp <= 0) {
    game.over = true; game.winner = 'enemy';
    say(game, 'Your light gutters out. The Warden keeps the gate.');
  }
  if (game.over) emit(game, { type: 'gameOver', winner: game.winner });
}
