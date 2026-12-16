const menu = document.querySelector('#menu');
const navLinks = [...document.querySelectorAll('nav a')];
const sections = navLinks.map(link => document.querySelector(link.hash));
function showMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
}
menu.addEventListener('click', () => showMenu(menu.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('click', e => {if (!menu.contains(e.target)) showMenu(false)});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    showMenu(false);
    menu.focus();
  }
});
function highlight() {
  const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 3;
  let index = sections.reduce((n,section,i) => section.getBoundingClientRect().top <= innerHeight * .30 ? i : n, 0);
  if (atEnd) index = location.hash === '#publications' && sections[3].getBoundingClientRect().top >= 0 ? 3 : sections.length - 1;
  navLinks.forEach((link,i) => {
    if (i === index) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  });
}
window.addEventListener('scroll', highlight, {passive:true});
window.addEventListener('hashchange', highlight);
window.addEventListener('resize', () => {showMenu(false); highlight()});
highlight();
// Show the CV links only once assets/cv.pdf has been uploaded.
document.querySelectorAll('a.needs-file').forEach(link => {
  fetch(link.getAttribute('href'), {method: 'HEAD'}).then(r => {if (r.ok) link.hidden = false}).catch(() => {});
});
// Open a collapsed section when a jump link points to it.
function openTarget() {
  const target = location.hash && document.querySelector(location.hash);
  if (target && target.tagName === 'DETAILS') target.open = true;
}
window.addEventListener('hashchange', openTarget);
openTarget();
