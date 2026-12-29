// Tries a program from the other traffic starts apart from the page, so that the picture keeps moving. See src/starts.js.

import { firstProblem } from './starts.js';

onmessage = ({ data }) => postMessage(firstProblem(data));
