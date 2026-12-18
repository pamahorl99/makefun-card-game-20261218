// The Warden's brain: readable, counterable choices a player can plan around.
// It curves out creatures, saves removal for real threats, answers Guard,
// takes favourable trades, and goes for lethal the moment it sees it.
// Difficulty changes how often it blunders and how greedily it races.
import {
  attack, canAfford, canAttack, effectiveCost, legalAttackTargets,
  playCard, playBlocker, useHeroPower,
} from './engine.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function creatureValue(c) {
  let v = c.atk * 1.4 + c.hp;
  if (c.keywords.includes('guard')) v += 2;
  if (c.keywords.includes('drain')) v += 1.5;
  if (c.wardUp) v += 1.5;
  if (c.keywords.includes('thorns')) v += 1;
  return v;
}

/** Score a hand card as the Warden sees it right now; higher plays first. */
function scoreCard(game, card) {
  const me = game.enemy;
  const foe = game.player;
  const cost = effectiveCost(me, card);
  if (card.type === 'creature') {
    let v = creatureValue(card) - cost * 0.4;
    if (me.board.some((c) => c.suit === card.suit)) v += 2.2; // Kindred growth
    if (card.keywords.includes('rush') && foe.hp <= card.atk + 2) v += 6; // near lethal
    if (foe.board.length >= 3 && card.keywords.includes('guard')) v += 2;
    return v;
  }
  switch (card.effect) {
    case 'damage': {
      const killable = foe.board.filter((c) => c.hp <= card.amount && !c.wardUp);
      const best = Math.max(0, ...killable.map(creatureValue));
      if (foe.hp <= card.amount) return 99; // lethal burn
      return best > 0 ? best + 1 : (game.difficulty === 'archon' ? -2 : 0.5); // hold removal
    }
    case 'aoe': return foe.board.filter((c) => c.hp <= card.amount).length * 3.2 - 1;
    case 'nova': {
      const theirs = foe.board.filter((c) => c.hp <= card.amount).length;
      const mine = me.board.filter((c) => c.hp <= card.amount).length;
      return theirs * 3 - mine * 3.4;
    }
    case 'freeze': return Math.max(0, ...foe.board.filter((c) => canAttack(c)).map((c) => c.atk)) * 0.9;
    case 'buff': return me.board.length ? 3.4 : -3;
    case 'drainSpell': return foe.hp <= card.amount ? 99 : 4.2;
    case 'healDraw': return me.hp <= me.maxHp - 6 ? 4.5 : 1.2;
    case 'draw': return 3.6;
    case 'summon': return 4.6;
    default: return 1;
  }
}

/** Pick the target the Warden wants for a targeted spell. */
function spellTarget(game, card) {
  const foe = game.player;
  const me = game.enemy;
  if (card.effect === 'buff') {
    const best = [...me.board].sort((a, b) => creatureValue(b) - creatureValue(a))[0];
    return best ? { kind: 'creature', side: 'enemy', uid: best.uid } : null;
  }
  if (card.effect === 'freeze') {
    const best = [...foe.board].filter((c) => canAttack(c)).sort((a, b) => b.atk - a.atk)[0]
      ?? [...foe.board].sort((a, b) => b.atk - a.atk)[0];
    return best ? { kind: 'creature', side: 'player', uid: best.uid } : null;
  }
  if (card.effect === 'damage') {
    if (card.needsTarget === 'any' && foe.hp <= card.amount) return { kind: 'hero', side: 'player' };
    const killable = foe.board.filter((c) => c.hp <= card.amount && !c.wardUp)
      .sort((a, b) => creatureValue(b) - creatureValue(a));
    if (killable[0]) return { kind: 'creature', side: 'player', uid: killable[0].uid };
    const biggest = [...foe.board].sort((a, b) => creatureValue(b) - creatureValue(a))[0];
    if (biggest && card.needsTarget === 'creature') return { kind: 'creature', side: 'player', uid: biggest.uid };
    return card.needsTarget === 'any' ? { kind: 'hero', side: 'player' } : null;
  }
  return null;
}

/** One attack decision: lethal first, then good trades, then the hero. */
function chooseAttack(game, attacker) {
  const foe = game.player;
  const legal = legalAttackTargets(game, game.enemy);
  const readyDamage = game.enemy.board.filter(canAttack).reduce((s, c) => s + c.atk, 0);
  if (legal.hero && readyDamage >= foe.hp) return { kind: 'hero', side: 'player' }; // lethal
  let best = null;
  let bestScore = -Infinity;
  for (const defender of legal.creatures) {
    const kills = attacker.atk >= defender.hp && !defender.wardUp;
    const dies = defender.atk >= attacker.hp && !attacker.wardUp;
    let score = 0;
    if (kills && !dies) score = creatureValue(defender) + 3;          // free trade
    else if (kills && dies) score = creatureValue(defender) - creatureValue(attacker) + 1;
    else if (!kills && dies) score = -6;                               // suicide: avoid
    else score = attacker.atk * 0.4;                                   // chip
    if (defender.keywords.includes('guard')) score += 1.2;
    if (score > bestScore) { bestScore = score; best = defender; }
  }
  const raceBias = game.difficulty === 'archon' ? 2.6 : game.difficulty === 'apprentice' ? 0.8 : 1.8;
  if (legal.hero && (bestScore < raceBias || foe.hp <= 10)) return { kind: 'hero', side: 'player' };
  if (best && bestScore > -2) return { kind: 'creature', side: 'player', uid: best.uid };
  return legal.hero ? { kind: 'hero', side: 'player' } : null;
}

/**
 * Play the Warden's whole turn, pausing between actions so the player can
 * follow each card. `onStep` re-renders after every action.
 */
export async function takeWardenTurn(game, onStep) {
  const me = game.enemy;
  const blunderChance = game.difficulty === 'apprentice' ? 0.3 : game.difficulty === 'warden' ? 0.08 : 0;
  await wait(650);

  // Play cards while something scores well enough to be worth the mana.
  for (let guard = 0; guard < 12 && !game.over; guard++) {
    const playable = me.hand.filter((c) => !playBlocker(game, me, c) && canAfford(me, c));
    if (playable.length === 0) break;
    playable.sort((a, b) => scoreCard(game, b) - scoreCard(game, a));
    let pick = playable[0];
    if (game.random() < blunderChance) pick = playable[Math.floor(game.random() * playable.length)];
    if (scoreCard(game, pick) < 0.4 && pick.type === 'spell') break; // hold the removal
    const target = pick.needsTarget ? spellTarget(game, pick) : null;
    if (pick.needsTarget && !target) break;
    const result = playCard(game, me, pick, target);
    if (!result.ok) break;
    onStep();
    await wait(780);
  }

  // Attack with everything that can, biggest first.
  for (let guard = 0; guard < 8 && !game.over; guard++) {
    const attackers = me.board.filter(canAttack).sort((a, b) => b.atk - a.atk);
    if (attackers.length === 0) break;
    const attacker = attackers[0];
    const target = chooseAttack(game, attacker);
    if (!target) { attacker.ready = false; continue; }
    attack(game, me, attacker, target);
    onStep();
    await wait(720);
  }

  if (!game.over && me.mana >= 2 && !me.powerUsed) {
    useHeroPower(game, me);
    onStep();
    await wait(500);
  }
}
