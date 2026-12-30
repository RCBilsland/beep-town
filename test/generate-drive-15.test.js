// Driving on a map from a code: its challenges, and a full world.

import { writeCode } from '../src/sim/mapcode.js';
import { checkMap } from './map-checks.js';

checkMap(writeCode({ version: 2, land: 'desert', size: 'xlarge', roads: 'some', traffic: 'busy', railway: 'loop', rings: 'large', oneway: 'some', seed: 150457 }));
