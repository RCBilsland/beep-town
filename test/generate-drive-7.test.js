// Driving on a map from a code with a roundabout, steep hills and a one way road: its challenges, and a full world.

import { writeCode } from '../src/sim/mapcode.js';
import { checkMap } from './map-checks.js';

checkMap(writeCode({ version: 1, land: 'countryside', size: 'medium', roads: 'some', traffic: 'busy', hills: 'steep', rings: 'some', oneway: 'some', seed: 70457 }));
