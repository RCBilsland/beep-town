// Driving on a map from a code: its challenges, and a full world.

import { writeCode } from '../src/sim/mapcode.js';
import { checkMap } from './map-checks.js';

checkMap(writeCode({ version: 2, land: 'forest', size: 'medium', roads: 'many', traffic: 'busy', water: 'sea', rings: 'some', single: 'some', seed: 160457 }));
