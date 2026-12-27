// Driving on a map from a code with a single track road, gentle hills and a railway: its challenges, and a full world.

import { writeCode } from '../src/sim/mapcode.js';
import { checkMap } from './map-checks.js';

checkMap(writeCode({ version: 1, land: 'forest', size: 'medium', roads: 'many', traffic: 'busy', hills: 'gentle', railway: 'line', single: 'some', seed: 80457 }));
