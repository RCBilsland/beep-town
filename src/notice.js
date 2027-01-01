// The message over the picture of the road.

export class Notice {
  #element;
  #timer;
  #opened = '';                          // about code just opened, for when the shared world has started the car again

  constructor(element) { this.#element = element; }

  /** Stays until the next one if `seconds` is 0. No text hides it. */
  show(text, kind = '', seconds = 5) {
    clearTimeout(this.#timer);
    this.#element.textContent = text;
    this.#element.className = kind;
    this.#element.hidden = !text;
    if (text && seconds) this.#timer = setTimeout(() => { this.#element.hidden = true; }, seconds * 1000);
  }

  /** Says that code is open. restarting: whether a shared world is about to start the car again because of it. */
  opened(text, restarting) {
    this.show(text, '', 8);
    if (restarting) this.#opened = text;
  }

  /** The shared world has started the car. Any older message is over, but not the one about the code it starts with. */
  started() {
    this.show(this.#opened, '', 8);
    this.#opened = '';
  }

  /** The shared world has stopped the car. */
  stopped() { this.#opened = ''; }
}
