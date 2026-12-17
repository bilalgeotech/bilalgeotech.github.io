'use strict';

// Preserve bookmarks from the former single-page site.
function followSectionLink() {
  const id = location.hash.slice(1);
  if (!id) return;
  const groups = {
    research: ['research','areas','flume','fieldwork','field-title','methods','methods-title'],
    publications: ['publications','publication-title','conferences'],
    background: ['background','background-title','education','experience','service','training','scholarships','memberships']
  };
  if (document.body.classList.contains('overview')) {
    for (const [page, names] of Object.entries(groups)) {
      if (!names.includes(id)) continue;
      const target = ['publication-title','background-title'].includes(id) ? page : id;
      location.replace('/' + page + '/' + location.search + (target === page ? '' : '#' + target));
      return;
    }
  }
  const target = document.getElementById(id);
  if (target && target.tagName === 'DETAILS') {
    target.open = true;
    target.scrollIntoView({block: 'start'});
  }
}
followSectionLink();
window.addEventListener('hashchange', followSectionLink);
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (link && link.hash === location.hash) followSectionLink();
});

function preparePhotos() {
  const photos = Array.from(document.querySelectorAll('main .photo'));
  if (!photos.length) return;
  const gallery = document.querySelector('.gallery');
  const viewer = document.getElementById('viewer');
  const full = new Image();
  const slides = gallery ? Array.from(gallery.querySelectorAll('.slide')) : [];
  let index = 0;
  const number = () => (index + 1) + ' / ' + photos.length;
  function render() {
    const link = photos[index];
    if (gallery) {
      slides.forEach((slide, i) => { slide.hidden = i !== index; });
      gallery.querySelector('.caption').textContent = link.dataset.caption;
      gallery.querySelector('.count').textContent = number();
    }
    if (viewer.open) {
      full.alt = link.querySelector('img').alt;
      full.src = link.href;
      viewer.querySelector('#image-title').textContent = link.dataset.caption;
      viewer.querySelector('.count').textContent = number();
    }
  }
  function move(direction) {
    index = (index + direction + photos.length) % photos.length;
    render();
  }
  function keys(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    move(event.key === 'ArrowRight' ? 1 : -1);
    if (gallery && !viewer.open && event.target.closest('.slide')) {
      photos[index].focus({preventScroll: true});
    }
  }
  function enablePager(container) {
    const pager = container.querySelector('.pager');
    pager.hidden = photos.length < 2;
    pager.querySelectorAll('button').forEach(button => {
      button.addEventListener('click', () => move(Number(button.dataset.step)));
    });
    container.addEventListener('keydown', keys);
    let start;
    container.addEventListener('touchstart', event => {
      start = event.touches.length === 1 ? event.touches[0] : null;
    }, {passive: true});
    container.addEventListener('touchend', event => {
      if (!start || event.touches.length) return;
      const dx = event.changedTouches[0].clientX - start.clientX;
      const dy = event.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(dx) > 55 && Math.abs(dx) > 2 * Math.abs(dy)) move(dx < 0 ? 1 : -1);
    }, {passive: true});
  }
  if (gallery) enablePager(gallery);
  if (typeof viewer.showModal !== 'function') return;
  enablePager(viewer);
  viewer.querySelector('.viewer-image').append(full);
  let opener;
  photos.forEach((link, i) => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      opener = link;
      index = i;
      viewer.showModal();
      render();
    });
  });
  viewer.addEventListener('close', () => {
    (gallery ? photos[index] : opener).focus({preventScroll:true});
  });
  viewer.addEventListener('click', event => {
    if (event.target !== viewer) return;
    const box = viewer.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) viewer.close();
  });
}
preparePhotos();
