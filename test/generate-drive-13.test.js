// Driving on a map from a code: its challenges, and a full world.

import { writeCode } from '../src/sim/mapcode.js';
import { checkMap } from './map-checks.js';

checkMap(writeCode({ version: 2, land: 'countryside', size: 'medium', roads: 'some', traffic: 'busy', hills: 'steep', rings: 'large', seed: 130457 }));
