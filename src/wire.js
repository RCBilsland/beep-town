// What both ends of a shared world agree on, however they are connected.

export const MOST_BYTES = 64 * 1024;    // for one request
export const OWNER = '';                 // the page that runs a world, to its hub
const PIECE = 15_000;                    // characters in one message, as some browsers cannot take long ones

/** A whole number from `from` up to, but not including, `to`, that cannot be predicted. */
export const randomInt = (from, to) => from + Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * (to - from));

/** A key that cannot be guessed. crypto.randomUUID is missing from pages that are not on https. */
export const randomKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('');

/** Sends a text in pieces. Each starts with + if there are more to come. */
export function sendText(conn, text) {
  for (let i = 0; i < text.length; i += PIECE) conn.send((i + PIECE < text.length ? '+' : '.') + text.slice(i, i + PIECE));
}

/** Puts the pieces together again. Returns a function to give each to. */
export function joinText(most, done, wrong) {
  let text = '';
  return (piece) => {
    if (typeof piece !== 'string' || text.length + piece.length > most) {
      wrong();
      return;
    }
    text += piece.slice(1);
    if (piece[0] === '+') return;
    const all = text;
    text = '';
    done(all);
  };
}
