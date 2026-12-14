const strip = document.querySelector('.story-strip');
const row = strip.querySelector('.story-row');
const cards = [...row.children];
const toolbar = document.querySelector('.story-toolbar');
const actions = toolbar.querySelector('.story-actions');
const dialog = document.querySelector('.story-dialog');
const closeButton = dialog.querySelector('.story-close');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const mouseHover = matchMedia('(hover: hover) and (pointer: fine)');
const pauseButton = document.createElement('button');
pauseButton.type = 'button';
pauseButton.className = 'story-pause';
actions.insertBefore(pauseButton, actions.querySelector('.story-next'));
let onScreen = false;
let hover = false;
let touching = false;
let keyboardInteraction = false;
let paused = false;
let resumeAfter = 0;
let lastTime = 0;
let frame = 0;
let offset = 0;
let opener = null;
let cycle = 0;
let start = 0;
let stride = 0;
const speed = 0.034; // pixels per millisecond, stable at any refresh rate

function makeCopies() {
  return cards.map((card, index) => {
    const copy = card.cloneNode(true);
    copy.classList.add('story-copy');
    copy.dataset.story = index;
    copy.tabIndex = -1;
    copy.setAttribute('aria-hidden', 'true');
    return copy;
  });
}

const leading = makeCopies();
const trailing = makeCopies();
row.prepend(...leading);
row.append(...trailing);

function measure() {
  if (reduce.matches) {
    start = 0;
    cycle = 0;
  } else {
    // Include each complete set of cards and every inter-card gap.
    cycle = trailing[0].getBoundingClientRect().left - cards[0].getBoundingClientRect().left;
    start = cards[0].getBoundingClientRect().left - leading[0].getBoundingClientRect().left;
  }
  stride = cards[1].getBoundingClientRect().left - cards[0].getBoundingClientRect().left;
}

function normalize(position) {
  if (reduce.matches || cycle <= 0) return position;
  return start + ((position - start) % cycle + cycle) % cycle;
}

function updatePauseButton() {
  pauseButton.hidden = reduce.matches;
  pauseButton.textContent = paused ? '播放輪播' : '暫停輪播';
  pauseButton.setAttribute('aria-label', paused ? '播放客戶見證輪播' : '暫停客戶見證輪播');
}

function move(time) {
  const elapsed = lastTime ? Math.min(time - lastTime, 40) : 0;
  lastTime = time;
  const focused = document.activeElement;
  const keyboardFocus = keyboardInteraction && (strip.contains(focused) || actions.contains(focused));
  if (time >= resumeAfter && !touching && !hover && !keyboardFocus && !paused && !dialog.open && cycle > 0) {
    if (Math.abs(strip.scrollLeft - offset) > 2) offset = strip.scrollLeft;
    offset = normalize(offset + elapsed * speed);
    strip.scrollLeft = offset;
  } else {
    offset = strip.scrollLeft;
  }
  frame = requestAnimationFrame(move);
}

function refreshPlayback() {
  const active = !reduce.matches && onScreen && !document.hidden;
  if (active && !frame) {
    offset = strip.scrollLeft;
    frame = requestAnimationFrame(move);
  } else if (!active && frame) {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
  }
}

function adjustMotion() {
  const fraction = cycle > 0 ? (normalize(strip.scrollLeft) - start) / cycle : 0;
  measure();
  offset = reduce.matches ? 0 : start + fraction * cycle;
  strip.scrollLeft = offset;
  updatePauseButton();
  refreshPlayback();
}

function shift(direction) {
  if (!stride) return;
  resumeAfter = performance.now() + 1500;
  const here = normalize(strip.scrollLeft);
  const first = reduce.matches ? 0 : start;
  const index = (here - first) / stride;
  const next = direction > 0 ? Math.floor(index + .08) + 1 : Math.ceil(index - .08) - 1;
  let left = first + next * stride;
  if (reduce.matches) {
    const end = strip.scrollWidth - strip.clientWidth;
    if (direction > 0 && here >= end - 2) left = 0;
    if (direction < 0 && here <= 2) left = end;
  } else {
    strip.scrollLeft = here;
  }
  if (reduce.matches) strip.scrollLeft = left;
  else { try { strip.scrollTo({ left, behavior: 'smooth' }); } catch { strip.scrollLeft = left; } }
}

document.documentElement.classList.add('js-stories');
toolbar.hidden = false;
adjustMotion();
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    refreshPlayback();
  }).observe(strip);
} else { onScreen = true; refreshPlayback(); }
if ('ResizeObserver' in window) new ResizeObserver(adjustMotion).observe(strip);
else window.addEventListener('resize', adjustMotion);
if (reduce.addEventListener) reduce.addEventListener('change', adjustMotion);
else if (reduce.addListener) reduce.addListener(adjustMotion);
document.addEventListener('visibilitychange', refreshPlayback);
strip.addEventListener('pointerenter', event => {
  if (mouseHover.matches && event.pointerType === 'mouse') hover = true;
});
strip.addEventListener('pointerleave', () => { hover = false; });
document.addEventListener('keydown', () => { keyboardInteraction = true; });
document.addEventListener('pointerdown', () => { keyboardInteraction = false; }, {passive:true});
strip.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'mouse') { touching = true; hover = false; }
});
strip.addEventListener('touchstart', () => { touching = true; hover = false; keyboardInteraction = false; }, { passive: true });
strip.addEventListener('touchmove', () => { touching = true; resumeAfter = performance.now() + 2200; }, { passive: true });
function endTouch() {
  if (!touching) return;
  touching = false;
  resumeAfter = performance.now() + 2200;
}
document.addEventListener('pointerup', endTouch);
document.addEventListener('pointercancel', endTouch);
document.addEventListener('touchend', endTouch, {passive:true});
document.addEventListener('touchcancel', endTouch, {passive:true});
strip.addEventListener('wheel', () => { resumeAfter = performance.now() + 2200; }, { passive: true });
toolbar.querySelector('.story-prev').addEventListener('click', () => shift(-1));
toolbar.querySelector('.story-next').addEventListener('click', () => shift(1));
pauseButton.addEventListener('click', () => {
  paused = !paused;
  updatePauseButton();
  if (!paused) {
    offset = strip.scrollLeft;
    resumeAfter = performance.now();
  }
});

row.addEventListener('click', event => {
  const target = event.target.closest('.story-preview');
  if (!target) return;
  opener = target.classList.contains('story-copy') ? cards[Number(target.dataset.story)] : target;
  if (opener !== target) {
    strip.scrollLeft += opener.offsetLeft - target.offsetLeft;
  }
  const selectedIndex = cards.indexOf(opener);
  for (const [index, card] of cards.entries()) {
    for (const item of [card, leading[index], trailing[index]]) {
      item.classList.toggle('is-selected', index === selectedIndex);
    }
  }
  dialog.querySelector('h3').textContent = opener.querySelector('.story-title').textContent;
  dialog.querySelector('.story-dialog-quote').textContent = opener.querySelector('.story-excerpt').textContent;
  dialog.querySelector('.story-dialog-byline').textContent = opener.querySelector('.story-byline').textContent;
  dialog.showModal();
  closeButton.focus();
});
closeButton.addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  opener?.focus({ preventScroll: true });
  resumeAfter = performance.now() + 1800;
});
