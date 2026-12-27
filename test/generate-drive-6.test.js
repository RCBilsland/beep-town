// Driving on a map from a code with a railway and water: its challenges, and a full world.

import { writeCode } from '../src/sim/mapcode.js';
import { checkMap } from './map-checks.js';

checkMap(writeCode({ version: 1, land: 'town', size: 'small', roads: 'few', traffic: 'busy', railway: 'loop', water: 'sea', seed: 60457 }));
