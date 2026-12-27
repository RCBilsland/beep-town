// The words people read. The code is written in English, and each language is a list of phrases
// from the English, in src/lang. No browser code here: the simulation explains itself with this
// too, and in a shared world each car's explanations are in its own programmer's language.
//
// A phrase can have {gaps}. One that needs different translations in different places ends in
// |where, which is never shown: "left|car_keep" is looked up first, and then plain "left".

const known = new Map();                 // language: its phrases

/** Makes a language available. */
export const learn = (language, phrases) => known.set(language, phrases);

/** Marks a phrase that is translated later, where it is used, so that the tests can find it. */
export const p = (text) => text;

export const plain = (text) => text.split('|')[0];
export const translation = (phrases, text) => phrases?.[text] ?? phrases?.[plain(text)];

/** A function that says a phrase in one language, or in English if there is no translation. */
export function speaker(language) {
  const phrases = known.get(language);
  return (text, gaps = {}) => (translation(phrases, text) ?? plain(text))
    .replace(/\{(\w+)\}/g, (all, name) => (Object.hasOwn(gaps, name) ? gaps[name] : all));
}
