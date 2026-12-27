// Driving on a map from a code with a railway and water: its challenges, and a full world.

import { writeCode } from '../src/sim/mapcode.js';
import { checkMap } from './map-checks.js';

checkMap(writeCode({ version: 1, land: 'forest', size: 'medium', roads: 'some', traffic: 'busy', railway: 'both', water: 'lake', seed: 50457 }));
