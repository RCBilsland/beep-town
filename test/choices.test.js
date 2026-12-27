import test from 'node:test';
import assert from 'node:assert/strict';
import { VEHICLES } from '../src/sim/vehicles.js';

test('there are 20 vehicles, and no karts', () => {
  assert.equal(Object.keys(VEHICLES).length, 20);
  assert.ok(!Object.keys(VEHICLES).some((id) => id.startsWith('kart')));
});

test('the single seaters are the tractors, the loader and the racing cars', () => {
  assert.deepEqual(Object.keys(VEHICLES).filter((id) => VEHICLES[id].single), ['tractor', 'tractor-police', 'tractor-shovel', 'race', 'race-future']);
});
