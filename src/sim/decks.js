// Bridges that carry a road over another road, or over the sea. Everything else in the world is flat
// enough to be described by a point [x, z]. On a bridge there are two roads at the same point, so each
// vehicle also has a level: `up` is true while it is on a bridge. Only the ends of a bridge join
// the ground, and railings stop vehicles leaving anywhere else.

const CLIMB = 0.275;                    // how much each square of ramp rises: 2 squares lift a road clear of a fire engine
const RAMP = 2;
export const SHORTEST_DECK = 5;         // two squares up, one across and two down
const HALF_ROAD = 0.25;
const EDGE = 0.375;                     // from the middle of a bridge to the outside of its railings
const PILLAR = 0.12;
const PILLAR_AT = 0.68;                 // from the middle of the road below
const WAYS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const key = (x, z) => `${x},${z}`;

/** Each bridge in a drawing: { axis, at, from, to, squares, over, sea }. It runs along x if axis is 0, and z if it is 1. */
export function findDecks({ cells, at }) {
  const decks = [];
  const done = new Set();
  for (const cell of cells.values()) {
    if (cell.mark !== '=' || done.has(cell)) continue;
    const axis = cell.exits[0] ? 0 : 1;
    const [dx, dz] = WAYS[axis];
    const squares = [];
    for (let c = cell; c && '=+'.includes(c.mark); c = cells.get(key(c.x + dx, c.z + dz))) { squares.push(c); done.add(c); }
    const over = squares.filter((c) => c.mark === '+').map((c) => [c.x, c.z][axis]);
    const [first, last] = [squares[0], squares.at(-1)].map((c) => [c.x, c.z][axis]);
    if (squares.length < SHORTEST_DECK || over.some((c) => c - first < RAMP || last - c < RAMP)) throw new Error(`The bridge at ${cell.x}, ${cell.z} is too short`);
    const wet = ({ x, z }) => at(x + dz, z + dx) === '~' && at(x - dz, z - dx) === '~';
    decks.push({ axis, at: [cell.z, cell.x][axis], from: first - 0.5, to: last + 0.5, squares, over, sea: squares.some(wet), base: 0 });
  }
  return decks;
}

/** What the bridges of a map add to its ground. */
export function buildDecks(decks, heightAt) {
  const place = (deck, x, z) => {
    const [along, across] = deck.axis ? [z, x - deck.at] : [x, z - deck.at];
    return along > deck.from && along < deck.to && Math.abs(across) < EDGE ? { along, across } : null;
  };
  const find = (x, z) => {
    for (const deck of decks) if (place(deck, x, z)) return deck;
    return null;
  };
  const lift = ({ from, to }, along) => Math.max(0, Math.min(RAMP, along - from, to - along)) * CLIMB;

  /**
   * Whether a vehicle at a point is on a bridge. Where a road passes below, it is on the level that it was on
   * before, or if that is not known, on the road it is in line with.
   */
  function levelAt(x, z, heading, was) {
    const deck = decks.length ? find(x, z) : null;
    if (!deck) return false;
    const { along } = place(deck, x, z);
    if (!deck.over.some((c) => Math.abs(along - c) <= 0.5)) return true;
    return was ?? Math.abs(deck.axis ? Math.cos(heading) : Math.sin(heading)) > Math.SQRT1_2;
  }

  /** The height of the road at a point, for a vehicle on this level. */
  function surfaceAt(x, z, up) {
    const deck = up && find(x, z);
    return deck ? deck.base + lift(deck, place(deck, x, z).along) : heightAt(x, z);
  }

  /** The height of the road at a point of a lane that goes this way: [dx, dz]. */
  const laneHeight = (x, z, [dx, dz]) => (decks.length ? surfaceAt(x, z, levelAt(x, z, Math.atan2(dx, dz))) : heightAt(x, z));

  /** Whether a bridge keeps two points apart because one is on it and the other is below it, or beside it. */
  function apart(x, z, up, ox, oz, otherUp) {
    if (!decks.length || Boolean(up) === Boolean(otherUp)) return false;
    const [hx, hz, lx, lz] = up ? [x, z, ox, oz] : [ox, oz, x, z];
    const deck = find(hx, hz);
    if (!deck) return false;
    const [along, across] = deck.axis ? [lz, lx - deck.at] : [lx, lz - deck.at];
    return along > deck.from + 0.3 && along < deck.to - 0.3 && Math.abs(across) < 4;
  }

  /** Boxes that stop vehicles: [x0, z0, x1, z1, level]. The railings stop those on the bridge, and the ramps those below. */
  const walls = decks.flatMap(({ axis, at, from, to, over }) => {
    const box = (a0, a1, c0, c1, level) => (axis ? [at + c0, a0, at + c1, a1, level] : [a0, at + c0, a1, at + c1, level]);
    const cuts = [from, ...over.flatMap((c) => [c - 0.5, c + 0.5]), to];
    const ground = [];                   // between the roads below, nobody can drive through
    for (let i = 0; i < cuts.length; i += 2) ground.push([cuts[i], cuts[i + 1]]);
    return [
      ...[[-EDGE, -HALF_ROAD], [HALF_ROAD, EDGE]].flatMap(([c0, c1]) => [
        box(from, to, c0, c1, 'up'), ...ground.map(([a0, a1]) => box(a0, a1, c0, c1, 'down')),
      ]),
      ...over.flatMap((c) => [[c - 0.62, c - 0.5], [c + 0.5, c + 0.62]].map(([a0, a1]) => box(a0, a1, -EDGE, EDGE, 'down'))),
    ];
  });

  // what is drawn: the road surface follows the bridge, and pillars hold up the level part
  const tiles = decks.flatMap((deck) => deck.squares.map(({ x, z }) => ({ model: 'roads/bridge-short-railing', x, z, degrees: deck.axis ? 90 : 0, deck: true })));
  const pillars = decks.flatMap((deck) => {
    const { axis, at, from, to, over, sea } = deck;
    const level = [from + RAMP, to - RAMP];
    const along = [...new Set([...level, ...over.flatMap((c) => [c - PILLAR_AT, c + PILLAR_AT])])]
      .filter((a) => over.every((c) => Math.abs(a - c) > PILLAR_AT - 0.01));
    return along.map((a) => {
      const [x, z] = axis ? [at, a] : [a, at];
      const foot = sea ? Math.min(heightAt(x, z), -0.2) : heightAt(x, z);
      return { model: 'roads/pillar-short', x, z, degrees: 0, wide: PILLAR / 0.2, foot, tall: (deck.base + lift(deck, a) + 0.02 - foot) / 0.55 };
    });
  });
  /** Road with a bridge over it, for the camera to look under: [x0, z0, x1, z1]. */
  const covers = decks.flatMap(({ axis, at, over }) => over.map((c) => (axis ? [at - EDGE, c - 0.5, at + EDGE, c + 0.5] : [c - 0.5, at - EDGE, c + 0.5, at + EDGE])));
  return { decks, levelAt, surfaceAt, laneHeight, apart, onDeck: (x, z) => find(x, z), walls, tiles, pillars, covers };
}
