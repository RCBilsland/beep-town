// Every language at once, for the computer that runs the shared worlds.

import { learn } from '../sim/words.js';
import cy from './cy.js';
import de from './de.js';
import es from './es.js';
import fr from './fr.js';

for (const [language, phrases] of Object.entries({ cy, de, es, fr })) learn(language, phrases);
