// The learning path: six projects, from the smallest map to one that a child makes. The first three explain every step,
// the next two leave more choices, and the last is only a brief. This is the 3-2-1 shape of the Code Club paths.
// The words of each project are in projects/, one folder for each. A project without a folder is shown as coming soon.
// No page code here, so the tests can check that every map and challenge exists.

export const PATH = [
  {
    id: 'first-drive', kind: 'Explore', title: 'First drive', map: 'town', place: 'Town', level: 'simple',
    about: 'Program a car to drive itself round a small town without bumping into anyone.',
    learn: ['Starting the car', 'Rules', 'Keeping a safe gap'],
    challenges: { lap: 'A clean lap', town: 'Into town' },
  },
  {
    id: 'rules-of-the-road', kind: 'Explore', title: 'Rules of the road', map: 'countryside', place: 'Countryside', level: 'simple',
    about: 'Teach your car to read the signs and to wait its turn on country roads.',
    learn: ['Reading signs', 'Giving way'],
    challenges: { signs: 'Read the signs', manners: 'Good manners' },
  },
  {
    id: 'special-delivery', kind: 'Explore', title: 'Special delivery', map: 'park', place: 'Lakeside park', level: 'simple',
    about: 'Send your car to collect people and parcels, then take them where they need to go.',
    learn: ['Heading for places', 'Stopping', 'Deciding what is next'],
    challenges: { school: 'School run', camp: 'Camping trip' },
  },
  {
    id: 'station-taxi', kind: 'Design', title: 'Station taxi', map: 'railway', place: 'Railway town', level: 'simple',
    about: 'Design a taxi that gets its passengers to the train, and is safe at level crossings.',
    learn: ['Combining rules', 'Level crossings'],
    challenges: { catch: 'Catch the train', trains: 'Mind the train' },
  },
  {
    id: 'city-driver', kind: 'Design', title: 'City driver', map: 'city', place: 'Big city', level: 'simple',
    about: 'Design a car that can cope with traffic lights, crossroads and busy streets.',
    learn: ['Traffic lights', 'Busy junctions', 'Planning a route'],
    challenges: { lights: 'Green for go', errands: 'City errands' },
  },
  {
    id: 'your-own-service', kind: 'Invent', title: 'Your own service', map: null, place: 'A map you make', level: 'simple',
    about: 'Make a map, then invent a self-driving service for the people who live there.',
    learn: ['Choosing and combining everything'],
    challenges: {},
  },
];

export const projectCalled = (id) => PATH.find((project) => project.id === id) ?? null;

// Solved challenges are kept as one list, such as "town:lap,countryside:lap". Older ones have no map and count on all of them.
export const readSolved = (text) => new Set((text ?? '').split(',').filter(Boolean));
export const isSolved = (solved, map, challenge) => solved.has(`${map}:${challenge}`) || solved.has(challenge);
