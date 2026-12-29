// Runs a shared world apart from the page, so that the world keeps its speed while the page is
// busy drawing or is behind another tab. See src/direct.js for the page's side.

import { Hub } from './hub.js';

const hub = new Hub((to, text, picture) => postMessage({ to, text, picture }));

onmessage = ({ data: { from, text, gone } }) => {
  if (gone) hub.gone(from);
  else hub.hear(from, text);
};
