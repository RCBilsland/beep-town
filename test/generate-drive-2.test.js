// Driving on a map from a code: its challenges, and a full world.

import { writeCode } from '../src/sim/mapcode.js';
import { checkMap } from './map-checks.js';

checkMap(writeCode({ version: 1, land: 'city', size: 'medium', roads: 'many', traffic: 'busy', seed: 20457 }));
