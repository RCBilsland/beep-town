// Driving on a map from a code: its challenges, and a full world.

import { writeCode } from '../src/sim/mapcode.js';
import { checkMap } from './map-checks.js';

checkMap(writeCode({ version: 1, land: 'countryside', size: 'small', roads: 'few', traffic: 'busy', seed: 10457 }));
