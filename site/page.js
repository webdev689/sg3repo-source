'use strict';
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const icon = (id) => '<svg aria-hidden="true"><use href="#' + id + '"></use></svg>';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
function press(btn) {
  for (const x of btn.parentElement.children) x.setAttribute('aria-pressed', x === btn ? 'true' : 'false');
}
function options(id, choices, select, first = 0) {
  const group = $(id);
  group.innerHTML = choices.map((item) => '<button>' + item + '</button>').join('');
  [...group.children].forEach(
    (btn, i) =>
      (btn.onclick = () => {
        press(btn);
        select(i);
      }),
  );
  group.children[first].click();
}
function onView(node, callback, margin = '0px') {
  const io = new IntersectionObserver(([entry]) => callback(entry.isIntersecting), { rootMargin: margin });
  io.observe(node);
}
function notify(message) {
  let out = $('#notice');
  if ($('dialog[open]')) $('dialog[open]').append(out);
  else document.body.append(out);
  out.textContent = message;
  out.classList.add('active');
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => out.classList.remove('active'), 3800);
}
const nav = $('#nav'),
  burger = $('#burger');
function menu(show = false) {
  document.body.classList.toggle('menu', show);
  burger.setAttribute('aria-expanded', String(show));
  burger.setAttribute('aria-label', show ? 'Close menu' : 'Open menu');
}
burger.onclick = () => {
  const opening = !document.body.classList.contains('menu');
  menu(opening);
  if (opening) nav.querySelector('a').focus({ preventScroll: true });
};
document.addEventListener('click', (e) => {
  if (!burger.contains(e.target) && (!nav.contains(e.target) || e.target.closest('a'))) menu();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.body.classList.contains('menu')) {
    menu();
    burger.focus();
  }
});
document.addEventListener('focusin', (e) => {
  if (!$('#bar').contains(e.target)) menu();
});
// Keep the normal download section usable for direct links and without scripting.
$('#install').onclick = (event) => {
  const picker = $('#installPicker');
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !picker.showModal) return;
  const platforms = picker.querySelector('.platforms');
  if (!platforms.childElementCount) {
    platforms.append($('#download p').cloneNode(true), ...$$('#download .actions a').map((a) => a.cloneNode(true)));
  }
  picker.showModal();
  event.preventDefault();
};
const links = $$('#nav a, #install'),
  zones = links.map((a) => $(a.hash));
let active = -2;
function spy() {
  const height = $('#bar').offsetHeight;
  let index = zones.reduce(
    (v, el, i) => (el.getBoundingClientRect().top < height + Math.min(innerHeight * 0.28, 215) ? i : v),
    -1,
  );
  // On a tall window the page ends before its last sections can rise to the top: there the one chosen is marked, or the
  // last of them.
  if (Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight) {
    const aimed = links.findIndex((a) => a.hash === location.hash);
    index = aimed > index ? aimed : zones.length - 1;
  }
  if (index !== active) {
    links.forEach((a) => a.removeAttribute('aria-current'));
    links[index]?.setAttribute('aria-current', 'location');
    active = index;
  }
  $('#bar').classList.toggle('solid', window.scrollY > 20);
}
window.addEventListener('scroll', spy, { passive: true });
window.addEventListener('hashchange', spy);
window.addEventListener('resize', () => {
  spy();
  if (innerWidth > 980) menu();
});
spy();
for (const dialog of $$('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return;
    const b = dialog.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) dialog.close();
  });
}
// Keep each background still until the visitor chooses another.
let chosen = $('.views button');
$$('.views button').forEach((btn, i) => {
  btn.title = btn.getAttribute('aria-label');
  btn.onclick = async () => {
    chosen = btn;
    const path = btn.dataset.scene === 'signal' ? 'film/hold-the-signal.jpg' : 'art/' + btn.dataset.scene + '.png';
    let image = $('.scenes img[src="' + path + '"]');
    if (!image) {
      image = new Image();
      image.alt = '';
      image.className = 'sky';
      image.src = path;
      $('.scenes').append(image);
    }
    try {
      await image.decode();
    } catch {
      if (!image.classList.contains('visible')) image.remove();
      if (chosen === btn) notify('This scene could not load. Select it to retry.');
      return;
    }
    if (chosen !== btn) return;
    press(btn);
    $('#artMenu').hidePopover?.();
    $$('.sky').forEach((pic) => pic.classList.toggle('visible', pic === image));
    $('.hero').classList.toggle('alt', i !== 0);
  };
});
const particles = $('.embers'),
  ctx = particles.getContext('2d');
const sparks = Array.from({ length: 78 }, () => [Math.random(), Math.random(), Math.random(), Math.random() * 6]);
let headVisible = false,
  raf,
  prev = 0;
function dust(time) {
  if (reduced.matches) ctx.clearRect(0, 0, particles.width, particles.height);
  if (reduced.matches || !headVisible || document.hidden || $('dialog[open]')) {
    raf = 0;
    return;
  }
  raf = requestAnimationFrame(dust);
  if (time - prev < 34) return;
  prev = time;
  const w = particles.clientWidth,
    h = particles.clientHeight;
  if (particles.width !== w || particles.height !== h) {
    particles.width = w;
    particles.height = h;
  }
  ctx.clearRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  for (let [x, y, v, t] of sparks) {
    const life = (y + time * (0.000018 + v * 0.000025)) % 1,
      px = w * x + life * 47 + Math.sin(t + life * 5) * 15,
      py = h * (1 - life);
    ctx.globalAlpha = (0.18 + 0.38 * v) * Math.sin(Math.PI * life) * (0.8 + 0.2 * Math.sin(t + time * 0.002));
    ctx.fillStyle = v < 0.27 ? '#bfdeff' : '#ff9550';
    ctx.fillRect(px, py, 1 + v * 1.7, 1 + v * 1.7);
  }
}
function launchDust() {
  if (!raf) raf = requestAnimationFrame(dust);
}
onView($('.hero'), (show) => {
  headVisible = show;
  launchDust();
});
document.addEventListener('visibilitychange', launchDust);
reduced.addEventListener('change', launchDust);
$$('dialog').forEach((d) => d.addEventListener('close', launchDust));
