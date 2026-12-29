// The link that a host gives to others, which opens the page with the world's number filled in.

/**
 * The link to a world, from the address of the page its host is using. `network` is the server's
 * own address on the network, used when the page's address only works on the host's computer.
 */
export function inviteLink(page, code, network) {
  const { origin, pathname, hostname } = new URL(page);
  const local = /^(localhost|127(\.\d+){3}|\[::1\])$/.test(hostname);
  return `${local && network ? network : origin}${pathname}?world=${code}`;
}

/** Copies some text. The answer is false if the browser does not allow it. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch { /* not allowed, or this page is not on a secure address, as with npm run share */ }
  const before = document.activeElement;
  const area = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
  area.style.cssText = 'position: fixed; top: 0; opacity: 0;';
  document.body.append(area);
  area.select();
  let copied = false;
  try { copied = document.execCommand('copy'); } catch { /* the answer stays false */ }
  area.remove();
  before?.focus();
  return copied;
}
