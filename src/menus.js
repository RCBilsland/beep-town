// The drop-down menus at the top of the page. The page's own lists and tick boxes, which main.js uses,
// stay in index.html but out of sight. Each menu is drawn from them as it opens, so it is always up to date.
// The view menu, which floats over the picture, works in the same way. Its button holds a picture for each choice.

let open = null;                         // the menu that is showing
const buttonOf = (menu) => menu.querySelector('button');
const listOf = (menu) => menu.querySelector('.items');
const itemsOf = (menu) => [...menu.querySelectorAll('.items button')].filter((b) => !b.disabled && b.offsetParent);

function item(role, label, { checked, disabled, choose }) {
  const b = Object.assign(document.createElement('button'), { type: 'button', className: 'item', textContent: label, disabled, onclick: choose });
  b.setAttribute('role', role);
  if (checked !== undefined) b.setAttribute('aria-checked', String(checked));
  return b;
}

const changed = (control) => control.dispatchEvent(new Event('change', { bubbles: true }));

/** One item for each choice in a list. A list of things to do, rather than a setting, has none of them ticked. */
function choices(select) {
  const doing = select.hasAttribute('data-actions');
  const one = (option) => {
    const { value, text, lang } = option;
    const b = item(doing ? 'menuitem' : 'menuitemradio', text, {
      checked: doing ? undefined : value === select.value,
      disabled: select.disabled,
      choose() {
        if (select.disabled || value === select.value || ![...select.options].some((o) => o.value === value)) return;
        select.value = value;
        changed(select);
      },
    });
    if (lang) b.lang = lang;
    const picture = buttonOf(select.closest('.menu')).querySelector(`svg[data-for="${value}"]`)?.cloneNode(true);
    if (picture) {
      picture.removeAttribute('hidden');
      b.prepend(picture);
    }
    return b;
  };
  return [...select.children].filter((c) => !c.hidden).flatMap((c) => {
    if (c.localName === 'option') return one(c);
    const group = document.createElement('div');
    const heading = Object.assign(document.createElement('h2'), { textContent: c.label });
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', c.label);
    group.append(heading, ...[...c.children].map(one));
    return group;
  });
}

function tick(input) {
  return item('menuitemcheckbox', input.getAttribute('aria-label'), {
    checked: input.checked,
    disabled: input.disabled,
    choose: () => input.click(),
  });
}

function hide() {
  if (!open) return;
  listOf(open).hidden = true;
  buttonOf(open).setAttribute('aria-expanded', 'false');
  open = null;
}

function show(menu) {
  hide();
  const list = listOf(menu);
  for (const old of list.querySelectorAll('.drawn')) old.remove();
  for (const control of list.querySelectorAll('select, input')) {
    const drawn = Object.assign(document.createElement('div'), { className: 'drawn' });
    drawn.setAttribute('role', 'none');
    drawn.append(...(control.localName === 'select' ? choices(control) : [tick(control)]));
    control.after(drawn);
  }
  open = menu;
  buttonOf(menu).setAttribute('aria-expanded', 'true');
  list.hidden = false;
  // keep it on the screen, and let a long one scroll
  const stage = menu.closest('#stage');  // the style sheet places a menu that floats over the picture
  if (!stage) list.style.left = '0';
  const { left, right, top } = list.getBoundingClientRect();
  if (!stage) list.style.left = `${Math.max(8 - left, Math.min(0, innerWidth - 8 - right))}px`;
  list.style.maxHeight = `${(stage?.getBoundingClientRect().bottom ?? innerHeight) - top - 8}px`;
  list.scrollTop = 0;
}

export function setUpMenus(bar) {
  const alone = bar.querySelectorAll('.menu').length === 1;
  for (const menu of bar.querySelectorAll('.menu')) {
    buttonOf(menu).onclick = () => (open === menu ? hide() : show(menu));
    // before the item does its work, which may open a dialog or draw this part of the page again
    listOf(menu).addEventListener('click', (e) => {
      if (!e.target.closest('button')) return;
      hide();
      buttonOf(menu).focus();
    }, true);
  }
  document.addEventListener('pointerdown', (e) => { if (open && !open.contains(e.target)) hide(); }, true);
  addEventListener('blur', hide);
  addEventListener('resize', hide);
  bar.addEventListener('focusout', (e) => { if (open && e.relatedTarget && !open.contains(e.relatedTarget)) hide(); });

  bar.addEventListener('keydown', (e) => {
    const menu = e.target.closest('.menu');
    if (!menu || e.ctrlKey || e.metaKey || e.altKey) return;
    let { key } = e;
    if (alone && (key === 'ArrowLeft' || key === 'ArrowRight')) {
      if (!open) return;                 // the driver looks round instead
      key = key === 'ArrowLeft' ? 'ArrowUp' : 'ArrowDown';
    }
    const at = itemsOf(menu).indexOf(document.activeElement);
    if (key === 'Escape' && open) {
      hide();
      buttonOf(menu).focus();
    } else if (key === 'ArrowDown' || key === 'ArrowUp' || (open && (key === 'Home' || key === 'End'))) {
      if (!open) show(menu);
      const items = itemsOf(menu);
      const last = items.length - 1;
      const to = key === 'Home' ? 0 : key === 'End' ? last : key === 'ArrowDown' ? (at < last ? at + 1 : 0) : at > 0 ? at - 1 : last;
      items[to]?.focus();
    } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const menus = [...bar.querySelectorAll('.menu')].filter((m) => m.offsetParent);
      const next = menus[(menus.indexOf(menu) + (key === 'ArrowRight' ? 1 : menus.length - 1)) % menus.length];
      const wasOpen = Boolean(open);
      buttonOf(next).focus();
      if (wasOpen) {
        show(next);
        itemsOf(next)[0]?.focus();
      }
    } else return;
    e.preventDefault();
    e.stopPropagation();                 // the blocks have keys of their own
  });
}
