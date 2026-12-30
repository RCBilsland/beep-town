// Driving on a map from a code: its challenges, and a full world.

import { writeCode } from '../src/sim/mapcode.js';
import { checkMap } from './map-checks.js';

checkMap(writeCode({ version: 2, land: 'town', size: 'large', roads: 'many', traffic: 'busy', railway: 'line', water: 'river', rings: 'large', seed: 140457 }));
