// The five suits and the original Emberfall card pool.
// Every suit is told apart by colour AND shape, never by text alone:
// Ember is an orange triangle, Tide a blue disc, Grove a green diamond,
// Storm a violet star and Void a magenta crescent.

export const SUITS = {
  ember: { name: 'Ember', shape: '▲', colour: '#ff7a2f', deep: '#7a2d08', glow: '#ffb37a' },
  tide:  { name: 'Tide',  shape: '●', colour: '#2fa8ff', deep: '#0a3d66', glow: '#9adcff' },
  grove: { name: 'Grove', shape: '◆', colour: '#43d17c', deep: '#0d4d28', glow: '#a5efc0' },
  storm: { name: 'Storm', shape: '✦', colour: '#a678ff', deep: '#3d1e7a', glow: '#d3baff' },
  void:  { name: 'Void',  shape: '☾', colour: '#ff4fa3', deep: '#5c1036', glow: '#ffa8cf' },
};

// type: 'creature' (atk/hp, keywords) or 'spell' (effect code read by engine.js).
// Keywords: rush = attacks the turn it lands · guard = enemies must attack it first
// drain = heals your hero for the damage it deals · ward = ignores the first hit
// thorns = deals 1 back when struck · spark N = N damage to the enemy hero on play
// bloom N = heal your hero N on play · insight = draw a card on play.
export const CARD_POOL = [
  // ---- Ember: fast, hot, face damage ----
  { id: 'cinder-fox',    name: 'Cinder Fox',    suit: 'ember', type: 'creature', cost: 1, atk: 2, hp: 1, art: '🦊', keywords: ['rush'], text: 'Rush' },
  { id: 'ash-sprite',    name: 'Ash Sprite',    suit: 'ember', type: 'creature', cost: 2, atk: 2, hp: 2, art: '🔥', keywords: ['spark1'], text: 'Spark 1: deal 1 to the enemy hero.' },
  { id: 'kiln-brute',    name: 'Kiln Brute',    suit: 'ember', type: 'creature', cost: 4, atk: 5, hp: 4, art: '🌋', keywords: [], text: 'It remembers every fire it ate.' },
  { id: 'phoenix-moth',  name: 'Phoenix Moth',  suit: 'ember', type: 'creature', cost: 5, atk: 4, hp: 5, art: '🦋', keywords: ['rush', 'drain'], text: 'Rush · Drain' },
  { id: 'magma-titan',   name: 'Magma Titan',   suit: 'ember', type: 'creature', cost: 8, atk: 8, hp: 8, art: '🗿', keywords: ['guard'], text: 'Guard' },
  { id: 'kindled-bolt',  name: 'Kindled Bolt',  suit: 'ember', type: 'spell', cost: 2, art: '⚡', effect: 'damage', amount: 3, needsTarget: 'any', text: 'Deal 3 damage to any target.' },
  { id: 'ember-rain',    name: 'Ember Rain',    suit: 'ember', type: 'spell', cost: 4, art: '☄️', effect: 'aoe', amount: 2, needsTarget: null, text: 'Deal 2 damage to every enemy creature.' },

  // ---- Tide: draw, freeze, control ----
  { id: 'tide-turtle',   name: 'Tide Turtle',   suit: 'tide', type: 'creature', cost: 2, atk: 1, hp: 5, art: '🐢', keywords: ['guard'], text: 'Guard' },
  { id: 'mist-heron',    name: 'Mist Heron',    suit: 'tide', type: 'creature', cost: 3, atk: 3, hp: 3, art: '🪿', keywords: ['insight'], text: 'Insight: draw a card.' },
  { id: 'reef-serpent',  name: 'Reef Serpent',  suit: 'tide', type: 'creature', cost: 5, atk: 5, hp: 6, art: '🐍', keywords: [], text: 'The reef keeps what it catches.' },
  { id: 'pearl-warden',  name: 'Pearl Warden',  suit: 'tide', type: 'creature', cost: 6, atk: 4, hp: 8, art: '🦪', keywords: ['guard', 'ward'], text: 'Guard · Ward' },
  { id: 'frostbind',     name: 'Frostbind',     suit: 'tide', type: 'spell', cost: 1, art: '❄️', effect: 'freeze', amount: 0, needsTarget: 'enemyCreature', text: 'Freeze an enemy creature: it skips its next attack.' },
  { id: 'deep-current',  name: 'Deep Current',  suit: 'tide', type: 'spell', cost: 3, art: '🌊', effect: 'draw', amount: 2, needsTarget: null, text: 'Draw 2 cards.' },
  { id: 'tidal-lance',   name: 'Tidal Lance',   suit: 'tide', type: 'spell', cost: 4, art: '🔱', effect: 'damage', amount: 5, needsTarget: 'creature', text: 'Deal 5 damage to a creature.' },

  // ---- Grove: healing, thorns, growth ----
  { id: 'sproutling',    name: 'Sproutling',    suit: 'grove', type: 'creature', cost: 1, atk: 1, hp: 2, art: '🌱', keywords: ['bloom2'], text: 'Bloom 2: heal your hero 2.' },
  { id: 'briar-stag',    name: 'Briar Stag',    suit: 'grove', type: 'creature', cost: 3, atk: 3, hp: 4, art: '🦌', keywords: ['thorns'], text: 'Thorns: deals 1 back when struck.' },
  { id: 'moss-golem',    name: 'Moss Golem',    suit: 'grove', type: 'creature', cost: 5, atk: 4, hp: 7, art: '🌳', keywords: ['guard', 'thorns'], text: 'Guard · Thorns' },
  { id: 'elder-owl',     name: 'Elder Owl',    suit: 'grove', type: 'creature', cost: 4, atk: 3, hp: 5, art: '🦉', keywords: ['insight', 'bloom2'], text: 'Insight · Bloom 2' },
  { id: 'wild-growth',   name: 'Wild Growth',   suit: 'grove', type: 'spell', cost: 2, art: '🍃', effect: 'buff', amount: 2, needsTarget: 'friendlyCreature', text: 'Give a friendly creature +2/+2.' },
  { id: 'rain-of-petal', name: 'Rain of Petals', suit: 'grove', type: 'spell', cost: 3, art: '🌸', effect: 'healDraw', amount: 5, needsTarget: null, text: 'Heal your hero 5. Draw a card.' },

  // ---- Storm: tempo, ward, bursts ----
  { id: 'gale-dancer',   name: 'Gale Dancer',   suit: 'storm', type: 'creature', cost: 2, atk: 3, hp: 2, art: '🪁', keywords: ['rush'], text: 'Rush' },
  { id: 'cloud-wolf',    name: 'Cloud Wolf',    suit: 'storm', type: 'creature', cost: 3, atk: 4, hp: 3, art: '🐺', keywords: ['ward'], text: 'Ward: ignores the first hit.' },
  { id: 'sky-leviathan', name: 'Sky Leviathan', suit: 'storm', type: 'creature', cost: 7, atk: 7, hp: 7, art: '🐋', keywords: ['ward'], text: 'Ward' },
  { id: 'twin-sparks',   name: 'Twin Sparks',   suit: 'storm', type: 'spell', cost: 3, art: '✨', effect: 'summon', amount: 2, needsTarget: null, text: 'Summon two 2/1 Spark Wisps with Rush.' },
  { id: 'tempest',       name: 'Tempest',       suit: 'storm', type: 'spell', cost: 6, art: '🌀', effect: 'nova', amount: 3, needsTarget: null, text: 'Deal 3 damage to EVERY creature.' },

  // ---- Void: drain and dread (the Warden's favourite suit) ----
  { id: 'gloom-bat',     name: 'Gloom Bat',     suit: 'void', type: 'creature', cost: 2, atk: 2, hp: 2, art: '🦇', keywords: ['drain'], text: 'Drain' },
  { id: 'hollow-knight', name: 'Hollow Knight', suit: 'void', type: 'creature', cost: 4, atk: 4, hp: 5, art: '♞', keywords: ['guard'], text: 'Guard' },
  { id: 'moon-reaper',   name: 'Moon Reaper',   suit: 'void', type: 'creature', cost: 6, atk: 6, hp: 5, art: '🌙', keywords: ['drain', 'rush'], text: 'Drain · Rush' },
  { id: 'umbral-grasp',  name: 'Umbral Grasp',  suit: 'void', type: 'spell', cost: 3, art: '🖐️', effect: 'drainSpell', amount: 3, needsTarget: null, text: 'Deal 3 to the enemy hero. Heal yours 3.' },
  { id: 'starfall',      name: 'Starfall',      suit: 'void', type: 'spell', cost: 5, art: '🌠', effect: 'damage', amount: 6, needsTarget: 'any', text: 'Deal 6 damage to any target.' },
];

export const cardById = (id) => CARD_POOL.find((c) => c.id === id);

// The player's 30: a little of every suit, so Kindred pairs are a real draft decision.
const PLAYER_DECK = [
  'cinder-fox', 'cinder-fox', 'sproutling', 'sproutling', 'frostbind',
  'ash-sprite', 'tide-turtle', 'gale-dancer', 'gloom-bat', 'wild-growth',
  'mist-heron', 'briar-stag', 'cloud-wolf', 'kindled-bolt', 'kindled-bolt',
  'elder-owl', 'kiln-brute', 'hollow-knight', 'deep-current', 'rain-of-petal',
  'phoenix-moth', 'reef-serpent', 'moss-golem', 'twin-sparks', 'umbral-grasp',
  'pearl-warden', 'moon-reaper', 'ember-rain', 'sky-leviathan', 'magma-titan',
];

// The Warden leans Void/Ember: drain, guards and face damage you must race or outlast.
const WARDEN_DECK = [
  'cinder-fox', 'gloom-bat', 'gloom-bat', 'ash-sprite', 'frostbind',
  'tide-turtle', 'gale-dancer', 'kindled-bolt', 'wild-growth', 'sproutling',
  'briar-stag', 'cloud-wolf', 'hollow-knight', 'hollow-knight', 'kiln-brute',
  'mist-heron', 'deep-current', 'umbral-grasp', 'umbral-grasp', 'ember-rain',
  'phoenix-moth', 'moss-golem', 'reef-serpent', 'tidal-lance', 'rain-of-petal',
  'moon-reaper', 'pearl-warden', 'starfall', 'sky-leviathan', 'magma-titan',
];

let nextUid = 1;

/** A fresh in-play instance of a card definition. */
export function instantiate(defId) {
  const def = cardById(defId);
  return {
    uid: nextUid++, defId, name: def.name, suit: def.suit, type: def.type,
    cost: def.cost, atk: def.atk ?? 0, hp: def.hp ?? 0, maxHp: def.hp ?? 0,
    art: def.art, text: def.text, keywords: [...(def.keywords ?? [])],
    effect: def.effect ?? null, amount: def.amount ?? 0, needsTarget: def.needsTarget ?? null,
    sick: true, ready: false, frozen: false, wardUp: (def.keywords ?? []).includes('ward'),
    justPlayed: false, kindred: false,
  };
}

/** A shuffled 30-card deck for one side, using the caller's random source. */
export function buildDeck(side, random) {
  const ids = side === 'player' ? PLAYER_DECK : WARDEN_DECK;
  const deck = ids.map(instantiate);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/** The two 2/1 Rush tokens Twin Sparks summons. */
export function sparkWisp() {
  return {
    uid: nextUid++, defId: 'spark-wisp', name: 'Spark Wisp', suit: 'storm', type: 'creature',
    cost: 0, atk: 2, hp: 1, maxHp: 1, art: '✦', text: 'Rush', keywords: ['rush'],
    effect: null, amount: 0, needsTarget: null,
    sick: false, ready: true, frozen: false, wardUp: false, justPlayed: true, kindred: false,
  };
}
