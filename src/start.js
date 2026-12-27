// Chooses the language, then starts the page.

import { begin, t, translatePage, LANGUAGES } from './i18n.js';

let wanted = null;
try { wanted = localStorage.getItem('lab-language'); } catch { /* storage is blocked */ }
try {
  await begin(Object.hasOwn(LANGUAGES, wanted ?? '') ? wanted : 'en');
} catch (e) {
  console.error('That language could not be loaded.', e);
}
translatePage(document);

// most of the code is still to come, and main.js takes over from this once it has
const notice = document.getElementById('notice');
const loading = notice.textContent;
const timer = setTimeout(() => {
  if (notice.textContent === loading) notice.textContent = `${loading} ${t('This can take longer on a slow connection.')}`;
}, 4000);
try {
  await import('./main.js');
} catch (e) {
  console.error(e);
  Object.assign(notice, { className: 'bad', hidden: false, textContent: t('The page could not be loaded. Check the connection, then load the page again.') });
}
clearTimeout(timer);
