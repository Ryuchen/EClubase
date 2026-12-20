const pages = [...document.querySelectorAll('[data-screen]')];
const dock = document.querySelector('#app-dock');
const topbar = document.querySelector('#app-topbar');
const compactTitle = document.querySelector('#compact-title');
const welcomeSheet = document.querySelector('#welcome-offers');
const detailSheet = document.querySelector('#detail-sheet');
const detailScroll = document.querySelector('#detail-scroll');
const productVersions = document.querySelector('#product-versions');
const productJumps = document.querySelector('#product-jumps');
const searchSheet = document.querySelector('#search-sheet');
const searchInput = document.querySelector('#club-search');
const searchResults = document.querySelector('#search-results');
const searchClear = document.querySelector('#search-clear');
const benefitNav = document.querySelector('#benefit-nav');
const activityKinds = document.querySelector('#activity-kinds');
const activityPeriods = document.querySelector('#activity-periods');
const activityFeeds = [...activityPage.querySelectorAll('[data-activity-kind]')];
const activityEntries = [...activityPage.querySelectorAll('details[data-activity]')];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const routeNames = {
  home: 'home', top: 'home', evergreen: 'home', catalog: 'catalog',
  prices: 'catalog', 'pc-prices': 'catalog', 'mobile-prices': 'catalog',
  updates: 'updates', benefits: 'benefits', points: 'benefits', recharge: 'benefits',
  guide: 'guide',
};

function setCurrent(links, predicate, attributeValue = 'true') {
  links.forEach((link) => {
    if (predicate(link)) link.setAttribute('aria-current', attributeValue);
    else link.removeAttribute('aria-current');
  });
}

// Lucian UX/UI Prompt #416 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#416
function moveIndicator(group, index) {
  const previous = Number(group.style.getPropertyValue('--segment'));
  group.style.setProperty('--segment', index);
  if (previous !== index) group.dataset.travel = index > previous ? 'forward' : 'backward';
  return Math.sign(index - previous);
}

function slidePanel(panel, direction) {
  if (!direction || reducedMotion.matches || !panel.animate) return;
  for (const animation of panel.getAnimations()) animation.cancel();
  panel.animate([
    { opacity: .58, transform: `translateX(${direction * 8}px)` },
    { opacity: 1, transform: 'none' },
  ], { duration: 230, easing: 'cubic-bezier(.22, 1, .36, 1)' });
}

let titleObserver;
function observeTitle(heading) {
  titleObserver?.disconnect();
  const height = topbar.getBoundingClientRect().height;
  const syncTitle = () => topbar.classList.toggle('is-compact', heading.getBoundingClientRect().bottom <= height);
  syncTitle();
  if (!('IntersectionObserver' in window)) return;
  titleObserver = new IntersectionObserver(syncTitle, { rootMargin: `-${height}px 0px 0px` });
  titleObserver.observe(heading);
}

// 旧书签沿用原平台、难度及套餐定位，浏览器地址统一回到商品目录。
function redirectPriceBookmark(route, requestedMode, reference) {
  const platform = { 'pc-prices': 'pc', 'mobile-prices': 'mobile', prices: 'pc' }[route];
  const mode = priceModeKeys.includes(requestedMode) ? requestedMode : 'all';
  let product;
  if (reference) {
    const originalPlatform = platform;
    const originalMode = mode === 'all' ? 'absolute' : mode;
    const group = kookPriceGroups[originalPlatform][priceModeKeys.indexOf(originalMode)];
    const id = /^\d{1,2}$/.test(reference) ? group.tables[Number(reference)]?.post : reference;
    const currentId = variantByKey.get(id)?.id ?? id;
    product = catalogVariants.find((entry) => entry.id === currentId && entry.platform === originalPlatform && entry.mode === originalMode);
  }
  setCatalogFilters(product?.game, platform, product?.category);
  history.replaceState(history.state, '', '#catalog');
  return product;
}

function renderActivities(key, requestedPeriod) {
  const entry = activityEntries.find((item) => item.dataset.activity === key);
  const feed = entry?.closest('[data-activity-kind]');
  const kind = feed?.dataset.activityKind || (key === 'notices' ? 'notices' : 'events');
  const period = feed?.dataset.activityPeriod || (key === 'limited' || requestedPeriod === 'limited' ? 'limited' : 'evergreen');
  for (const list of activityFeeds) list.hidden = list.dataset.activityKind !== kind || list.dataset.activityPeriod !== period;

  const kindLinks = [...activityKinds.children];
  for (const link of kindLinks) link.href = `#updates/${link.dataset.kind}/${period}`;
  for (const link of activityPeriods.children) link.href = `#updates/${kind}/${link.dataset.period}`;
  setCurrent(kindLinks, (link) => link.dataset.kind === kind);
  setCurrent([...activityPeriods.children], (link) => link.dataset.period === period);
  moveIndicator(activityKinds, kindLinks.findIndex((link) => link.dataset.kind === kind));

  const expanded = activityPage.querySelector('details[open]');
  if (expanded && expanded !== entry) expanded.open = false;
  if (entry) entry.open = true;
  return entry;
}

function renderRoute(initial = false) {
  const [route = 'home', modePart, tablePart] = location.hash.slice(1).split('/');
  const screen = Object.hasOwn(routeNames, route) ? routeNames[route] : 'home';
  const active = pages.find((page) => page.dataset.screen === screen);
  const sameScreen = !active.hidden;
  let linkedProduct;
  for (const page of pages) page.hidden = page !== active;
  if (screen === 'guide') renderServiceContacts();
  if (screen === 'home') {
    loadFeatureArtwork(featureCards[selectedFeature()]);
    renderHomePicks();
  }
  if (screen === 'catalog') {
    if (route !== 'catalog') linkedProduct = redirectPriceBookmark(route, modePart, tablePart);
    else {
      const gameRoute = modePart === 'other' ? 'lol' : modePart;
      if (modePart === 'other') history.replaceState(history.state, '', '#catalog/lol');
      const tab = [...catalogGame.querySelectorAll('input')].find((input) => input.dataset.route === gameRoute);
      setCatalogFilters(tab?.value);
    }
  }
  const dockLinks = [...dock.querySelectorAll('[data-dock]')];
  setCurrent(dockLinks, (link) => link.dataset.dock === screen, 'page');
  moveIndicator(dock, dockLinks.findIndex((link) => link.dataset.dock === screen));

  if (screen === 'benefits') {
    const links = [...benefitNav.children];
    const current = links.some((link) => link.dataset.benefitLink === route) ? route : 'recharge';
    const direction = moveIndicator(benefitNav, links.findIndex((link) => link.dataset.benefitLink === current));
    setCurrent(links, (link) => link.dataset.benefitLink === current);
    for (const pane of active.querySelectorAll('[data-benefit-pane]')) pane.hidden = pane.dataset.benefitPane !== current;
    if (sameScreen) slidePanel(document.querySelector(`[data-benefit-pane="${current}"]`), direction);
  }

  const title = active.querySelector('h1');
  compactTitle.textContent = title.textContent;
  document.title = screen === 'home' ? '兴安电竞 · 俱乐部' : `兴安电竞 · ${title.textContent}`;
  let target;
  if (route === 'evergreen') target = document.getElementById('evergreen');
  else if (screen === 'updates') target = renderActivities(modePart, tablePart);
  else if (screen === 'guide' && modePart) {
    const section = { contact: 'service-contact', order: 'order-guide', aftercare: 'aftercare-guide' }[modePart];
    if (section) target = document.getElementById(section);
  }
  if (target) {
    target.scrollIntoView({ block: 'start' });
    target.querySelector('summary, h2, h3, h4')?.focus({ preventScroll: true });
  } else if (!initial) {
    window.scrollTo(0, 0);
    if (!(screen === 'updates' && sameScreen && document.activeElement?.closest('#updates nav'))) {
      title.focus({ preventScroll: true });
    }
  }
  observeTitle(title);
  if (linkedProduct) {
    const showProduct = () => {
      if (location.hash === '#catalog') openProduct(versionKey(linkedProduct));
    };
    if (initial || welcomeSheet.open) welcomeSheet.addEventListener('close', showProduct, { once: true });
    else showProduct();
  }
}

window.addEventListener('hashchange', () => renderRoute());
window.addEventListener('resize', () => observeTitle(document.querySelector('[data-screen]:not([hidden]) h1')));
document.querySelector('#skip-content').addEventListener('click', (event) => {
  event.preventDefault();
  document.querySelector('[data-screen]:not([hidden]) h1').focus();
});

for (const group of [dock, benefitNav, activityKinds, activityPeriods]) {
  group.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const links = [...group.querySelectorAll('a')];
    const index = links.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    if (event.key === 'Home') links[0].focus();
    else if (event.key === 'End') links.at(-1).focus();
    else {
      const step = event.key === 'ArrowRight' ? 1 : -1;
      links[(index + step + links.length) % links.length].focus();
    }
  });
}

// Lucian UX/UI Prompt #001 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/
const contactLink = document.querySelector('.contact-link');
function placeContactLight(event) {
  const rect = contactLink.getBoundingClientRect();
  contactLink.style.setProperty('--light-x', `${100 * (event.clientX - rect.left) / rect.width}%`);
  contactLink.style.setProperty('--light-y', `${100 * (event.clientY - rect.top) / rect.height}%`);
}
contactLink.addEventListener('pointermove', placeContactLight, { passive: true });
contactLink.addEventListener('pointerdown', placeContactLight, { passive: true });

const track = document.querySelector('#feature-track');
const featureCards = [...track.children];
const dots = featureCards.map((card, index) => {
  const dot = document.createElement('button');
  dot.type = 'button';
  dot.setAttribute('aria-label', card.querySelector('h2').textContent);
  dot.setAttribute('aria-pressed', String(index === 0));
  return dot;
});
document.querySelector('.feature-dots').replaceChildren(...dots);
const featureArrows = [...document.querySelectorAll('[data-feature-step]')];

function loadFeatureArtwork(card) {
  const image = card.querySelector('.feature-art[data-src]');
  if (!image) return;
  for (const source of card.querySelectorAll('picture source[data-srcset]')) {
    source.srcset = source.dataset.srcset;
    delete source.dataset.srcset;
  }
  if (image.dataset.srcset) image.srcset = image.dataset.srcset;
  image.src = image.dataset.src;
  delete image.dataset.src;
  delete image.dataset.srcset;
}

if ('IntersectionObserver' in window) {
  const artworkObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.intersectionRatio < 0.2) continue;
      loadFeatureArtwork(entry.target);
      artworkObserver.unobserve(entry.target);
    }
  }, { root: track, threshold: 0.2 });
  featureCards.forEach((card) => artworkObserver.observe(card));
}

function selectedFeature() {
  const left = track.getBoundingClientRect().left;
  return featureCards.reduce((nearest, card, index) =>
    Math.abs(card.getBoundingClientRect().left - left) < Math.abs(featureCards[nearest].getBoundingClientRect().left - left)
      ? index : nearest, 0);
}

function selectFeature(index) {
  const card = featureCards[index];
  if (!card) return;
  loadFeatureArtwork(card);
  const offset = card.getBoundingClientRect().left - track.getBoundingClientRect().left;
  track.scrollBy({ left: offset, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
}

const carousel = track.closest('.feature-carousel');
let rotationTimer;
let pointerHeld = false;

function scheduleRotation() {
  clearTimeout(rotationTimer);
  if (reducedMotion.matches || document.hidden) return;
  rotationTimer = setTimeout(() => {
    const rect = track.getBoundingClientRect();
    const focused = carousel.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    if (rect.height && rect.bottom > 0 && rect.top < innerHeight && !document.querySelector('dialog[open]') &&
        !pointerHeld && !focused && !(matchMedia('(hover: hover)').matches && carousel.matches(':hover'))) {
      selectFeature((selectedFeature() + 1) % featureCards.length);
    }
    scheduleRotation();
  }, 5500);
}
reducedMotion.addEventListener('change', scheduleRotation);
carousel.addEventListener('pointerdown', () => { pointerHeld = true; });
for (const event of ['pointerup', 'pointercancel']) {
  window.addEventListener(event, () => { if (pointerHeld) { pointerHeld = false; scheduleRotation(); } });
}
document.addEventListener('visibilitychange', scheduleRotation);
document.addEventListener('close', scheduleRotation, true);
window.addEventListener('hashchange', scheduleRotation);
scheduleRotation();

dots.forEach((dot, index) => dot.addEventListener('click', () => selectFeature(index)));
featureArrows.forEach((arrow) => arrow.addEventListener('click', () => selectFeature(selectedFeature() + Number(arrow.dataset.featureStep))));
track.addEventListener('scroll', () => {
  const index = selectedFeature();
  loadFeatureArtwork(featureCards[index]);
  dots.forEach((dot, i) => dot.setAttribute('aria-pressed', String(i === index)));
  featureArrows[0].disabled = index === 0;
  featureArrows[1].disabled = index === featureCards.length - 1;
}, { passive: true });
track.addEventListener('keydown', (event) => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  if (event.key === 'Home') selectFeature(0);
  else if (event.key === 'End') selectFeature(featureCards.length - 1);
  else selectFeature(selectedFeature() + (event.key === 'ArrowRight' ? 1 : -1));
});

// Lucian UX/UI Prompt #339 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#339
let featureDrag;
track.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'mouse' || event.button !== 0 || event.target.closest('a, button')) return;
  featureDrag = { x: event.clientX, left: track.scrollLeft, lastX: event.clientX, at: event.timeStamp, velocity: 0 };
  track.setPointerCapture(event.pointerId);
});
track.addEventListener('pointermove', (event) => {
  if (!featureDrag) return;
  const delta = event.clientX - featureDrag.x;
  if (Math.abs(delta) < 5 && !track.classList.contains('is-dragging')) return;
  const elapsed = event.timeStamp - featureDrag.at;
  if (elapsed > 0) featureDrag.velocity = (event.clientX - featureDrag.lastX) / elapsed;
  featureDrag.lastX = event.clientX;
  featureDrag.at = event.timeStamp;
  track.classList.add('is-dragging');
  track.scrollLeft = featureDrag.left - delta;
});
function endFeatureDrag(event) {
  if (!featureDrag) return;
  const moving = track.classList.contains('is-dragging');
  const velocity = event.type === 'pointerup' && event.timeStamp - featureDrag.at < 85 ? featureDrag.velocity : 0;
  const offset = Math.max(-track.clientWidth * .55, Math.min(track.clientWidth * .55, velocity * 130));
  const goal = track.scrollLeft - offset;
  const start = featureCards[0].offsetLeft;
  const nearest = featureCards.reduce((index, card, candidate) =>
    Math.abs(card.offsetLeft - start - goal) < Math.abs(featureCards[index].offsetLeft - start - goal) ? candidate : index, 0);
  featureDrag = null;
  track.classList.remove('is-dragging');
  if (moving) selectFeature(nearest);
}
track.addEventListener('pointerup', endFeatureDrag);
track.addEventListener('pointercancel', endFeatureDrag);

function textList(lines, className = 'detail-list') {
  const list = document.createElement('ul');
  list.className = className;
  list.append(...lines.map((text) => elementWithText('li', '', text)));
  return list;
}

const grip = document.querySelector('#sheet-grip');
const sheetSizes = [36, 68, 91];
let sheetLevel = 1;

function setSheetHeight(level) {
  sheetLevel = level;
  detailSheet.style.setProperty('--sheet-height', `${sheetSizes[level]}dvh`);
  const label = ['简览', '半屏', '全屏'][level];
  grip.setAttribute('aria-label', `调整详情高度，当前${label}`);
}

const coverButton = document.querySelector('#detail-cover-button');
const detailCover = document.querySelector('#detail-cover');
coverButton.addEventListener('click', () => openPosterViewer(detailCover, detailCover.alt));

function setDetailPrice(label) {
  const box = document.querySelector('#detail-value');
  box.hidden = !label;
  if (label) renderPriceLabel(box, label);
  else box.replaceChildren();
}

function showDetail({ title, meta, content, action, product, filters, price, focusFilter }) {
  const wasOpen = detailSheet.open;
  detailSheet.classList.toggle('product-sheet', Boolean(product));
  productJumps.hidden = !product;
  productVersions.hidden = !product;
  productVersions.replaceChildren(...(filters ? [filters] : []));
  document.querySelector('#detail-title').textContent = title;
  document.querySelector('#detail-meta').textContent = meta;
  coverButton.hidden = !product;
  setDetailPrice(price);
  if (product) {
    detailCover.src = product.cover;
    detailCover.alt = title + ' · 商品封面';
    coverButton.setAttribute('aria-label', '放大' + title + '的商品封面');
  } else {
    detailCover.removeAttribute('src');
  }
  detailScroll.replaceChildren(content);
  document.querySelector('#detail-footer').replaceChildren(action);
  if (!wasOpen) {
    setSheetHeight(product ? 2 : 1);
    detailSheet.showModal();
  } else {
    const focusTarget = focusFilter && productVersions.querySelector(`[data-filter="${focusFilter}"] :is([aria-pressed="true"], select)`);
    (focusTarget || document.querySelector('#detail-title')).focus({ preventScroll: true });
    const strip = focusTarget?.parentElement;
    if (strip?.classList.contains('tier-cards') && strip.scrollWidth > strip.clientWidth) {
      const offset = focusTarget.getBoundingClientRect().right - strip.getBoundingClientRect().right;
      if (offset > 0) strip.scrollLeft += offset + 2;
    }
  }
  detailScroll.scrollTop = 0;
  if (product) setCurrent([...productJumps.children], (button) => button.getAttribute('aria-controls') === detailScroll.firstElementChild.id, 'location');
}

function productSection(id, title) {
  const section = document.createElement('section');
  section.className = 'product-section';
  section.id = id;
  const heading = elementWithText('h3', 'product-section-title', title);
  heading.id = id + '-title';
  heading.tabIndex = -1;
  section.setAttribute('aria-labelledby', heading.id);
  section.append(heading);
  return section;
}

productJumps.addEventListener('click', (event) => {
  const button = event.target.closest('button[aria-controls]');
  if (!button) return;
  const section = document.getElementById(button.getAttribute('aria-controls'));
  detailScroll.scrollTop += section.getBoundingClientRect().top - detailScroll.getBoundingClientRect().top - 8;
  section.querySelector('h3').focus({ preventScroll: true });
});
detailScroll.addEventListener('scroll', () => {
  if (productJumps.hidden) return;
  const sections = [...detailScroll.children];
  if (!sections.length) return;
  const start = detailScroll.getBoundingClientRect().top + 12;
  const atEnd = detailScroll.scrollTop > 0 && detailScroll.scrollHeight - detailScroll.clientHeight - detailScroll.scrollTop < 2;
  const current = atEnd ? sections.at(-1) : sections.filter((section) => section.getBoundingClientRect().top <= start).at(-1) || sections[0];
  setCurrent([...productJumps.children], (button) => button.getAttribute('aria-controls') === current.id, 'location');
}, { passive: true });

function detailFilter(key, title, values, active, onSelect) {
  const group = elementWithText('div', 'detail-filter', '');
  group.dataset.filter = key;
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', title);
  group.append(elementWithText('span', 'filter-title', title));
  if (values.length === 1) {
    group.append(elementWithText('span', 'filter-value', values[0].label));
    return group;
  }
  const choices = elementWithText('div', 'segmented filter-choices', '');
  choices.style.setProperty('--segments', values.length);
  moveIndicator(choices, values.findIndex(value => value.key === active));
  for (const { key: value, label } of values) {
    const button = elementWithText('button', 'filter-choice', label);
    button.type = 'button';
    button.setAttribute('aria-pressed', String(value === active));
    button.addEventListener('click', () => { if (value !== active) onSelect(value); });
    choices.append(button);
  }
  group.append(choices);
  return group;
}

function rateFacts({ table, column, row }) {
  const priceHeading = table.columns[column];
  return table.columns.flatMap((heading, index) => {
    if (index <= column || heading.includes('（元') || row[index] === '—' || row[index] == null) return [];
    const guarantee = heading.match(/^(T\d+) 保障$/);
    if (guarantee && !priceHeading.startsWith(guarantee[1] + '（')) return [];
    return [{ heading, value: rateField(heading, row[index]) }];
  });
}

function playName({ table, row }) {
  return /^(玩法|项目|模式|挑战|路线|班型|陪法|地图)$/.test(table.columns[0]) &&
    typeof row[0] === 'string' ? row[0] : '';
}

function tierPicker(options, selected, onSelect) {
  const group = elementWithText('div', 'detail-filter tier-filter', '');
  group.dataset.filter = 'tier';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-labelledby', 'tier-label');
  const label = elementWithText('label', 'filter-title', '档位');
  label.id = 'tier-label';
  group.append(label);

  if (options.length <= 6 && options.every(option => option.table === selected.table)) {
    const cards = elementWithText('div', 'tier-cards', '');
    for (const option of options) {
      const single = options.length === 1;
      const card = elementWithText(single ? 'div' : 'button', 'tier-card', '');
      if (!single) {
        card.type = 'button';
        card.setAttribute('aria-pressed', String(option === selected));
        card.addEventListener('click', () => { if (option !== selected) onSelect(option.key); });
      }
      card.append(elementWithText('span', 'tier-name', option.label),
        elementWithText('strong', 'tier-price', option.price));
      cards.append(card);
    }
    group.append(cards);
  } else {
    const select = document.createElement('select');
    select.id = 'detail-tier-select';
    label.htmlFor = select.id;
    let previousGroup, parent;
    for (const option of options) {
      const name = playName(option);
      const groupName = option.table.name === '海报档位' ? name : option.table.name;
      if (groupName !== previousGroup) {
        previousGroup = groupName;
        parent = select;
        if (groupName) {
          parent = document.createElement('optgroup');
          parent.label = groupName;
          select.append(parent);
        }
      }
      const caption = [option.label, option.price].filter(Boolean).join(' · ');
      parent.append(new Option(caption, option.key));
    }
    select.value = selected.key;
    select.addEventListener('change', () => onSelect(select.value));
    if (selected.table.name !== '海报档位') label.append(elementWithText('span', 'tier-group-name', selected.table.name));
    const field = elementWithText('div', 'tier-select-field', '');
    const current = elementWithText('span', 'tier-current', '');
    current.setAttribute('aria-hidden', 'true');
    current.append(elementWithText('span', 'tier-name', selected.label), elementWithText('strong', 'tier-price', selected.price));
    current.insertAdjacentHTML('beforeend', iconMarkup('chevron'));
    field.append(current, select);
    group.append(field);
  }

  const facts = elementWithText('ul', 'tier-facts', '');
  for (const { value } of rateFacts(selected)) {
    if (value !== selected.label) facts.append(elementWithText('li', '', value));
  }
  if (facts.childElementCount) group.append(facts);
  return group;
}

function versionPicker(entry, mode, options, selected) {
  const versions = productFamilies.get(familyKey(entry));
  const controls = document.createDocumentFragment();
  const platformOptions = Object.entries(platforms)
    .filter(([platform]) => versions.some(v => v.platform === platform))
    .map(([key, label]) => ({ key, label }));
  const onPlatform = (platform) => {
    const available = versions.filter(v => v.platform === platform);
    const target = available.find(v => detailModes(v).includes(mode)) || available[0];
    openProduct(versionKey(target), { mode, focusFilter: 'platform' });
  };
  controls.append(detailFilter('platform', '平台', platformOptions, entry.platform, onPlatform));

  const modes = new Map();
  for (const version of versions.filter(v => v.platform === entry.platform)) {
    for (const choice of detailModes(version)) modes.set(choice, version);
  }
  if (modes.size > 1 || mode !== 'companion') {
    const order = ['secret', 'absolute', 'package', 'companion'];
    const values = order.filter(key => modes.has(key)).map(key => ({ key, label: modeNames[key] || '包天' }));
    controls.append(detailFilter('mode', modes.has('package') ? '模式' : '难度', values, mode, (value) => {
      openProduct(versionKey(modes.get(value)), { mode: value, focusFilter: 'mode' });
    }));
  }
  if (options.length) controls.append(tierPicker(options, selected, tier => {
    openProduct(versionKey(entry), { mode, tier, focusFilter: 'tier' });
  }));
  return controls;
}

function productGuideContent(entry, options, selected) {
  const section = productSection('product-how', '玩法说明');
  if (entry.category) {
    const taxonomy = elementWithText('p', 'product-taxonomy', entry.category);
    taxonomy.prepend(elementWithText('span', 'sr-only', '订单分类：'));
    section.append(taxonomy);
  }
  const intro = entry.summary || '玩法目标和计入条件见本版本海报。';
  section.append(elementWithText('p', 'play-intro', intro));
  if (entry.rules) {
    const rules = elementWithText('dl', 'play-rules', '');
    for (const [label, value] of entry.rules) {
      const row = document.createElement('div');
      row.append(elementWithText('dt', '', label), elementWithText('dd', '', value));
      rules.append(row);
    }
    section.append(rules);
  }

  const groups = new Map();
  for (const option of options) {
    const name = playName(option);
    const facts = rateFacts(option);
    const hasRule = facts.some(({ heading }) => !/^(?:基础|累计|超额累计|交付)?保底（万）$/.test(heading));
    if (!name && !hasRule) continue;
    const heading = name || (option.table.name === '海报档位' ? '' : option.table.name);
    const label = option.label === name ? '' : option.label;
    const knownRules = facts.map(({ value }) => value).filter(value => value !== label);
    if (!groups.has(heading)) groups.set(heading, []);
    groups.get(heading).push({ label, option, facts: knownRules });
  }
  if (groups.size) {
    const list = elementWithText('div', 'play-options', '');
    const guideNotes = currentEdition(entry)?.playNotes;
    for (const [heading, rows] of groups) {
      const group = elementWithText('div', 'play-option', '');
      if (heading) group.append(elementWithText('h4', '', heading));
      if (guideNotes?.[heading]) group.append(elementWithText('p', 'play-option-note', guideNotes[heading]));
      const tiers = document.createElement('ul');
      for (const { label, option, facts } of rows) {
        const row = elementWithText('li', 'play-tier', '');
        if (option === selected) row.classList.add('is-selected');
        const content = elementWithText('span', 'play-tier-content', '');
        const name = heading && label.startsWith(heading + ' · ') ? label.slice(heading.length + 3) : label;
        if (name) content.append(elementWithText('strong', '', name));
        if (facts.length) content.append(elementWithText('span', 'play-tier-facts', facts.join(' · ')));
        row.append(content, elementWithText('strong', 'play-tier-price', option.price));
        tiers.append(row);
      }
      list.append(group);
      group.append(tiers);
    }
    section.append(list);
  }
  return section;
}

function productOrderContent(entry, tables, selected) {
  const section = productSection('product-order', '下单须知');
  const notes = currentEdition(entry)?.order || [entry.orderNote || `请向接待核对「${familyName(entry)}」${productContext(entry)}版本的结单条件。`];
  if (notes.length > 1) section.append(textList(notes));
  else section.append(elementWithText('p', 'order-instruction', notes[0]));
  for (const note of [currentEdition(entry)?.notice, selected?.table.note]) {
    if (note) section.append(elementWithText('p', 'channel-note', note));
  }
  for (const table of tables.filter(table => table.supplement)) section.append(renderPriceTable(table));
  return section;
}

function openProduct(key, { mode, tier, focusFilter } = {}) {
  const entry = variantByKey.get(key);
  if (!entry) return;
  const modes = detailModes(entry);
  if (!modes.includes(mode)) mode = modes[0];
  const tables = detailRateTables(entry, mode);
  const options = selectableRates(tables);
  const selected = options.find(option => option.key === tier) || options[0];
  const filters = versionPicker(entry, mode, options, selected);
  const context = productContext(entry, mode);
  const price = entry.consultOnly ? entry.price : selected?.price || entry.price;
  const content = document.createDocumentFragment();
  content.append(productGuideContent(entry, options, selected), productPriceContent(entry), productOrderContent(entry, tables, selected));
  const contact = elementWithText('button', 'primary-button', entry.consultOnly ? '仅咨询与查单' : '咨询与点单');
  contact.type = 'button';
  contact.dataset.openContact = 'order';
  contact.dataset.productKey = versionKey(entry);
  const tableName = selected && selected.table.name !== '海报档位' ? selected.table.name : '';
  contact.dataset.orderSelection = [entry.game, context, tableName, selected?.label, price].filter(Boolean).join(' · ');
  contact.setAttribute('aria-haspopup', 'dialog');
  contact.insertAdjacentHTML('beforeend', iconMarkup('arrow'));
  showDetail({ title: familyName(entry), meta: [entry.game, context].filter(Boolean).join(' · '),
    content, action: contact, product: entry, filters, price, focusFilter });
}

const welcomeNext = document.getElementById('welcome-next');
welcomeNext.addEventListener('click', () => {
  const title = document.getElementById('welcome-title');
  const firstPage = document.getElementById('welcome-art');
  const secondPage = firstPage.cloneNode(false);
  secondPage.append(kookPosterGallery('recharge', '充值福利海报', 'eager'));
  firstPage.replaceWith(secondPage);
  title.textContent = '充值福利，第 2 页，共 2 页';
  welcomeNext.hidden = true;
  document.getElementById('welcome-continue').hidden = false;
  title.focus({ preventScroll: true });
});

for (const sheet of [detailSheet, searchSheet, welcomeSheet, contactSheet]) {
  sheet.addEventListener('click', (event) => { if (event.target === sheet) sheet.close(); });
}
welcomeSheet.addEventListener('close', releasePagePosters, { once: true });

detailSheet.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (!link) return;
  detailSheet.close();
  if (location.hash === link.hash) {
    event.preventDefault();
    renderRoute();
  }
});

grip.addEventListener('click', () => {
  if (suppressGripClick) return;
  setSheetHeight((sheetLevel + 1) % sheetSizes.length);
});

let drag = null;
let suppressGripClick = false;
grip.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  const minimum = Math.max(parseFloat(getComputedStyle(detailSheet).minHeight), innerHeight * sheetSizes[0] / 100);
  drag = { start: event.clientY, height: detailSheet.getBoundingClientRect().height, minimum, delta: 0 };
  suppressGripClick = false;
  grip.setPointerCapture(event.pointerId);
});

grip.addEventListener('pointermove', (event) => {
  if (!drag) return;
  drag.delta = drag.start - event.clientY;
  if (Math.abs(drag.delta) < 7 && !suppressGripClick) return;
  suppressGripClick = true;
  detailSheet.classList.add('is-dragging');
  const height = drag.height + drag.delta;
  const largest = innerHeight * sheetSizes.at(-1) / 100;
  const bounded = Math.max(drag.minimum, Math.min(largest, height));
  detailSheet.style.setProperty('--sheet-height', `${bounded + (height - bounded) * .25}px`);
});

function endSheetDrag(event) {
  if (!drag) return;
  detailSheet.classList.remove('is-dragging');
  if (event.type === 'pointerup' && suppressGripClick && Math.abs(drag.delta) > 24) {
    if (drag.delta < 0 && sheetLevel === 0) detailSheet.close();
    else setSheetHeight(Math.max(0, Math.min(sheetSizes.length - 1, sheetLevel + Math.sign(drag.delta))));
  } else setSheetHeight(sheetLevel);
  drag = null;
  setTimeout(() => { suppressGripClick = false; }, 0);
}

grip.addEventListener('pointerup', endSheetDrag);
grip.addEventListener('pointercancel', endSheetDrag);

const quickSearch = [
  { title: '全部商品', meta: '按游戏、平台和玩法筛选', href: '#catalog', icon: 'grid' },
  { title: '公告', meta: '活动与通知 · 常驻与限时', keywords: '活动上新', href: '#updates', icon: 'spark' },
  { title: '积分福利', meta: '签到 · 礼物兑换', href: '#points', icon: 'gift' },
  { title: '充值福利', meta: '预存 · VIP · 优惠券', href: '#recharge', icon: 'wallet' },
  { title: '点单须知', meta: '下单流程与服务约定', href: '#guide/order', icon: 'guide' },
];

const searchData = [
  ...quickSearch,
  { title: '英雄联盟', meta: '单双排 · 海斗 · 代练', keywords: 'LOL', href: '#catalog/lol', icon: 'play' },
  { title: '瓦罗兰特', meta: '瓦陪 · 技术陪玩 · 教学陪玩', keywords: '无畏契约', href: '#catalog/valorant', icon: 'play' },
  { title: '企业微信客服', meta: '商品咨询、充值与售后', keywords: '企微 微信客服 联系客服', external: wecomSupportUrl, icon: 'help' },
  { title: '兴安电竞点单群', meta: '微信扫码进群点单', keywords: '下单群 入群 群二维码', orderGroup: true, icon: 'chat' },
  { title: 'KOOK 下单大厅', meta: '兴安电竞 9377 · 点单接待', external: kookLobbyUrl, icon: 'chat' },
  { title: '售后保障', meta: '退款、赔付与售后说明', href: '#guide/aftercare', icon: 'guide' },
  ...activityEntries.map((item) => {
    const { activityKind, activityPeriod } = item.closest('[data-activity-kind]').dataset;
    const meta = '公告 · ' + (activityPeriod === 'limited' ? '限时' : '常驻') + (activityKind === 'events' ? '活动' : '通知');
    return { title: item.querySelector('summary span').textContent, meta,
      keywords: item.dataset.activity === 'evergreen-perks' ? '常规单赠体验 周末95折 对局返预存 趣味单加购' : '',
      href: '#updates/' + item.dataset.activity, icon: activityKind === 'events' ? 'spark' : 'clock' };
  }),
  ...newestFirst.map((entry) => ({
    title: familyName(entry), meta: [productContext(entry), entry.category, entry.price].filter(Boolean).join(' · '),
    keywords: [entry.game, entry.game === '三角洲' ? '三角洲行动' : '', entry.title, familyName(entry),
      entry.summary, entry.note, entry.game === '瓦罗兰特' ? '无畏契约' : ''].filter(Boolean).join(' '),
    product: versionKey(entry), icon: entry.platform === 'mobile' ? 'mobile' : 'pc',
  })),
];

const searchKey = (text) => text.normalize('NFKC').toLowerCase().replace(/[\s·-]+/g, '');
let searchMatches = [];
let searchIndex = 0;

function highlightSearch(index, scroll = false) {
  searchIndex = index;
  [...searchResults.children].forEach((row, i) => row.setAttribute('aria-selected', String(i === index)));
  const active = searchResults.children[index];
  if (!active) {
    searchInput.removeAttribute('aria-activedescendant');
    return;
  }
  searchInput.setAttribute('aria-activedescendant', active.id);
  if (scroll) active.scrollIntoView({ block: 'nearest' });
}

function renderSearch() {
  const query = searchInput.value.trim();
  const words = query.split(/\s+/).map(searchKey).filter(Boolean);
  const found = words.length ? searchData.filter((item) => words.every((word) => searchKey(`${item.title} ${item.meta} ${item.keywords || ''}`).includes(word))) : quickSearch;
  searchClear.hidden = !searchInput.value;
  searchMatches = found;
  document.querySelector('#search-status').textContent = words.length
    ? (found.length ? `找到 ${found.length} 项` : '没有找到内容，试试玩法名称或端游、手游。')
    : '常用入口';
  searchResults.replaceChildren(...searchMatches.map((item, index) => {
    const row = document.createElement('div');
    row.className = 'search-result';
    row.id = `search-option-${index}`;
    row.dataset.index = String(index);
    row.setAttribute('role', 'option');
    const body = document.createElement('span');
    body.className = 'record-body';
    const title = elementWithText('strong', '', item.title);
    const match = query ? item.title.toLowerCase().indexOf(query.toLowerCase()) : -1;
    if (match >= 0) {
      const end = match + query.length;
      title.replaceChildren(item.title.slice(0, match), elementWithText('mark', '', item.title.slice(match, end)), item.title.slice(end));
    }
    body.append(title, elementWithText('small', '', item.meta));
    row.append(iconBadge(item.icon, 'sky'), body);
    row.insertAdjacentHTML('beforeend', iconMarkup('chevron'));
    return row;
  }));
  highlightSearch(0);
}

function openSearch() {
  if (document.querySelector('dialog[open]')) return;
  searchInput.value = '';
  renderSearch();
  searchSheet.showModal();
  searchInput.focus();
}

function runSearch(index) {
  const item = searchMatches[index];
  if (!item) return;
  searchSheet.close();
  if (item.product) openProduct(item.product);
  else if (item.orderGroup) openContact();
  else if (item.external) externalChannelLink(document.createElement('a'), item.external).click();
  else if (location.hash === item.href) renderRoute();
  else location.hash = item.href;
}

searchInput.addEventListener('input', renderSearch);
searchClear.addEventListener('click', () => {
  searchInput.value = '';
  renderSearch();
  searchInput.focus();
});
searchInput.addEventListener('keydown', (event) => {
  if (event.isComposing || !searchMatches.length) return;
  if (event.key === 'Enter') {
    event.preventDefault();
    runSearch(searchIndex);
  } else if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
    event.preventDefault();
    const step = event.key === 'ArrowDown' ? 1 : -1;
    highlightSearch((searchIndex + step + searchMatches.length) % searchMatches.length, true);
  }
});

searchResults.addEventListener('click', (event) => {
  const row = event.target.closest('[role="option"]');
  if (row) runSearch(Number(row.dataset.index));
});

document.addEventListener('click', (event) => {
  const product = event.target.closest('[data-open-product]');
  if (product) openProduct(product.dataset.openProduct);
  else if (event.target.closest('[data-open-search]')) openSearch();
});

document.addEventListener('keydown', (event) => {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k' || document.querySelector('dialog[open]')) return;
  event.preventDefault();
  openSearch();
});

renderRoute(true);
welcomeSheet.showModal();
