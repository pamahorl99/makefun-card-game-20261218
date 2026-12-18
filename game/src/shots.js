// Screenshot scenes behind ?shot=table|title|win|loss.
// Each stages a real mid-duel state through the same engine objects the game
// uses, so every frame is the game's own code rendering a reachable position.
import { instantiate } from './cards.js';
import { createGame } from './engine.js';

function creature(id, { hp = null, ready = true, sick = false, kindred = false } = {}) {
  const card = instantiate(id);
  if (hp !== null) card.hp = hp;
  card.ready = ready;
  card.sick = sick;
  card.kindred = kindred;
  if (kindred) { card.atk += 1; card.hp += 1; card.maxHp += 1; }
  card.justPlayed = false;
  return card;
}

function handCard(id) {
  const card = instantiate(id);
  card.justPlayed = false;
  return card;
}

/** Turn 7, both boards developed, a ready Cloud Wolf picked and the Warden's Guard lit. */
function stageTable() {
  const game = createGame('warden', 20261218);
  game.turnNo = 7;
  game.turn = 'player';
  game.player.hp = 23;
  game.player.maxMana = 7;
  game.player.mana = 6;
  game.player.spellsCast = 1;
  game.enemy.hp = 18;
  game.enemy.maxMana = 7;
  game.enemy.mana = 1;
  game.player.board = [
    creature('briar-stag', { kindred: true }),
    creature('cloud-wolf'),
    creature('mist-heron', { hp: 2 }),
    creature('moss-golem', { ready: false, sick: true }),
  ];
  game.enemy.board = [
    creature('gloom-bat'),
    creature('hollow-knight'),
    creature('kiln-brute', { hp: 2 }),
    creature('moon-reaper', { hp: 4 }),
  ];
  game.player.hand = [
    handCard('frostbind'), handCard('kindled-bolt'), handCard('wild-growth'),
    handCard('phoenix-moth'), handCard('sproutling'), handCard('sky-leviathan'),
  ];
  game.enemy.hand = [handCard('starfall'), handCard('gale-dancer'), handCard('ember-rain'), handCard('tide-turtle'), handCard('umbral-grasp')];
  game.log = [
    'Kindred! Briar Stag landed beside a suit-mate and grew to 4/5.',
    'Moon Reaper drains 2 — the Warden claws back to 18 life.',
    'Kindled Bolt sears Kiln Brute down to 2 health.',
    '— Your turn 7 · 7 mana —',
    'The Warden plays Hollow Knight (4/5). Guard!',
    'Cloud Wolf’s Ward shatters, swallowing the blow.',
    'Mist Heron brings insight — a card drawn.',
  ];
  const wolf = game.player.board[1];
  const knight = game.enemy.board[1];
  return {
    game,
    selectedUid: wolf.uid,
    highlightUids: new Set([knight.uid]),
    highlightHeroes: new Set(),
    message: 'Cloud Wolf is ready — but GUARD Hollow Knight must be attacked first!',
  };
}

function stageEnd(winner) {
  const { game } = stageTable();
  game.over = true;
  game.winner = winner;
  game.turnNo = 11;
  game.stats = winner === 'player'
    ? { cardsPlayed: 17, damageDealt: 34, kindred: 4, spellsChained: 5, creaturesSlain: 9 }
    : { cardsPlayed: 15, damageDealt: 21, kindred: 3, spellsChained: 3, creaturesSlain: 6 };
  if (winner === 'player') {
    game.enemy.hp = 0;
    game.player.hp = 14;
    game.log = ['Phoenix Moth strikes the Warden for 4 — 0 life left.', 'The Warden shatters. The Five Suits are yours!', ...game.log];
  } else {
    game.player.hp = 0;
    game.enemy.hp = 9;
    game.log = ['Moon Reaper strikes You — the Kindler for 6 — 0 life left.', 'Your light gutters out. The Warden keeps the gate.', ...game.log];
  }
  return { game, selectedUid: null, highlightUids: new Set(), highlightHeroes: new Set(), message: '' };
}

/** Stage the named scene; unknown names fall back to the title screen. */
export function stageShot(name) {
  if (name === 'table') return { screen: 'table', ...stageTable() };
  if (name === 'win') return { screen: 'end', ...stageEnd('player') };
  if (name === 'loss') return { screen: 'end', ...stageEnd('enemy') };
  const game = createGame('warden', 7);
  return {
    screen: 'title', game, selectedUid: null,
    highlightUids: new Set(), highlightHeroes: new Set(), message: '',
  };
}
