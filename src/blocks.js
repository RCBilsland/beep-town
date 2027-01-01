// The blocks children can use, and the editor they appear in.

import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { PLACES as TOWN } from './sim/town.js';
import { MOST_GEARS } from './sim/gearbox.js';
import { LIGHTS } from './sim/lights.js';
import { SIGNS, WARNINGS } from './sim/signs.js';
import { SITUATIONS, INDICATE } from './sim/interpreter.js';
import { unitOf } from './sim/units.js';
import { editorWords, t } from './i18n.js';
import { mapFor } from './sim/maps.js';
import { WATCHED, HAPPENINGS } from './sim/events.js';
import { MOVE, SENSE, EVENT, TRAFFIC, TOWN_COLOUR, SIGN, ENGINE, VEHICLE, EMERGENCY, BLOCK_PICTURES, MENU_PICTURES, LOOK } from './look.js';

const NORMAL_SIZE = 0.75;

Blockly.setLocale(editorWords);

let metric = false;
/** Which unit the blocks use. Blocks made after this show it, so load the program again. */
export function setUnits(kmh) {
  metric = kmh;
  Blockly.Msg.LAB_UNIT = unitOf(kmh).name;
}
setUnits(false);

let arrows = true;
/** Whether the menu offers the arrows, which work only in the child's own world. Show the menu again after this. */
export function setArrows(on) { arrows = on; }

const PLACES = [['1st', '1'], ['2nd', '2'], ['3rd', '3']];
const NEAR = [['ahead of me', 'ahead'], ['behind me', 'behind'], ['coming towards me', 'oncoming']];
const STATES = [
  ['indicating left', 'left'], ['indicating right', 'right'], ['not indicating', 'none'], ['slowing down', 'slowing'], ['stopped', 'stopped'],
  ['flashing its lights', 'flashing'], ['an emergency vehicle', 'emergency'], ['a long vehicle', 'long'], ['there', 'there'],
];
const DESTINATIONS = Object.entries(TOWN).map(([id, { name }]) => [name, id]);
const SIDES = [['the left', 'left'], ['ahead', 'ahead'], ['the right', 'right']];

let roads = mapFor('town').streets.map(({ name }) => name).sort();
/** Which roads the blocks offer. Blocks in the menu that are already drawn keep the old ones, so show the menu again. */
export function setRoads(map) {
  roads = map.streets.map(({ name }) => name).sort();
}
/** A list of the roads on the map in use. A block made on another map keeps its road. */
class RoadField extends Blockly.FieldDropdown {
  constructor(value) {
    const other = [];                    // the road of a block made on another map
    super(() => [...new Set([...roads, ...other])].map((name) => [name, name]));
    this.other = other;
    if (value) this.setValue(value);
  }
  static fromJson({ value }) { return new this(value); }
  doClassValidation_(value) {
    if (typeof value === 'string' && value && !roads.includes(value)) {
      this.other[0] = value;
      this.getOptions(false);
    }
    return super.doClassValidation_(value);
  }
}
// each language defines the same blocks again, in the tests
Blockly.registry.register(Blockly.registry.Type.FIELD, 'field_road', RoadField, true);

/** Every block, in English. A phrase can be translated differently on one block: see sim/words.js. */
export const BLOCKS = [
  {
    type: 'car_start', message0: 'when the car starts %1 %2', colour: EVENT,
    args0: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }],
    tooltip: 'Runs once, when the car sets off.',
  },
  {
    type: 'car_tick', message0: 'again and again %1 %2', colour: EVENT,
    args0: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }],
    tooltip: 'Runs 20 times a second. Your car looks, decides and acts each time.',
  },
  {
    type: 'car_whenever', message0: 'whenever %1 %2 %3', colour: EVENT,
    args0: [
      { type: 'field_dropdown', name: 'WHEN', options: Object.entries(SITUATIONS).map(([id, [name]]) => [name, id]) },
      { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' },
    ],
    tooltip: 'Does this for as long as it is true, then goes back to normal driving. If two rules disagree, the higher one on the page wins.',
  },
  {
    type: 'car_when_vehicle', message0: 'when %1 %2 %3 %4', colour: EVENT,
    args0: [
      { type: 'field_dropdown', name: 'FROM', options: Object.entries(WATCHED).map(([id, [name]]) => [name, id]) },
      { type: 'field_dropdown', name: 'WHAT', options: Object.entries(HAPPENINGS).map(([id, [name]]) => [name, id]) },
      { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' },
    ],
    tooltip: 'Runs once, at that moment, or when the vehicle first comes into view already doing it. Left, right and across are seen only near a junction.',
  },
  {
    type: 'car_when_true', message0: 'when %1 becomes true %2 %3', colour: EVENT, inputsInline: true,
    args0: [{ type: 'input_value', name: 'TEST', check: 'Boolean' }, { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }],
    tooltip: 'Runs once, at the moment the answer changes to true.',
  },
  {
    type: 'car_after', message0: 'after %1 seconds %2 %3', colour: EVENT, inputsInline: true, previousStatement: null, nextStatement: null,
    args0: [{ type: 'input_value', name: 'SECONDS', check: 'Number' }, { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }],
    tooltip: 'Does this once, later. The blocks below it do not wait.',
  },
  {
    type: 'car_for', message0: 'for the next %1 seconds %2 %3', colour: EVENT, inputsInline: true, previousStatement: null, nextStatement: null,
    args0: [{ type: 'input_value', name: 'SECONDS', check: 'Number' }, { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }],
    tooltip: 'Does this for a while, then goes back to normal driving. "Whenever" rules still come first. The blocks below it do not wait.',
  },
  {
    type: 'car_that', message0: 'that vehicle : %1', colour: EVENT, output: 'Number',
    args0: [{ type: 'field_dropdown', name: 'WHAT', options: [['vehicle lengths away', 'lengths'], ['speed in %{BKY_LAB_UNIT}', 'mph'], ['seconds away', 'seconds']] }],
    tooltip: 'About the vehicle that caused this event. Seconds away is known only near a junction, for vehicles from the left, right or across.',
  },
  {
    type: 'car_that_is', message0: 'that vehicle is %1', colour: EVENT, output: 'Boolean',
    args0: [{ type: 'field_dropdown', name: 'STATE', options: STATES }],
    tooltip: 'About the vehicle that caused this event.',
  },
  {
    type: 'car_whenever_stopped', message0: 'whenever I last stopped at the %1 %2 %3', colour: EVENT,
    args0: [
      { type: 'field_dropdown', name: 'PLACE', options: DESTINATIONS },
      { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' },
    ],
    tooltip: 'Starts after a 2 second stop outside that place, and lasts until you stop at another.',
  },
  {
    type: 'car_whenever_address', message0: 'whenever I last stopped at number %1 %2 %3 %4', colour: EVENT,
    args0: [
      { type: 'field_number', name: 'NUMBER', value: 10, min: 1, precision: 1 }, { type: 'field_road', name: 'ROAD' },
      { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' },
    ],
    tooltip: 'Starts after a 2 second stop at that address, once you have headed for it, and lasts until you stop somewhere else.',
  },
  {
    type: 'car_speed', message0: 'drive at %1 %{BKY_LAB_UNIT}', colour: MOVE, inputsInline: true,
    args0: [{ type: 'input_value', name: 'MPH', check: 'Number' }],
    previousStatement: null, nextStatement: null,
    tooltip: 'Speeds up or slows down to this speed, up to your vehicle’s top speed.',
  },
  {
    type: 'car_brake', message0: 'brake', colour: MOVE, previousStatement: null, nextStatement: null,
    tooltip: 'Brakes hard until you choose a speed again.',
  },
  {
    type: 'car_steer', message0: 'steer %1', colour: MOVE, inputsInline: true,
    args0: [{ type: 'input_value', name: 'VALUE', check: 'Number' }],
    previousStatement: null, nextStatement: null,
    tooltip: '-100 is full left, 0 is straight ahead and 100 is full right.',
  },
  {
    type: 'car_follow', message0: 'follow the lane', colour: MOVE, previousStatement: null, nextStatement: null,
    tooltip: 'Steers for you. The same as: steer (direction to lane centre).',
  },
  {
    type: 'car_turn', message0: 'at the next junction %1', colour: MOVE, previousStatement: null, nextStatement: null,
    args0: [{ type: 'field_dropdown', name: 'WAY', options: [['turn left', 'left'], ['go straight on', 'straight'], ['turn right', 'right']] }],
    tooltip: 'Chooses the way to go, and indicates. If there is no such turn, the car goes straight on. Where the road ends, it takes the turn that does not cross the traffic.',
  },
  {
    type: 'car_exit', message0: 'at the roundabout take the %1 exit', colour: MOVE, previousStatement: null, nextStatement: null,
    args0: [{ type: 'field_dropdown', name: 'EXIT', options: [['1st', '1'], ['2nd', '2'], ['3rd', '3'], ['4th', '4']] }],
    tooltip: 'Count the exits the way the traffic goes round. The 1st is the first you reach. When four roads meet, the 2nd is straight on. The last one goes back the way you came.',
  },
  {
    type: 'car_say', message0: 'say %1', colour: MOVE, previousStatement: null, nextStatement: null,
    args0: [{ type: 'field_input', name: 'TEXT', text: 'Hello!' }],
    tooltip: 'Shows a speech bubble above your car.',
  },
  {
    type: 'car_ahead', message0: 'vehicle lengths to vehicle ahead', colour: SENSE, output: 'Number',
    tooltip: 'Radar: the gap to the next vehicle on the way you are going. One length is the length of a car. It is 8 when no vehicle is close.',
  },
  {
    type: 'car_to_crossing', message0: 'vehicle lengths to closed level crossing', colour: SENSE, output: 'Number',
    tooltip: 'The distance to where you should stop for the next level crossing, if it is closed. One length is the length of a car. It is 8 when none is close, or when it is open.',
  },
  {
    type: 'car_lane', message0: 'direction to lane centre', colour: SENSE, output: 'Number',
    tooltip: 'Camera: -100 means the lane centre is to the left, 0 straight ahead, 100 to the right.',
  },
  {
    type: 'car_mph', message0: 'my speed in %{BKY_LAB_UNIT}', colour: SENSE, output: 'Number',
    tooltip: 'How fast your car is going now.',
  },
  {
    type: 'car_top', message0: 'my top speed in %{BKY_LAB_UNIT}', colour: SENSE, output: 'Number',
    tooltip: 'The fastest your vehicle can go. It changes when you choose a different vehicle.',
  },
  {
    type: 'car_arrow', message0: 'the %1 arrow is pressed', colour: SENSE, output: 'Boolean',
    args0: [{ type: 'field_dropdown', name: 'ARROW', options: [['up', 'ArrowUp'], ['down', 'ArrowDown'], ['left', 'ArrowLeft'], ['right', 'ArrowRight']] }],
    tooltip: 'Lets you drive by hand, with the arrow keys or the arrows on the picture. Only for exploring your own world: challenges are off while you use it, and it does nothing in a shared world.',
  },
  {
    type: 'car_junction', message0: 'vehicle lengths to next junction', colour: TRAFFIC, output: 'Number',
    tooltip: 'The distance to where you should stop for the next junction or roundabout. It is 8 when none is close.',
  },
  {
    type: 'car_clear', message0: 'the way is clear', colour: TRAFFIC, output: 'Boolean',
    tooltip: 'True when nobody you must give way to is coming at the next junction or roundabout, and any traffic light is green.',
  },
  {
    type: 'car_roundabout', message0: 'the roundabout is next', colour: TRAFFIC, output: 'Boolean',
    tooltip: 'True when the next junction is the roundabout and it is within 8 vehicle lengths.',
  },
  {
    type: 'car_passed', message0: 'junctions passed', colour: TRAFFIC, output: 'Number',
    tooltip: 'How many junctions and roundabouts you have entered since the start. Use it to plan a route.',
  },
  {
    type: 'car_legal', message0: 'drive at the speed limit', colour: SIGN, previousStatement: null, nextStatement: null,
    tooltip: 'Reads the signs and drives at the speed limit, up to your vehicle’s top speed. Bends may need you to go slower.',
  },
  {
    type: 'car_limit', message0: 'speed limit %1 in %{BKY_LAB_UNIT}', colour: SIGN, output: 'Number',
    args0: [{ type: 'field_dropdown', name: 'WHERE', options: [['here', 'here'], ['on the next sign', 'next']] }],
    tooltip: 'A limit starts at its sign and lasts until the next one. If no new limit is in sight, the next sign gives the limit here.',
  },
  {
    type: 'car_warned', message0: 'the signs warn of %1', colour: SIGN, output: 'Boolean',
    args0: [{ type: 'field_dropdown', name: 'OF', options: Object.entries(WARNINGS).map(([id, name]) => [name, id]) }],
    tooltip: 'True from 4 vehicle lengths before the warning sign until you have passed what it warns of.',
  },
  {
    type: 'car_light', message0: 'the traffic light is %1', colour: SIGN, output: 'Boolean',
    args0: [{ type: 'field_dropdown', name: 'IS', options: Object.entries(LIGHTS).map(([id, name]) => [name, id]) }],
    tooltip: 'Looks at the light at the next junction, once it is within 8 vehicle lengths. False when there is none. Only green means go.',
  },
  // ---- advanced ----
  {
    type: 'car_light_seconds', message0: 'seconds until the light changes', colour: SIGN, output: 'Number',
    tooltip: 'At a green light, how long it stays green. Otherwise, how long until it is green. It is 30 when no light is near.',
  },
  {
    type: 'car_next_sign', message0: 'the next sign is %1', colour: SIGN, output: 'Boolean',
    args0: [{ type: 'field_dropdown', name: 'KIND', options: Object.entries(SIGNS).map(([id, name]) => [name, id]) }],
    tooltip: 'What the next road sign on your way says. False when there is none within 12 vehicle lengths.',
  },
  {
    type: 'car_to_sign', message0: 'vehicle lengths to the next sign', colour: SIGN, output: 'Number',
    tooltip: 'How far it is to the next road sign on your way. It is 12 when none is closer.',
  },
  {
    type: 'car_accelerator', message0: 'press accelerator %1 %%', colour: ENGINE, inputsInline: true,
    args0: [{ type: 'input_value', name: 'PRESS', check: 'Number' }],
    previousStatement: null, nextStatement: null,
    tooltip: '0 lets the car roll, 100 is full power. The speed is up to you. Takes your foot off the brake.',
  },
  {
    type: 'car_brake_pedal', message0: 'press brake %1 %%', colour: ENGINE, inputsInline: true,
    args0: [{ type: 'input_value', name: 'PRESS', check: 'Number' }],
    previousStatement: null, nextStatement: null,
    tooltip: '0 is no braking, 100 is as hard as possible. Takes your foot off the accelerator.',
  },
  {
    type: 'car_closing', message0: 'closing speed on vehicle ahead in %{BKY_LAB_UNIT}', colour: SENSE, output: 'Number',
    tooltip: 'How much faster you are going than the vehicle ahead. Below 0 means it is getting away. It is 0 when no vehicle is close.',
  },
  {
    type: 'car_slope', message0: 'steepness of the hill', colour: SENSE, output: 'Number',
    tooltip: 'How steep the road is under your car: 0 is flat, 25 is a steep climb and -25 is steeply downhill.',
  },
  {
    type: 'car_bend', message0: 'bend in the road ahead', colour: SENSE, output: 'Number',
    tooltip: 'The sharpest bend in the next few vehicle lengths: -100 is a tight left, 0 is straight and 100 is a tight right.',
  },
  {
    type: 'car_time', message0: 'seconds since the start', colour: SENSE, output: 'Number',
    tooltip: 'The time since you set off or restarted.',
  },
  {
    type: 'car_other', message0: '%1 vehicle from %2 : %3', colour: TRAFFIC, output: 'Number',
    args0: [
      { type: 'field_dropdown', name: 'N', options: PLACES },
      { type: 'field_dropdown', name: 'FROM', options: SIDES },
      { type: 'field_dropdown', name: 'WHAT', options: [['seconds away', 'seconds'], ['vehicle lengths away', 'lengths'], ['speed in %{BKY_LAB_UNIT}', 'mph']] },
    ],
    tooltip: 'A vehicle coming to the junction or roundabout you are near. It is 0 away while crossing. With nobody there, it is 10 seconds or 12 vehicle lengths away. A stopped vehicle is 10 seconds away.',
  },
  {
    type: 'car_other_signal', message0: '%1 vehicle from %2 is %3', colour: TRAFFIC, output: 'Boolean',
    args0: [
      { type: 'field_dropdown', name: 'N', options: PLACES },
      { type: 'field_dropdown', name: 'FROM', options: SIDES },
      { type: 'field_dropdown', name: 'WAY', options: STATES },
    ],
    tooltip: 'What a vehicle coming to the junction is doing. False when there is no such vehicle.',
  },
  {
    type: 'car_near', message0: 'vehicle %1 : %2', colour: VEHICLE, output: 'Number',
    args0: [
      { type: 'field_dropdown', name: 'FROM', options: NEAR },
      { type: 'field_dropdown', name: 'WHAT', options: [['vehicle lengths away', 'lengths'], ['speed in %{BKY_LAB_UNIT}', 'mph']] },
    ],
    tooltip: 'The nearest vehicle within 8 vehicle lengths in front of you in your lane, behind you, or on the other side of the road. With nobody there, it is 8 vehicle lengths away at 0 %{BKY_LAB_UNIT}.',
  },
  {
    type: 'car_near_is', message0: 'vehicle %1 is %2', colour: VEHICLE, output: 'Boolean',
    args0: [
      { type: 'field_dropdown', name: 'FROM', options: NEAR },
      { type: 'field_dropdown', name: 'STATE', options: STATES },
    ],
    tooltip: 'What a vehicle near you is doing, or what it is. False when there is no such vehicle.',
  },
  {
    type: 'car_flashing', message0: 'vehicle lengths to nearest flashing lights', colour: VEHICLE, output: 'Number',
    tooltip: 'How far away the nearest emergency vehicle with its lights flashing is, in any direction. It is 12 when there are none closer.',
  },
  {
    type: 'car_pull_over', message0: 'pull over and stop', colour: MOVE, previousStatement: null, nextStatement: null,
    tooltip: 'Slows down, moves to the edge of the road and stops, so that others can pass. If there is no room yet, it drives on carefully until there is. Use it on its own, without “follow the lane” after it.',
  },
  {
    type: 'car_keep', message0: 'follow the lane, keeping %1', colour: MOVE, previousStatement: null, nextStatement: null,
    args0: [{ type: 'field_dropdown', name: 'SIDE', options: [['left', 'left'], ['to the middle', 'middle'], ['right', 'right']] }],
    tooltip: 'The side by the edge of the road makes room for others. The side by the centre line passes vehicles that have pulled over, and crosses the line slightly, so look out for oncoming traffic.',
  },
  {
    type: 'car_room', message0: 'there is room to pull over', colour: SENSE, output: 'Boolean',
    tooltip: 'True where there is space at the side: not by junctions or on bends, bridges, one way roads or in tunnels.',
  },
  {
    type: 'car_head', message0: 'head for the %1', colour: TOWN_COLOUR, previousStatement: null, nextStatement: null,
    args0: [{ type: 'field_dropdown', name: 'PLACE', options: DESTINATIONS }],
    tooltip: 'Makes this place your destination and chooses the turn or exit for you at every junction. You still have to steer, set the speed, give way and stop.',
  },
  {
    type: 'car_head_address', message0: 'head for number %1 %2', colour: TOWN_COLOUR, inputsInline: true, previousStatement: null, nextStatement: null,
    args0: [{ type: 'input_value', name: 'NUMBER', check: 'Number' }, { type: 'field_road', name: 'ROAD' }],
    tooltip: 'Makes this address your destination and chooses the way there. Every part of a road has a number, even without a building: click the map to see the address of any spot.',
  },
  {
    type: 'car_on_road', message0: 'I am on %1', colour: TOWN_COLOUR, output: 'Boolean',
    args0: [{ type: 'field_road', name: 'ROAD' }],
    tooltip: 'True while your car is on this road. It is false on a roundabout.',
  },
  {
    type: 'car_to_place', message0: 'vehicle lengths to my destination', colour: TOWN_COLOUR, output: 'Number',
    tooltip: 'How far you still have to drive, along the roads. It is 0 just after you reach the place, and 100 when you have not chosen one.',
  },
  {
    type: 'car_last_stop', message0: 'my last stop was the %1', colour: TOWN_COLOUR, output: 'Boolean',
    args0: [{ type: 'field_dropdown', name: 'PLACE', options: DESTINATIONS }],
    tooltip: 'A stop counts once you have stood still outside a place for 2 seconds. Use this to decide where to go next.',
  },
  {
    type: 'car_last_address', message0: 'my last stop was number %1 %2', colour: TOWN_COLOUR, output: 'Boolean',
    args0: [{ type: 'field_number', name: 'NUMBER', value: 10, min: 1, precision: 1 }, { type: 'field_road', name: 'ROAD' }],
    tooltip: 'A stop counts once you have headed for that address and stood still there for 2 seconds. Use this to decide where to deliver next.',
  },
  {
    type: 'car_called', message0: 'I have been called to an emergency', colour: EMERGENCY, output: 'Boolean',
    tooltip: 'Calls come to the police car, police tractor, ambulance and fire engine when Emergencies is ticked. To answer one, stop beside the warning sign for 3 seconds with your lights flashing.',
  },
  {
    type: 'car_to_emergency', message0: 'vehicle lengths to the emergency', colour: EMERGENCY, output: 'Number',
    tooltip: 'How far you still have to drive, along the roads. It is 0 beside the warning sign, and 100 when you have not been called.',
  },
  {
    type: 'car_advice', message0: 'the way to the emergency is %1', colour: EMERGENCY, output: 'Boolean',
    args0: [{ type: 'field_dropdown', name: 'WAY', options: [
      ['left', 'left'], ['straight on', 'straight'], ['right', 'right'],
      ['the 1st exit', 'exit1'], ['the 2nd exit', 'exit2'], ['the 3rd exit', 'exit3'], ['the 4th exit', 'exit4'],
    ] }],
    tooltip: 'What to do at the next junction or roundabout. Always false when you have not been called.',
  },
  {
    type: 'car_go_to', message0: 'choose the way to the emergency', colour: EMERGENCY, previousStatement: null, nextStatement: null,
    tooltip: 'Chooses the turn or exit for you at every junction. You still have to steer, set the speed, give way and stop. It does nothing when you have not been called.',
  },
  {
    type: 'car_lights', message0: 'flashing lights %1', colour: EMERGENCY, previousStatement: null, nextStatement: null,
    args0: [{ type: 'field_dropdown', name: 'ON', options: [['on', 'on'], ['off', 'off']] }],
    tooltip: 'Only the police car, police tractor, ambulance and fire engine have flashing lights. They stay on until you switch them off.',
  },
  {
    type: 'car_gear', message0: 'select %1', colour: ENGINE, previousStatement: null, nextStatement: null,
    args0: [{ type: 'field_dropdown', name: 'GEAR', options: [...Array.from({ length: MOST_GEARS }, (_, i) => [`gear ${i + 1}`, String(i + 1)]), ['automatic gears', 'auto']] }],
    tooltip: 'Choosing a gear turns on manual gears. A low gear pulls hard but cannot go fast. A high gear at a low speed hardly pulls. Without gear blocks, your car changes gear by itself.',
  },
  {
    type: 'car_shift', message0: 'change %1 a gear', colour: ENGINE, previousStatement: null, nextStatement: null,
    args0: [{ type: 'field_dropdown', name: 'WAY', options: [['up', 'up'], ['down', 'down']] }],
    tooltip: 'Turns on manual gears. Each change takes a moment, when the engine cannot pull.',
  },
  {
    type: 'car_my_gear', message0: 'my gear', colour: ENGINE, output: 'Number',
    tooltip: 'The gear your car is in, from 1.',
  },
  {
    type: 'car_revs', message0: 'my engine revs', colour: ENGINE, output: 'Number',
    tooltip: 'How fast your engine is turning, in revs a minute. The rev counter round the speedometer shows it.',
  },
  {
    type: 'car_red', message0: 'my highest revs', colour: ENGINE, output: 'Number',
    tooltip: 'The fastest your engine can turn. It depends on your vehicle.',
  },
  {
    type: 'car_indicate', message0: '%1', colour: MOVE, previousStatement: null, nextStatement: null,
    args0: [{ type: 'field_dropdown', name: 'WAY', options: Object.entries(INDICATE).map(([id, name]) => [name, id]) }],
    tooltip: 'Lasts until you change it. Other drivers may believe it, so make it match where you are going. Without this block, your car indicates automatically.',
  },
  {
    type: 'car_way', message0: 'at the next junction I can %1', colour: TRAFFIC, output: 'Boolean',
    args0: [{ type: 'field_dropdown', name: 'WAY', options: [['turn left', 'left'], ['go straight on', 'straight'], ['turn right', 'right']] }],
    tooltip: 'True when the next junction is within 8 vehicle lengths and has that way.',
  },
  {
    type: 'math_choose', message0: '%1 of %2 and %3', inputsInline: true, output: 'Number', style: 'math_blocks',
    args0: [
      { type: 'field_dropdown', name: 'OP', options: [['smaller', 'MIN'], ['larger', 'MAX']] },
      { type: 'input_value', name: 'A', check: 'Number' },
      { type: 'input_value', name: 'B', check: 'Number' },
    ],
    tooltip: 'Gives back one of the two numbers. Useful for setting a limit.',
  },
];

const translated = ({ type, message0, tooltip, args0, ...rest }) => {
  const say = (text) => t(`${text}|${type}`);
  return {
    ...rest, type, message0: say(message0), tooltip: say(tooltip),
    ...(BLOCK_PICTURES[type] && { extensions: ['picture'] }),
    ...(args0 && { args0: args0.map((a) => ({ ...a, ...(a.options && { options: a.options.map(([label, id]) => [say(label), id]) }), ...(a.text && { text: say(a.text) }) })) }),
  };
};
Blockly.defineBlocksWithJsonArray(BLOCKS.map(translated));

const num = (n) => ({ shadow: { type: 'math_number', fields: { NUM: n } } });

const more = (advanced, ...blocks) => (advanced ? blocks : []);
/** The "whenever" blocks are only in the Rules menu, once each: children choose the situation from the list on the block. */
const WHENEVER = [
  { kind: 'block', type: 'car_whenever' },
  { kind: 'block', type: 'car_whenever_stopped' },
  { kind: 'block', type: 'car_whenever_address' },
];

/** Only rules and actions: the car follows its lane by itself. */
const SIMPLE = {
  kind: 'categoryToolbox',
  contents: [
    { kind: 'category', name: 'Rules', colour: EVENT, contents: [
      { kind: 'block', type: 'car_start' },
      ...WHENEVER,
    ] },
    { kind: 'category', name: 'Drive', colour: MOVE, contents: [
      { kind: 'block', type: 'car_speed', inputs: { MPH: num(20) } },
      { kind: 'block', type: 'car_brake' },
      { kind: 'block', type: 'car_turn' },
      { kind: 'block', type: 'car_exit', fields: { EXIT: '2' } },
      { kind: 'block', type: 'car_pull_over' },
      { kind: 'block', type: 'car_say' },
    ] },
    { kind: 'category', name: 'Places', colour: TOWN_COLOUR, contents: [
      { kind: 'block', type: 'car_head', fields: { PLACE: 'school' } },
      { kind: 'block', type: 'car_head_address', inputs: { NUMBER: num(10) } },
    ] },
    { kind: 'category', name: 'Signs', colour: SIGN, contents: [
      { kind: 'block', type: 'car_legal' },
    ] },
  ],
};

const inUnits = (menu) => (metric ? JSON.parse(JSON.stringify(menu), (_, v) => (v?.type === 'car_speed' ? { ...v, inputs: { MPH: num(30) } } : v)) : menu);
const inLanguage = (menu) => ({ ...menu, contents: menu.contents.map((c) => ({ ...c, name: t(c.name), icon: MENU_PICTURES[c.name] })) });
/** Lines in the menu, before the world around the car and before thinking. Simple has too few menus to need them. */
const LINE_BEFORE = ['Junctions', 'Decide'];
const inGroups = (menu, english) => ({ ...menu, contents: menu.contents.flatMap((c, i) => (LINE_BEFORE.includes(english.contents[i].name) ? [{ kind: 'sep' }, c] : [c])) });
const toolbox = (level) => {
  const english = englishToolbox(level);
  return inGroups(inLanguage(inUnits(english)), english);
};
/** The menu of blocks, before it is translated. */
export const englishToolbox = (level) => (level === 'simple' ? SIMPLE : fullToolbox(level === 'advanced'));
/** The same menus in the same order at both levels: driving the car, then the world around it, then thinking. Advanced adds to them. */
const fullToolbox = (advanced) => ({
  kind: 'categoryToolbox',
  contents: [
    { kind: 'category', name: 'Rules', colour: EVENT, contents: [
      { kind: 'block', type: 'car_start' },
      { kind: 'block', type: 'car_tick' },
      ...WHENEVER,
      ...more(advanced,
        { kind: 'block', type: 'car_when_vehicle' },
        { kind: 'block', type: 'car_when_true' },
        { kind: 'block', type: 'car_that' },
        { kind: 'block', type: 'car_that_is' },
        { kind: 'block', type: 'car_for', inputs: { SECONDS: num(2) } },
        { kind: 'block', type: 'car_after', inputs: { SECONDS: num(2) } }),
    ] },
    { kind: 'category', name: 'Drive', colour: MOVE, contents: [
      { kind: 'block', type: 'car_speed', inputs: { MPH: num(20) } },
      { kind: 'block', type: 'car_brake' },
      { kind: 'block', type: 'car_follow' },
      { kind: 'block', type: 'car_steer', inputs: { VALUE: num(0) } },
      { kind: 'block', type: 'car_turn' },
      { kind: 'block', type: 'car_exit', fields: { EXIT: '2' } },
      { kind: 'block', type: 'car_say' },
      ...more(advanced,
        { kind: 'block', type: 'car_pull_over' },
        { kind: 'block', type: 'car_keep' },
        { kind: 'block', type: 'car_indicate' }),
    ] },
    ...more(advanced, { kind: 'category', name: 'Engine', colour: ENGINE, contents: [
      { kind: 'block', type: 'car_accelerator', inputs: { PRESS: num(50) } },
      { kind: 'block', type: 'car_brake_pedal', inputs: { PRESS: num(50) } },
      { kind: 'block', type: 'car_gear' },
      { kind: 'block', type: 'car_shift' },
      { kind: 'block', type: 'car_my_gear' },
      { kind: 'block', type: 'car_revs' },
      { kind: 'block', type: 'car_red' },
    ] }),
    { kind: 'category', name: 'Sense', colour: SENSE, contents: [
      { kind: 'block', type: 'car_ahead' },
      { kind: 'block', type: 'car_to_crossing' },
      { kind: 'block', type: 'car_lane' },
      { kind: 'block', type: 'car_mph' },
      { kind: 'block', type: 'car_top' },
      ...(arrows ? [{ kind: 'block', type: 'car_arrow' }] : []),
      ...more(advanced,
        { kind: 'block', type: 'car_closing' },
        { kind: 'block', type: 'car_bend' },
        { kind: 'block', type: 'car_slope' },
        { kind: 'block', type: 'car_room' },
        { kind: 'block', type: 'car_time' }),
    ] },
    { kind: 'category', name: 'Junctions', colour: TRAFFIC, contents: [
      { kind: 'block', type: 'car_junction' },
      { kind: 'block', type: 'car_clear' },
      { kind: 'block', type: 'car_roundabout' },
      { kind: 'block', type: 'car_passed' },
      ...more(advanced,
        { kind: 'block', type: 'car_way' },
        { kind: 'block', type: 'car_other', fields: { FROM: 'right' } },
        { kind: 'block', type: 'car_other', fields: { FROM: 'right', WHAT: 'lengths' } },
        { kind: 'block', type: 'car_other_signal', fields: { FROM: 'right' } }),
    ] },
    { kind: 'category', name: 'Places', colour: TOWN_COLOUR, contents: [
      { kind: 'block', type: 'car_head', fields: { PLACE: 'school' } },
      { kind: 'block', type: 'car_head_address', inputs: { NUMBER: num(10) } },
      { kind: 'block', type: 'car_to_place' },
      { kind: 'block', type: 'car_on_road' },
      { kind: 'block', type: 'car_last_stop' },
      { kind: 'block', type: 'car_last_address' },
    ] },
    { kind: 'category', name: 'Signs', colour: SIGN, contents: [
      { kind: 'block', type: 'car_legal' },
      { kind: 'block', type: 'car_limit' },
      { kind: 'block', type: 'car_warned' },
      { kind: 'block', type: 'car_light' },
      ...more(advanced,
        { kind: 'block', type: 'car_light_seconds' },
        { kind: 'block', type: 'car_limit', fields: { WHERE: 'next' } },
        { kind: 'block', type: 'car_next_sign' },
        { kind: 'block', type: 'car_to_sign' }),
    ] },
    ...more(advanced, { kind: 'category', name: 'Vehicles', colour: VEHICLE, contents: [
      { kind: 'block', type: 'car_near_is' },
      { kind: 'block', type: 'car_near_is', fields: { FROM: 'behind', STATE: 'flashing' } },
      { kind: 'block', type: 'car_near', fields: { FROM: 'behind' } },
      { kind: 'block', type: 'car_near', fields: { FROM: 'oncoming', WHAT: 'mph' } },
      { kind: 'block', type: 'car_flashing' },
    ] }),
    ...more(advanced, { kind: 'category', name: 'Emergencies', colour: EMERGENCY, contents: [
      { kind: 'block', type: 'car_called' },
      { kind: 'block', type: 'car_to_emergency' },
      { kind: 'block', type: 'car_advice' },
      { kind: 'block', type: 'car_go_to' },
      { kind: 'block', type: 'car_lights' },
    ] }),
    { kind: 'category', name: 'Decide', categorystyle: 'logic_category', contents: [
      { kind: 'block', type: 'controls_if' },
      { kind: 'block', type: 'controls_if', extraState: { hasElse: true } },
      { kind: 'block', type: 'logic_compare', fields: { OP: 'LT' }, inputs: { A: num(0), B: num(2) } },
      { kind: 'block', type: 'logic_operation' },
      { kind: 'block', type: 'logic_negate' },
      ...more(advanced, { kind: 'block', type: 'logic_boolean' }),
    ] },
    { kind: 'category', name: 'Numbers', categorystyle: 'math_category', contents: [
      { kind: 'block', type: 'math_number', fields: { NUM: 10 } },
      { kind: 'block', type: 'math_arithmetic', fields: { OP: 'MULTIPLY' }, inputs: { A: num(1), B: num(1) } },
      ...more(advanced, { kind: 'block', type: 'math_choose', inputs: { A: num(0), B: num(100) } }),
    ] },
    ...more(advanced, { kind: 'category', name: 'Memory', categorystyle: 'variable_category', custom: 'VARIABLE' }),
    ...more(advanced, { kind: 'category', name: 'Functions', categorystyle: 'procedure_category', custom: 'PROCEDURE' }),
  ],
});

/** level: 'simple', 'starter' or 'advanced'. */
export function showLevel(workspace, level) {
  workspace.updateToolbox(toolbox(level));
  Blockly.svgResize(workspace);         // the menu may now be wider
}

// Power has no place here, so offer only the four basic sums.
Blockly.Blocks.math_arithmetic = {
  init() {
    this.jsonInit({
      type: 'math_arithmetic', message0: '%1 %2 %3', inputsInline: true, output: 'Number', style: 'math_blocks',
      args0: [
        { type: 'input_value', name: 'A', check: 'Number' },
        { type: 'field_dropdown', name: 'OP', options: [['+', 'ADD'], ['−', 'MINUS'], ['×', 'MULTIPLY'], ['÷', 'DIVIDE']] },
        { type: 'input_value', name: 'B', check: 'Number' },
      ],
    });
  },
};

// Functions are Blockly's own, and are saved as it saves them. Some give back a value.
const madeSimpler = Symbol.for('beep-town');   // each language defines the same blocks again, in the tests
const change = (type, changes) => {
  const original = Blockly.Blocks[type][madeSimpler] ?? Blockly.Blocks[type];
  Blockly.Blocks[type] = { ...original, [madeSimpler]: original, ...changes(original) };
};
const MAKERS = {
  procedures_defnoreturn: t('Give these blocks a name. Then use the block with that name wherever you want them to run.'),
  procedures_defreturn: t('Give this a name, and what to work out. Then use the block with that name wherever you want the result.'),
};
for (const [type, tooltip] of Object.entries(MAKERS)) {
  change(type, (original) => ({
    init() {
      original.init.call(this);
      this.setCommentText(null);
      this.setHelpUrl('');
      this.setTooltip(tooltip);
    },
  }));
}
change('procedures_ifreturn', (original) => ({
  init() {
    original.init.call(this);
    this.setHelpUrl('');
    this.setTooltip(t('Put this inside a function. If it is true, the function stops there and gives back the value, if it has one.'));
  },
}));
// Each input of a function has a number in it until something else is put there, as in the other blocks.
const withNumbers = (original) => ({
  setProcedureParameters_(names, ids) {
    const old = [...this.arguments_];
    if (names.join('\n') === old.join('\n')) return void original.setProcedureParameters_.call(this, names, ids);
    const numbers = old.map((_, i) => {
      const { connection } = this.getInput(`ARG${i}`);
      const number = connection.getShadowState(true);
      connection.setShadowState(null);   // Blockly looks after the other blocks, but would lose this or leave it in the wrong place
      return number;
    });
    this.numbers = { ...this.numbers, ...Object.fromEntries(old.map((name, i) => [name, numbers[i]])) };   // in case an input comes back
    original.setProcedureParameters_.call(this, names, ids);
    names.forEach((name, i) => {
      const renamed = names.length === old.length && !old.includes(name);
      this.getInput(`ARG${i}`).connection.setShadowState((renamed ? numbers[i] : this.numbers[name]) ?? num(0).shadow);
    });
  },
});
const USERS = ['procedures_callnoreturn', 'procedures_callreturn'];
for (const type of USERS) change(type, withNumbers);
/** What is in the Functions menu: the blocks that make one, and one to stop it early, then for each one made, a block that uses it and its inputs. */
export const functionMenu = (workspace) => Blockly.Procedures.flyoutCategory(workspace).flatMap((item) => {
  if (Object.hasOwn(MAKERS, item.type) || item.type === 'procedures_ifreturn') return [item];
  if (!USERS.includes(item.type)) return [];
  const inputs = Blockly.Procedures.getDefinition(item.extraState.name, workspace).getVarModels();
  return [item, ...inputs.map((v) => ({ kind: 'block', type: 'variables_get', fields: { VAR: { id: v.getId() } } }))];
});

/** Until the next picture is drawn, which is when Blockly records what has changed. */
const nextDraw = () => new Promise((ready) => {
  const then = () => setTimeout(ready, 0);
  if (globalThis.requestAnimationFrame) requestAnimationFrame(then); else then();
});

/**
 * Makes undo and redo wait until the last change is recorded. Without this, a quick undo after deleting a function
 * brings back only the function, as Blockly deletes the blocks that use it one draw later.
 */
export function steadyUndo(workspace) {
  const undo = workspace.undo.bind(workspace);
  workspace.undo = async (redo) => {
    await nextDraw();                    // what the child changed
    await nextDraw();                    // what Blockly changed because of it
    undo(redo);
  };
}

export function createEditor(element, level) {
  const workspace = Blockly.inject(element, {
    toolbox: toolbox(level),
    media: './blockly-media/',          // served with the page, never from another site
    ...LOOK,
    sounds: false,
    trashcan: true,
    zoom: { controls: true, wheel: false, pinch: true, startScale: NORMAL_SIZE, minScale: 0.4, maxScale: 1.5 },
    move: { scrollbars: true, drag: true, wheel: true },
  });
  workspace.registerToolboxCategoryCallback('PROCEDURE', functionMenu);
  steadyUndo(workspace);
  return workspace;
}

export const save = (workspace) => Blockly.serialization.workspaces.save(workspace);

/** Whether every block in a saved program is one that can be opened. Blockly stops part of the way through one that is not. */
export function canOpen(state) {
  const trial = new Blockly.Workspace();
  Blockly.Events.disable();
  try {
    Blockly.serialization.workspaces.load(state, trial);
    return true;
  } catch {
    return false;
  } finally {
    trial.dispose();
    Blockly.Events.enable();
  }
}

/** Opens a program in place of another. Undo does not go back to the other one, which is saved by itself. */
export function load(workspace, state) {
  reload(workspace, state);
  Blockly.renderManagement.finishQueuedRenders().then(() => {   // sizes are known only once drawn
    spread(workspace);
    showAll(workspace);
  });
}

/** Opens the same program with other units. This cannot be undone, or the old numbers would come back with the new unit. */
export function reload(workspace, state) {
  Blockly.Events.disable();
  try {
    Blockly.serialization.workspaces.load(state, workspace);
  } finally {
    Blockly.Events.enable();
  }
  workspace.clearUndo();
}

const GAP = 16;
/** Moves blocks down if they would touch the ones above, as in a program from before blocks had pictures and humps. */
function spread(workspace) {
  const placed = [];
  Blockly.Events.disable();              // it is not something to undo
  try {
    for (const block of workspace.getTopBlocks(true)) {
      const { top, bottom, left, right } = block.getBoundingRectangle();
      let down = 0;
      const hit = () => placed.find((other) => left < other.right && right > other.left && top + down < other.bottom + GAP && bottom + down > other.top);
      for (let other = hit(); other; other = hit()) down = Math.ceil(other.bottom + GAP - top);
      if (down) block.moveBy(0, down);
      placed.push({ left, right, top: top + down, bottom: bottom + down });
    }
  } finally {
    Blockly.Events.enable();
  }
}

/** Shows the whole program, smaller than normal only if it would not fit. */
function showAll(workspace) {
  workspace.setScale(NORMAL_SIZE);
  const { contentWidth, contentHeight, viewWidth, viewHeight } = workspace.getMetrics();
  if (contentWidth > viewWidth || contentHeight > viewHeight) workspace.zoomToFit();
  else workspace.scrollCenter();
}

let lit = [];
/** Makes the blocks that ran in the latest decision glow. */
export function light(workspace, ids) {
  if (ids.join() === lit.join()) return;
  for (const id of lit) workspace.getBlockById(id)?.getSvgRoot().classList.remove('running');
  for (const id of ids) workspace.getBlockById(id)?.getSvgRoot().classList.add('running');
  lit = [...ids];
}

export const resize = (workspace) => Blockly.svgResize(workspace);
