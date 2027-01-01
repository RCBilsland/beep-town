// How the blocks look: their shape, lettering, colours and pictures, and the menu of picture buttons beside them.
// What the blocks do is in blocks.js. Nothing here is saved with a program.

import * as Blockly from 'blockly/core';

export const MOVE = '#c4421f';
export const SENSE = '#1c7c8c';
export const EVENT = '#8a5a00';
export const TRAFFIC = '#7a3e9d';
export const TOWN_COLOUR = '#a03a6b';
export const SIGN = '#2c7548';
export const ENGINE = '#56606e';
export const VEHICLE = '#5f6b1f';
export const EMERGENCY = '#2b4fb0';
const LOGIC = '#3d6a96';
const MATHS = '#5a5fae';
const MEMORY = '#965072';
const FUNCTION = '#0b6b57';

/** White pictures, 48 by 48. C stands for the colour behind them. */
const line = (d, width = 5) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const solid = (d) => `<path d="${d}" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>`;
const PICTURES = {
  flag: line('M12 6V43') + solid('M14 8H40L34 17L40 26H14Z'),
  loop: line('M39 20A16 16 0 1 0 40 28') + solid('M42 9V22H29Z'),
  eye: solid('M4 24Q24 -2 44 24Q24 50 4 24Z') + '<circle cx="24" cy="24" r="8" fill="C"/>',
  bolt: solid('M28 4L10 27H22L19 44L38 20H26Z'),
  clock: '<circle cx="24" cy="24" r="19" fill="#fff"/><path d="M24 13V25L32 30" fill="none" stroke="C" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
  wheel: '<circle cx="24" cy="24" r="17" fill="none" stroke="#fff" stroke-width="6"/>' + line('M9 22H39M24 24V39') + '<circle cx="24" cy="24" r="6" fill="#fff"/>',
  speed: line('M8 37A19 19 0 1 1 40 37', 6) + line('M24 28L33 17') + '<circle cx="24" cy="28" r="5" fill="#fff"/>',
  stop: solid('M16 5H32L43 16V32L32 43H16L5 32V16Z') + '<path d="M14 24H34" stroke="C" stroke-width="7" stroke-linecap="round"/>',
  lane: line('M13 6L6 42M35 6L42 42') + line('M24 7V13M24 21V28M24 36V42'),
  turn: line('M10 42V24Q10 17 17 17H32', 7) + solid('M30 6L43 17L30 28Z'),
  roundabout: line('M37 32A15 15 0 1 1 38 18', 6) + solid('M44 9V24H30Z'),
  speech: solid('M9 7H39Q43 7 43 11V29Q43 33 39 33H24L13 43V33H9Q5 33 5 29V11Q5 7 9 7Z') + '<path d="M14 16H34M14 24H27" stroke="C" stroke-width="4" stroke-linecap="round"/>',
  pedal: solid('M15 5H33V31H15Z') + line('M24 32V43M14 43H34') + '<path d="M20 12H28M20 18H28M20 24H28" stroke="C" stroke-width="3" stroke-linecap="round"/>',
  parking: solid('M10 5H38Q43 5 43 10V38Q43 43 38 43H10Q5 43 5 38V10Q5 5 10 5Z') + '<path d="M18 37V12H26A7 7 0 0 1 26 27H18" fill="none" stroke="C" stroke-width="6"/>',
  siren: solid('M12 35V25A12 12 0 0 1 36 25V35Z') + line('M8 42H40') + line('M24 3V6M6 10L9 13M42 10L39 13', 4),
  gear: line('M10 8V40M24 8V40M10 24H38M38 8V24', 5) + '<circle cx="38" cy="38" r="6" fill="#fff"/>',
  indicator: solid('M20 9V18H20V30V39L5 24Z') + solid('M28 9V39L43 24Z'),
  pin: solid('M24 4A15 15 0 0 1 39 19C39 30 24 44 24 44S9 30 9 19A15 15 0 0 1 24 4Z') + '<circle cx="24" cy="19" r="6" fill="C"/>',
  sign: solid('M24 6L43 40H5Z') + '<path d="M24 18V28M24 34.5V35" stroke="C" stroke-width="5" stroke-linecap="round"/>',
  limit: '<circle cx="24" cy="18" r="12" fill="none" stroke="#fff" stroke-width="6"/>' + line('M24 33V44') + '<circle cx="24" cy="18" r="4" fill="#fff"/>',
  car: solid('M13 9H35L40 22H8Z') + solid('M6 22H42V36H6Z') + solid('M9 36H14V42H9ZM34 36H39V42H34Z') + '<path d="M16 13H32L34 20H14Z" fill="C"/><circle cx="13" cy="29" r="3" fill="C"/><circle cx="35" cy="29" r="3" fill="C"/>',
  crossroads: line('M17 5V17H5M31 5V17H43M17 43V31H5M31 43V31H43') + line('M24 8V12M24 36V40M8 24H12M36 24H40', 3),
  choose: line('M24 43V28L10 14M24 28L38 14', 6) + solid('M6 20V8H18Z') + solid('M42 20V8H30Z'),
  sums: line('M13 7V21M6 14H20M28 14H42M8 30L18 40M18 30L8 40M28 31H42M28 39H42', 5),
  memory: solid('M7 7H41V19H7Z') + solid('M10 19H38V42H10Z') + '<path d="M7 19H41" stroke="C" stroke-width="3"/><path d="M19 27H29" stroke="C" stroke-width="5" stroke-linecap="round"/>',
  steps: solid('M6 7H42V17H16V31H42V41H6Z') + line('M25 24H40', 6),
};
export const picture = (name, colour) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${PICTURES[name].replaceAll('"C"', `"${colour}"`)}</svg>`)}`;

/** The picture on each block that starts something or does something. Blocks that fit inside others stay small, without one. */
export const BLOCK_PICTURES = {
  car_start: 'flag', car_tick: 'loop', car_whenever: 'eye', car_when_vehicle: 'bolt', car_when_true: 'bolt', car_after: 'clock', car_for: 'clock',
  car_whenever_stopped: 'pin', car_whenever_address: 'pin',
  car_speed: 'speed', car_brake: 'stop', car_steer: 'wheel', car_follow: 'lane', car_keep: 'lane', car_turn: 'turn', car_exit: 'roundabout', car_say: 'speech',
  car_accelerator: 'pedal', car_brake_pedal: 'pedal', car_pull_over: 'parking', car_go_to: 'siren', car_lights: 'siren', car_gear: 'gear', car_shift: 'gear', car_indicate: 'indicator',
  car_legal: 'limit', car_head: 'pin', car_head_address: 'pin',
};
/** The picture on each button of the menu, by its name in English. */
export const MENU_PICTURES = {
  Rules: 'flag', Drive: 'wheel', Places: 'pin', Signs: 'sign', Sense: 'eye', Engine: 'gear', Vehicles: 'car', Emergencies: 'siren',
  Junctions: 'crossroads', Decide: 'choose', Numbers: 'sums', Memory: 'memory', Functions: 'steps',
};

// each language defines the same blocks again, in the tests
if (Blockly.Extensions.isRegistered('picture')) Blockly.Extensions.unregister('picture');
Blockly.Extensions.register('picture', function addPicture() {
  this.inputList[0].insertFieldAt(0, new Blockly.FieldImage(picture(BLOCK_PICTURES[this.type], this.getColour()), 26, 26, ''));
});

const FONT = '"Beep Town blocks", system-ui, sans-serif';
/** Blocks are measured as they are drawn, so their lettering has to be here first. The second letter is Welsh. */
export const lettering = () => document.fonts.load('700 16px "Beep Town blocks"', 'aŵ').catch(() => { /* the device's own will do */ });

const shades = (colourPrimary) => ({ colourPrimary, colourSecondary: Blockly.utils.colour.blend('#ffffff', colourPrimary, 0.25), colourTertiary: Blockly.utils.colour.blend('#000000', colourPrimary, 0.35) });
const theme = Blockly.Theme.defineTheme('beep-town', {
  name: 'beep-town',
  base: Blockly.Themes.Classic,
  startHats: true,
  fontStyle: { family: FONT, weight: '700', size: 12 },
  blockStyles: { logic_blocks: shades(LOGIC), math_blocks: shades(MATHS), variable_blocks: shades(MEMORY), procedure_blocks: shades(FUNCTION) },
  categoryStyles: { logic_category: { colour: LOGIC }, math_category: { colour: MATHS }, variable_category: { colour: MEMORY }, procedure_category: { colour: FUNCTION } },
  componentStyles: { flyoutBackgroundColour: '#d3e6c3', flyoutOpacity: 0.97, scrollbarColour: '#8fa583' },
});

class Shapes extends Blockly.zelos.ConstantProvider {
  constructor() {
    super();
    this.CORNER_RADIUS = 12;
  }
}
class Renderer extends Blockly.zelos.Renderer {
  makeConstants_() { return new Shapes(); }
}
Blockly.registry.register(Blockly.registry.Type.RENDERER, 'beep-town', Renderer, true);

/** A button in the menu: its picture and its name, on its own colour. The style sheet does the rest. */
class PictureCategory extends Blockly.ToolboxCategory {
  createIconDom_() {
    const icon = super.createIconDom_();
    const { icon: name } = this.toolboxItemDef_;
    if (name) icon.style.backgroundImage = `url("${picture(name, this.colour_)}")`;
    return icon;
  }
  addColourBorder_(colour) { this.rowDiv_.style.backgroundColor = colour; }
  setSelected(selected) {
    super.setSelected(selected);
    this.addColourBorder_(this.colour_);
  }
}
Blockly.registry.register(Blockly.registry.Type.TOOLBOX_ITEM, Blockly.ToolboxCategory.registrationName, PictureCategory, true);

export const LOOK = { renderer: 'beep-town', theme, grid: { spacing: 24, length: 2, colour: '#b9d3a6', snap: false } };
