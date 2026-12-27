// The language of this page. Call begin() before loading anything that shows words.

import * as enGB from 'blockly/msg/en-gb';
import { learn, speaker } from './sim/words.js';

/** Each language in its own words. Blockly has its own translations, except into Welsh. */
export const LANGUAGES = {
  en: { name: 'English', tag: 'en-GB' },
  cy: { name: 'Cymraeg', tag: 'cy', load: () => import('./lang/cy.js') },
  de: { name: 'Deutsch', tag: 'de', load: () => import('./lang/de.js'), blockly: () => import('blockly/msg/de') },
  es: { name: 'Español', tag: 'es', load: () => import('./lang/es.js'), blockly: () => import('blockly/msg/es') },
  fr: { name: 'Français', tag: 'fr', load: () => import('./lang/fr.js'), blockly: () => import('blockly/msg/fr') },
};

export let language = 'en';
/** What the blocks editor itself says. */
export let editorWords = enGB;
let say = speaker('en');

/** A phrase in the language of this page. */
export const t = (text, gaps) => say(text, gaps);

export async function begin(wanted) {
  const { load, blockly } = LANGUAGES[wanted];
  const [mine, theirs] = await Promise.all([load?.(), blockly?.()]);
  if (mine) learn(wanted, mine.default);
  language = wanted;
  editorWords = { ...enGB, ...theirs, ...mine?.blockly };
  say = speaker(wanted);
}

const ATTRIBUTES = ['aria-label', 'title', 'placeholder'];

/** Puts the words already on the page into its language. */
export function translatePage(page) {
  page.documentElement.lang = LANGUAGES[language].tag;
  page.title = t(page.title);
  const walker = page.createTreeWalker(page.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const text = node.data.trim();
    if (text) node.data = node.data.replace(text, () => t(text));
  }
  for (const name of ATTRIBUTES) {
    for (const el of page.querySelectorAll(`[${name}]`)) el.setAttribute(name, t(el.getAttribute(name)));
  }
}
