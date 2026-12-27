// Driving on a map from a code with every kind of road, a river and a main line: its challenges, and a full world.

import { writeCode } from '../src/sim/mapcode.js';
import { checkMap } from './map-checks.js';

checkMap(writeCode({ version: 1, land: 'town', size: 'large', roads: 'many', traffic: 'busy', hills: 'steep', railway: 'line', water: 'river', rings: 'some', oneway: 'some', single: 'some', seed: 90457 }));
