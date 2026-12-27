// Driving on a map from a code with a railway and water: its challenges, and a full world.

import { writeCode } from '../src/sim/mapcode.js';
import { checkMap } from './map-checks.js';

checkMap(writeCode({ version: 1, land: 'city', size: 'large', roads: 'many', traffic: 'busy', railway: 'line', water: 'river', seed: 40457 }));
