// The speaker button on the picture, and the volume slider that drops down below it. A mouse over the button or the
// Tab key opens the slider, and pressing the button turns the sound off and on. A finger cannot hover, so its first
// press opens the slider and the next ones work the button.

const USUAL = 100;

/** bar holds the button and the slider's panel. */
export function setUpVolume(bar, sound, store) {
  const [button, panel, slider] = ['button', 'div', 'input'].map((part) => bar.querySelector(part));
  const saved = Number(store.get('volume') ?? USUAL);
  let volume = saved > 0 && saved <= 100 ? saved : USUAL;   // what turning the sound on goes back to
  let over = false;
  let sliding = false;
  const show = (open) => { panel.hidden = !open; };
  const showSound = () => {
    button.setAttribute('aria-pressed', String(sound.on));
    slider.value = sound.on ? volume : 0;
    slider.style.setProperty('--level', `${slider.value}%`);
  };
  const turn = (on) => {
    sound.set(on, volume / 100);
    store.set('sound', on ? 'on' : 'off');
    showSound();
  };

  button.onclick = () => {
    if (panel.hidden) show(true);
    else turn(!sound.on);
  };
  slider.oninput = () => {
    const level = Number(slider.value);
    if (level) store.set('volume', volume = level);
    turn(level > 0);                     // right down is off
  };

  bar.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'touch') return;
    over = true;
    show(true);
  });
  bar.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'touch') return;   // this is only the finger lifting
    over = false;
    if (!sliding) show(false);
  });
  slider.addEventListener('pointerdown', () => { sliding = true; });
  for (const event of ['pointerup', 'pointercancel']) {
    addEventListener(event, (e) => {
      if (sliding && !over && e.pointerType !== 'touch') show(false);   // let go somewhere else
      sliding = false;
    });
  }
  bar.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) show(true); });
  bar.addEventListener('focusout', (e) => { if (!over && !sliding && !bar.contains(e.relatedTarget)) show(false); });
  addEventListener('pointerdown', (e) => { if (!bar.contains(e.target)) show(false); });
  bar.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || panel.hidden) return;
    e.preventDefault();                  // and stay on the full screen
    button.focus();
    show(false);
  });

  sound.set(sound.on, volume / 100);
  showSound();
}
