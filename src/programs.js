// Example programs, in Blockly's saved format.

const num = (n) => ({ shadow: { type: 'math_number', fields: { NUM: n } } });
const speed = (n, next) => ({ type: 'car_speed', inputs: { MPH: num(n) }, ...(next && { next: { block: next } }) });
const page = (block) => ({ blocks: { languageVersion: 0, blocks: [{ type: 'car_tick', x: 24, y: 24, deletable: false, inputs: { DO: { block } } }] } });
const gapCheck = (steering, cruise = speed(30)) => page({
  type: 'controls_if',
  extraState: { elseIfCount: 1, hasElse: true },
  inputs: {
    IF0: less('car_ahead', 2),
    DO0: { block: { type: 'car_brake' } },
    IF1: less('car_to_crossing', 4),
    DO1: { block: { type: 'car_brake' } },
    ELSE: { block: cruise },
  },
  next: { block: steering },
});

const chain = (...blocks) => blocks.reduceRight((next, b) => ({ ...b, ...(next && { next: { block: next } }) }), null);
const less = (type, n) => ({ block: { type: 'logic_compare', fields: { OP: 'LT' }, inputs: { A: { block: { type } }, B: num(n) } } });
const turn = (way) => ({ type: 'car_turn', fields: { WAY: way } });
const exit = (n) => ({ type: 'car_exit', fields: { EXIT: String(n) } });
/** Brakes for the vehicle ahead, at a closed level crossing, and at a junction until the way is clear. */
const careful = (mph) => ({
  type: 'controls_if',
  extraState: { elseIfCount: 2, hasElse: true },
  inputs: {
    IF0: less('car_ahead', 2),
    DO0: { block: { type: 'car_brake' } },
    IF1: less('car_to_crossing', 4),
    DO1: { block: { type: 'car_brake' } },
    IF2: { block: { type: 'logic_operation', fields: { OP: 'AND' }, inputs: {
      A: less('car_junction', 1),
      B: { block: { type: 'logic_negate', inputs: { BOOL: { block: { type: 'car_clear' } } } } },
    } } },
    DO2: { block: { type: 'car_brake' } },
    ELSE: { block: speed(mph) },
  },
});

const sum = (op, a, n) => ({ block: { type: 'math_arithmetic', fields: { OP: op }, inputs: { A: a, B: num(n) } } });

// ---- advanced ----

const value = (type, fields, inputs) => ({ block: { type, ...(fields && { fields }), ...(inputs && { inputs }) } });
const both = (OP, A, B) => value('logic_operation', { OP }, { A, B });
const not = (BOOL) => value('logic_negate', null, { BOOL });
const compare = (OP, A, B) => value('logic_compare', { OP }, { A, B });
const math = (OP, A, B) => value('math_arithmetic', { OP }, { A, B });
const other = (FROM, WHAT) => value('car_other', { N: '1', FROM, WHAT });
const signal = (FROM, WAY) => value('car_other_signal', { N: '1', FROM, WAY });
const get = (id) => value('variables_get', { VAR: { id } });
const set = (id, VALUE) => ({ type: 'variables_set', fields: { VAR: { id } }, inputs: { VALUE } });
const remember = (state, ...names) => ({ ...state, variables: names.map((name) => ({ name, id: name })) });

/** Works out for itself when to give way. Written for turning left at junctions. */
const yes = value('logic_boolean', { BOOL: 'TRUE' });
const no = value('logic_boolean', { BOOL: 'FALSE' });
const when = (test, ...then) => ({ type: 'controls_if', inputs: { IF0: test, DO0: { block: chain(...then) } } });
const judge = remember(page(chain(
  set('must wait', no),
  when(compare('LT', other('right', 'seconds'), num(1.5)), when(not(signal('right', 'left')), set('must wait', yes))),
  when(compare('LT', other('left', 'seconds'), num(1.5)), when(signal('left', 'right'), set('must wait', yes))),
  {
    type: 'controls_if',
    extraState: { elseIfCount: 2, hasElse: true },
    inputs: {
      IF0: less('car_ahead', 2),
      DO0: { block: { type: 'car_brake' } },
      IF1: less('car_to_crossing', 4),
      DO1: { block: { type: 'car_brake' } },
      IF2: both('AND', less('car_junction', 1), get('must wait')),
      DO2: { block: { type: 'car_brake' } },
      ELSE: { block: speed(25) },
    },
  },
  turn('left'), exit(2), { type: 'car_follow' },
)), 'must wait');

/** Slows for bends, and brakes earlier when catching up quickly. */
const pedals = (fastest, ease, lengths, press) => remember(page(chain(
  set('sharpness', value('math_choose', { OP: 'MAX' }, { A: value('car_bend'), B: math('MINUS', num(0), value('car_bend')) })),
  set('target speed', math('MINUS', num(fastest), math('DIVIDE', get('sharpness'), num(ease)))),
  {
    type: 'controls_if',
    extraState: { elseIfCount: 1, hasElse: true },
    inputs: {
      IF0: compare('LT', value('car_ahead'), math('ADD', num(2), math('DIVIDE', value('car_closing'), num(lengths)))),
      DO0: { block: { type: 'car_brake_pedal', inputs: { PRESS: num(80) } } },
      IF1: compare('LT', value('car_to_crossing'), math('ADD', num(2), math('DIVIDE', value('car_mph'), num(lengths)))),
      DO1: { block: { type: 'car_brake_pedal', inputs: { PRESS: num(80) } } },
      ELSE: { block: { type: 'car_accelerator', inputs: { PRESS: math('MULTIPLY', math('MINUS', get('target speed'), value('car_mph')), num(press)) } } },
    },
  },
  { type: 'car_follow' },
)), 'sharpness', 'target speed');

/** Changes gear by the revs, so it suits any vehicle. */
const shift = (WAY) => ({ type: 'car_shift', fields: { WAY } });
const revs = (part) => math('MULTIPLY', value('car_red'), num(part));
const gears = page(chain(
  careful(30),
  when(compare('GT', value('car_revs'), revs(0.65)), shift('up')),
  when(compare('LT', value('car_revs'), revs(0.3)), shift('down')),
  { type: 'car_follow' },
));

/** Eases off when the vehicle ahead slows down, and says what others are doing. */
const nearIs = (FROM, STATE) => value('car_near_is', { FROM, STATE });
const say = (TEXT) => ({ type: 'car_say', fields: { TEXT } });
const cautious = careful(25);
const easeOff = {
  ...cautious,
  extraState: { elseIfCount: 3, hasElse: true },
  inputs: { ...cautious.inputs, IF3: nearIs('ahead', 'slowing'), DO3: { block: speed(15) } },
};
const lookout = page(chain(
  easeOff,
  {
    type: 'controls_if',
    extraState: { elseIfCount: 2 },
    inputs: {
      IF0: less('car_flashing', 8),
      DO0: { block: say('Flashing lights near me!') },
      IF1: nearIs('ahead', 'left'),
      DO1: { block: say('They are turning left') },
      IF2: nearIs('ahead', 'right'),
      DO2: { block: say('They are turning right') },
    },
  },
  turn('left'), exit(2), { type: 'car_follow' },
));

/** One function answers a question and the other uses it. That one is used twice, with a different speed each time. */
const TARGET = 'target speed';
const brakeIf = (test) => ({ type: 'procedures_ifreturn', inputs: { CONDITION: test, VALUE: yes } });
const carefully = (mph) => ({ block: { type: 'procedures_callnoreturn', extraState: { name: 'drive carefully', params: [TARGET] }, inputs: { ARG0: num(mph) } } });
const functions = (slow, fast) => {
  const state = page(chain(
    {
      type: 'controls_if',
      extraState: { hasElse: true },
      inputs: { IF0: value('car_roundabout'), DO0: carefully(slow), ELSE: carefully(fast) },
    },
    turn('left'), exit(2), { type: 'car_follow' },
  ));
  state.blocks.blocks.push({
    type: 'procedures_defnoreturn', id: 'drive carefully', x: 24, y: 340, fields: { NAME: 'drive carefully' },
    extraState: { params: [{ name: TARGET, id: TARGET }] },
    inputs: { STACK: { block: {
      type: 'controls_if',
      extraState: { hasElse: true },
      inputs: {
        IF0: { block: { type: 'procedures_callreturn', extraState: { name: 'I must stop' } } },
        DO0: { block: { type: 'car_brake' } },
        ELSE: { block: { type: 'car_speed', inputs: { MPH: { ...num(fast), ...get(TARGET) } } } },
      },
    } } },
  }, {
    type: 'procedures_defreturn', id: 'I must stop', x: 24, y: 560, fields: { NAME: 'I must stop' },
    inputs: {
      STACK: { block: chain(brakeIf(less('car_ahead', 2)), brakeIf(less('car_to_crossing', 4))) },
      RETURN: both('AND', less('car_junction', 1), not(value('car_clear'))),
    },
  });
  return remember(state, TARGET);
};

// ---- simple ----

const RULE_SPACE = 150;
/** How the car starts, then its rules from the most important down. */
const rules = (start, ...list) => ({ blocks: { languageVersion: 0, blocks: [
  { type: 'car_start', x: 24, y: 24, deletable: false, inputs: { DO: { block: chain(...start) } } },
  ...list.map(([WHEN, ...then], i) => ({ type: 'car_whenever', x: 24, y: 24 + 48 * (start.length - 1) + RULE_SPACE * (i + 1), fields: { WHEN }, inputs: { DO: { block: chain(...then) } } })),
] } });
const stop = { type: 'car_brake' };
const head = (PLACE) => ({ type: 'car_head', fields: { PLACE } });

const toAddress = (n, ROAD) => ({ type: 'car_head_address', fields: { ROAD }, inputs: { NUMBER: num(n) } });
const delivery = rules([speed(25), head('shop')], ['close', stop], ['shut', stop], ['giveWay', stop], ['arriving', stop]);
delivery.blocks.blocks.push({ type: 'car_whenever_stopped', x: 24, y: 822, fields: { PLACE: 'shop' }, inputs: { DO: { block: toAddress(5, 'Mill Lane') } } });

/** Rules for safety, and events for what other vehicles do. */
const forNext = (n, ...then) => ({ type: 'car_for', inputs: { SECONDS: num(n), DO: { block: chain(...then) } } });
const events = rules([speed(25), turn('left'), exit(2)], ['close', stop], ['shut', stop], ['giveWay', stop]);
events.blocks.blocks.push(...[
  [720, 'ahead', 'slowing', forNext(2, speed(12), say('Slowing down with you'))],
  [990, 'ahead', 'left', say('You are turning left')],
  [1140, 'oncoming', 'right', when(compare('LT', value('car_that', { WHAT: 'lengths' }), num(4)), forNext(1, speed(15)), say('Are you crossing my way?'))],
].map(([y, FROM, WHAT, block]) => ({ type: 'car_when_vehicle', x: 24, y, fields: { FROM, WHAT }, inputs: { DO: { block } } })));

/** Only follows the lane, with one rule so that it waits for trains. */
const firstDrive = page(speed(30, { type: 'car_follow' }));
firstDrive.blocks.blocks.push({ type: 'car_whenever', x: 24, y: 210, fields: { WHEN: 'shut' }, inputs: { DO: { block: stop } } });

/** Two choices that depend on two arrows, and what to do when neither is pressed. */
const arrows = (one, does, other, doesToo, neither) => ({
  type: 'controls_if',
  extraState: { elseIfCount: 1, hasElse: true },
  inputs: {
    IF0: value('car_arrow', { ARROW: one }), DO0: { block: does },
    IF1: value('car_arrow', { ARROW: other }), DO1: { block: doesToo },
    ELSE: { block: neither },
  },
});
const steer = (n) => ({ type: 'car_steer', inputs: { VALUE: num(n) } });

export const EXAMPLES = {
  rules: { name: 'My first rule', simple: true, state: rules([speed(25)], ['close', stop], ['shut', stop]) },
  rulesTown: { name: 'Rules for driving into town', simple: true, state: rules([speed(25), turn('left'), exit(2)], ['close', stop], ['shut', stop], ['giveWay', stop]) },
  rulesPlace: { name: 'Rules for reaching a place', simple: true, state: rules([speed(25), head('hospital')], ['close', stop], ['shut', stop], ['giveWay', stop], ['arriving', stop]) },
  rulesDelivery: { name: 'Rules for a delivery', simple: true, state: delivery },
  signs: { name: 'Obey the road signs', simple: true, state: rules([{ type: 'car_legal' }], ['close', stop], ['shut', stop], ['giveWay', stop], ['bend', speed(20)]) },
  lights: { name: 'Stop at traffic lights', simple: true, state: rules([speed(25), turn('left')], ['close', stop], ['shut', stop], ['light', stop], ['giveWay', stop]) },
  rulesLap: { name: 'Rules for a lap', simple: true, state: rules([speed(35), head('pits')], ['close', stop], ['shut', stop], ['giveWay', stop], ['arriving', stop], ['bend', speed(30)]) },
  first: { name: 'First drive', state: firstDrive },
  // byHand: it goes nowhere by itself
  arrows: {
    name: 'Drive with the arrows',
    byHand: true,
    state: page(chain(
      arrows('ArrowUp', speed(25), 'ArrowDown', { type: 'car_brake' }, speed(0)),
      arrows('ArrowLeft', steer(-50), 'ArrowRight', steer(50), steer(0)),
    )),
  },
  gap: { name: 'Keep a safe gap', state: gapCheck({ type: 'car_follow' }) },
  steer: {
    name: 'Do your own steering',
    state: gapCheck({
      type: 'car_steer',
      inputs: { VALUE: { block: {
        type: 'math_arithmetic',
        fields: { OP: 'MULTIPLY' },
        inputs: { A: { shadow: { type: 'math_number', fields: { NUM: 1 } }, block: { type: 'car_lane' } }, B: num(1.5) },
      } } },
    }),
  },
  any: {
    name: 'Suit any vehicle',
    state: gapCheck({ type: 'car_follow' }, {
      type: 'car_speed',
      inputs: { MPH: sum('ADD', sum('DIVIDE', { block: { type: 'car_top' } }, 4), 10) },
    }),
  },
  junctions: { name: 'Junctions and roundabout', state: page(chain(careful(25), turn('left'), exit(2), { type: 'car_follow' })) },
  route: {
    name: 'Plan a route',
    state: page(chain(careful(25), exit(3), {
      type: 'controls_if',
      extraState: { hasElse: true },
      inputs: {
        IF0: less('car_passed', 3),
        DO0: { block: turn('left') },
        ELSE: { block: turn('straight') },
      },
    }, { type: 'car_follow' })),
  },
  places: {
    name: 'Drive to a place',
    state: page(chain(
      { type: 'car_head', fields: { PLACE: 'hospital' } },
      {
        type: 'controls_if',
        extraState: { hasElse: true },
        inputs: { IF0: less('car_to_place', 2), DO0: { block: { type: 'car_brake' } }, ELSE: { block: careful(25) } },
      },
      { type: 'car_follow' },
    )),
  },
  address: {
    name: 'Drive to an address',
    state: page(chain(
      { type: 'car_head_address', fields: { ROAD: 'Mill Lane' }, inputs: { NUMBER: num(5) } },
      {
        type: 'controls_if',
        extraState: { hasElse: true },
        inputs: { IF0: less('car_to_place', 1), DO0: { block: { type: 'car_brake' } }, ELSE: { block: careful(25) } },
      },
      { type: 'car_follow' },
    )),
  },
  judge: { name: 'Judge the gap yourself', advanced: true, state: judge },
  pedals: { name: 'Drive with the pedals', advanced: true, state: pedals(45, 4, 8, 10), metric: pedals(72, 2.5, 13, 6) },
  gears: { name: 'Change gear yourself', advanced: true, state: gears },
  events: { name: 'React to other vehicles', advanced: true, state: events },
  lookout: { name: 'Watch other vehicles', advanced: true, state: lookout },
  functions: { name: 'Make your own functions', advanced: true, state: functions(15, 25), metric: functions(25, 40) },
};

/** An example with its speech, and the names of its variables and functions, in another language. t: says a phrase. */
export const sayExample = (state, t) => JSON.parse(JSON.stringify(state), (key, v) => {
  if (key === 'TEXT' && typeof v === 'string') return t(v);
  if (key === 'variables') return v.map((one) => ({ ...one, name: t(one.name) }));
  if (key === 'fields' && v.NAME) return { ...v, NAME: t(v.NAME) };                  // what makes a function
  if (key !== 'extraState' || !(v.name || v.params)) return v;
  // the inputs of a function, or the function that a block uses and its inputs
  return { ...v, ...(v.name && { name: t(v.name) }), ...(v.params && { params: v.params.map((one) => (typeof one === 'string' ? t(one) : { ...one, name: t(one.name) })) }) };
});

/** Whether two saved programs have the same blocks, wherever they are on the page. */
export const sameBlocks = (a, b) => {
  const plain = ({ blocks }) => JSON.stringify((blocks?.blocks ?? []).map((block) => JSON.parse(JSON.stringify(block, (key, v) => (['id', 'x', 'y'].includes(key) ? undefined
    : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([one], [two]) => (one < two ? -1 : 1))) : v)))).map((block) => JSON.stringify(block)).sort());
  return plain(a) === plain(b);
};
