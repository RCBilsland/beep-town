// Driving on a map from a code: its challenges, and a full world.

import { writeCode } from '../src/sim/mapcode.js';
import { checkMap } from './map-checks.js';

checkMap(writeCode({ version: 1, land: 'city', size: 'xlarge', roads: 'some', traffic: 'busy', water: 'sea', hills: 'gentle', single: 'some', seed: 120457 }));
