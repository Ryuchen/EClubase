const platforms = { pc: '端游', mobile: '手游' };
const modeNames = { absolute: '绝密', secret: '机密', companion: '陪玩' };

function elementWithText(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function iconMarkup(name) {
  return `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function iconBadge(icon, tone) {
  const badge = document.createElement('span');
  badge.className = `quick-icon ${tone}`;
  badge.innerHTML = iconMarkup(icon);
  return badge;
}

// 陪玩频道混有多个游戏，频道标签仅用于识别游戏。
const companionGames = new Map([['三角洲陪玩', '三角洲'], ['LOL陪玩', '英雄联盟'], ['瓦陪', '瓦罗兰特']]);
const untaggedDeltaCompanions = new Set(['145485066804396288', '145464230542311680', '145464184136532992']);
const deltaManualAliases = new Map([
  ['银行物资单', '物资银行单'], ['塔主大人', '塔主大人单'], ['沙色保险单', '常规沙保单'],
  ['超额累计单 · 航天版', '超额累计单'], ['超额累计单 · 巴克什版', '超额累计单'],
  ['黄金矿工', '黄金矿工-常规版'], ['血包兑换保底', '血包兑保底'],
  ['小小巨人', '小小巨人-物资版'], ['小小巨人清图版', '小小巨人-清图版'],
  ['金蛋收集者', '金弹收集者'], ['子弹采购', '金弹收集者'],
  ['黑潮爆破模式陪玩及赔付标准', '黑潮爆破陪玩'], ['跑刀专区', '跑刀与部门任务'], ['咱俩练练', '咱俩练练单'],
]);

function classifyOrder(entry) {
  const game = companionGames.get(entry.tag) || (entry.mode !== 'companion' || untaggedDeltaCompanions.has(entry.sourceId) ? '三角洲' : '');
  const name = familyName(entry);
  let manual = name.replace(/\s*·\s*/g, '-').replace(/\s/g, '');
  if (game === '三角洲') {
    manual = name === '三角洲 · 常规陪玩' ? '常规陪玩-' + platforms[entry.platform] : deltaManualAliases.get(name) || manual;
  }
  const match = Object.entries(serviceDirectory[game] || {}).find(([, titles]) => titles.includes(manual));
  return { game, category: match?.[0] || '' };
}

function readPost(platform, mode, channel, [sourceId, title, tag, cover, attachments], id) {
  const parts = title.split(/[|｜]/).map((part) => part.trim());
  // 英雄联盟及三角洲的陪玩帖用竖线分隔游戏与服务名，其余帖的末段是频道宣传语。
  const tagline = parts.length > 1 && !['英雄联盟', '三角洲'].includes(parts[0]) ? parts.pop() : '';
  const name = productEditions[id]?.listingName || parts.join(' · ');
  const posters = attachments.map(([file, width, height, original], index) => [
    file, width, height,
    `${platforms[platform]}${mode === 'companion' ? '' : modeNames[mode]} · ${name}价目海报${attachments.length > 1 ? ' ' + (index + 1) : ''}`, original,
  ]);
  const quote = kookCardQuotes[sourceId];
  const verified = quote && attachments.some(([, , , original]) => original.endsWith('/' + quote[0]));
  const entry = {
    id, sourceId, title, name, tagline, tag, platform, mode, channel, posters,
    cover: 'assets/kook/covers/' + cover.split('/').pop().replace(/\.[^.]+$/, '.webp'),
    price: (verified && quote[1]) || '查看价目海报',
    note: verified ? quote[2] || '' : '', verified: Boolean(verified),
  };
  const edition = currentEdition(entry);
  if (edition?.revisedPoster) {
    // 保留原帖路径用于识别版次，展示本店修订后的价目图。
    const original = posters.find(row => row[4].endsWith('/' + edition.art));
    entry.posters = [[...edition.revisedPoster, original[3], original[4]]];
  }
  if (edition?.listingName) {
    const prices = selectableRates(edition.tables).map(option => option.value);
    entry.price = '¥' + numberFormat.format(Math.min(...prices)) + ' 起';
    entry.note = edition.posterNote;
  }
  if (edition?.priceLabel) entry.price = edition.priceLabel;
  const posterMismatch = verified && id === '142258116392649216';
  entry.consultOnly = Boolean(edition?.consultOnly || posterMismatch);
  if (entry.consultOnly) entry.price = '暂停新购';
  const [summary, orderNote, cardCaption] = verified ? clubPlayGuides[familyName(entry)] || [] : [];
  return { ...entry, ...classifyOrder(entry), summary, orderNote, cardCaption,
    rules: verified ? rulesByArtwork[quote[0]] : undefined,
    posterMismatch };
}

const catalogEntries = Object.entries(kookPriceGroups).flatMap(([platform, groups]) =>
  groups.flatMap(({ channel }, index) => kookCatalogPosts[channel].flatMap((row) => {
    const postId = row[0];
    const listingIds = [postId, ...(productEditions[postId]?.additionalListings || [])];
    return listingIds.map(id => readPost(platform, priceModeKeys[index], channel, row, id));
  })));
const catalogById = new Map(catalogEntries.map((entry) => [entry.id, entry]));
// 商品按原帖名称归组。以下别名在相应正文中使用相同品名或明确写明限定地图。
function familyName(entry) {
  if (entry.name === '撬开boss的保险柜') return '撬开 BOSS 的保险柜';
  if (entry.name === '钓鱼陪玩单') return '钓鱼陪玩';
  if (entry.name === '常规陪玩单') return '三角洲 · 常规陪玩';
  if (entry.name === '超额累计单' && entry.verified &&
      ['142258228279902720', '145455571938575104'].includes(entry.id)) return '超额累计单 · 航天版';
  return entry.name;
}

// 两条手游机密银行帖的正文海报列出相同档位。新版帖仍挂着常规物资单封面。
const bankPost = catalogById.get('149507512989647616');
const earlierBankPost = catalogById.get('145454858839785984');
const sameBankEdition = bankPost?.verified && earlierBankPost?.verified && bankPost.name === earlierBankPost.name;
if (sameBankEdition) bankPost.cover = earlierBankPost.cover;
const catalogVariants = catalogEntries.filter((entry) => !sameBankEdition || entry !== earlierBankPost);
for (const [platform, groups] of Object.entries(kookPriceGroups)) {
  groups.forEach((group, index) => {
    for (const rate of group.tables) {
      const entry = catalogById.get(rate.post);
      if (!entry?.verified || entry.channel === group.channel || entry.platform !== platform) continue;
      const isTrial = entry.name === '体验单';
      const price = isTrial ? '新客 ¥' + rate.rows[0][1] + ' 起' : '¥' + rate.rows[0][1] + ' / 初始120分钟';
      catalogVariants.push({ ...entry, mode: priceModeKeys[index], nativeMode: entry.mode, price,
        note: '绝密与机密档位列在下方同一张海报中。' });
    }
  });
}
const versionKey = (entry) => entry.nativeMode ? entry.id + '/' + entry.mode : entry.id;
const variantByKey = new Map(catalogVariants.map((entry) => [versionKey(entry), entry]));
if (sameBankEdition) variantByKey.set(earlierBankPost.id, bankPost);
const newestFirst = [...catalogVariants].sort((a, b) => b.sourceId.length - a.sourceId.length || b.sourceId.localeCompare(a.sourceId));
const familyKey = (entry) => entry.game + '|' + familyName(entry);
function groupProducts(entries) {
  const groups = new Map();
  for (const entry of entries) {
    const key = familyKey(entry);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  return groups;
}
const productFamilies = groupProducts(catalogVariants);
const catalogChips = document.querySelector('#catalog-chips');
const catalogGame = document.querySelector('#catalog-game');
const catalogPlatformControl = document.querySelector('#catalog-platform');
const catalogGrid = document.querySelector('#catalog-groups');
const defaultCategory = '体验单';
let catalogCategory = defaultCategory;

function productContext(entry, mode = entry.mode) {
  const label = mode === 'companion' && !['陪玩单', '黑潮爆破'].includes(entry.category) ? '' : modeNames[mode] || '包天';
  return [platforms[entry.platform], label].filter(Boolean).join(' · ');
}

function renderPriceLabel(element, label) {
  const amount = label.match(/^(.*?)¥([\d,.]+)(.*)$/);
  element.classList.toggle('is-status', !amount);
  if (!amount) {
    element.textContent = label;
    return;
  }
  const number = elementWithText('b', 'price-amount', amount[2]);
  element.replaceChildren(amount[1], elementWithText('span', 'price-currency', '¥'), number, amount[3]);
}

function productCard(entry, versions = [entry]) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'pick-card product-card';
  button.dataset.openProduct = versionKey(entry);
  button.setAttribute('aria-haspopup', 'dialog');
  const cover = new Image(408, 230);
  cover.loading = 'lazy';
  cover.decoding = 'async';
  cover.src = entry.cover;
  cover.alt = '';
  const copy = document.createElement('span');
  copy.className = 'pick-copy';
  const context = elementWithText('span', 'product-context', productContext(entry));
  if (versions.length > 1) context.append(elementWithText('span', 'card-versions', versions.length + ' 个版本'));
  const name = elementWithText('strong', 'product-name', familyName(entry));
  const description = entry.cardCaption || entry.category;
  const price = elementWithText('small', 'card-price', '');
  renderPriceLabel(price, entry.price);
  copy.append(context, name);
  if (description) copy.append(elementWithText('span', 'card-description', description));
  copy.append(price);
  button.append(cover, copy);
  return button;
}

function activeCatalogPlatform() {
  return catalogPlatformControl.querySelector('input:checked').value;
}

function renderCatalog(category = catalogCategory) {
  const game = catalogGame.querySelector('input:checked').value;
  const platform = activeCatalogPlatform();
  const available = newestFirst.filter((entry) => entry.game === game && entry.platform === platform);
  const present = new Set(available.map((entry) => entry.category));
  const documented = Object.keys(serviceDirectory[game] || {});
  const leading = ['体验单', '常规单', '陪玩单'];
  const categories = [...leading.filter(name => documented.includes(name)), ...documented.filter(name => !leading.includes(name))]
    .filter(name => present.has(name));
  catalogChips.hidden = categories.length === 0;
  catalogCategory = categories.includes(category) ? category : categories[0];
  const chips = [...catalogChips.children];
  if (chips.length !== categories.length || chips.some((chip, i) => chip.dataset.category !== categories[i])) {
    catalogChips.replaceChildren(...categories.map((value) => {
      const button = elementWithText('button', '', value);
      button.type = 'button';
      button.dataset.category = value;
      return button;
    }));
    catalogChips.scrollLeft = 0;
  }
  for (const chip of catalogChips.children) chip.setAttribute('aria-pressed', String(chip.dataset.category === catalogCategory));
  const entries = available.filter((entry) => !catalogCategory || entry.category === catalogCategory);
  const direction = moveIndicator(catalogPlatformControl, platform === 'mobile' ? 1 : 0);
  const groups = groupProducts(entries);
  document.querySelector('#catalog-count').textContent = groups.size + ' 款商品 · ' + entries.length + ' 个版本';
  document.querySelector('#catalog-empty').hidden = entries.length > 0;
  catalogGrid.replaceChildren(...[...groups.values()].map((versions) => {
    const item = document.createElement('li');
    item.append(productCard(versions[0], versions));
    return item;
  }));
  slidePanel(catalogGrid, direction);
}

function setCatalogFilters(game = '三角洲', platform = 'pc', category = defaultCategory) {
  catalogGame.querySelector(`[value="${game}"]`).checked = true;
  catalogPlatformControl.querySelector(`[value="${platform}"]`).checked = true;
  for (const input of catalogPlatformControl.querySelectorAll('input')) {
    input.disabled = !catalogVariants.some(entry => entry.game === game && entry.platform === input.value);
  }
  if (catalogPlatformControl.querySelector('input:checked').disabled) {
    const first = catalogPlatformControl.querySelector('input:enabled');
    if (first) first.checked = true;
  }
  renderCatalog(category);
}

catalogChips.addEventListener('click', (event) => {
  const chip = event.target.closest('button[data-category]');
  if (chip && chip.dataset.category !== catalogCategory) renderCatalog(chip.dataset.category);
});
catalogGame.addEventListener('change', ({ target }) => {
  history.replaceState(history.state, '', target.dataset.route ? '#catalog/' + target.dataset.route : '#catalog');
  setCatalogFilters(target.value);
});
catalogPlatformControl.addEventListener('change', () => renderCatalog());
document.querySelector('#catalog-see-all').addEventListener('click', () => {
  setCatalogFilters(catalogGame.querySelector('input:checked').value);
  catalogGame.querySelector('input:checked').focus();
});

function renderHomePicks() {
  const picks = document.querySelector('#home-picks');
  if (picks.childElementCount) return;
  for (const id of [pcCargoSecret.post, '145507781712019968', '150880868309664256', '149526814253908224']) {
    const entry = catalogById.get(id);
    if (entry) picks.append(productCard(entry));
  }
}
const featuredPosters = [
  ['142257690553353216', 'osgHt98LQb2yo1o0'],
  ['145507747922707456', '97tODUw5Uq2yo1o0'],
  ['150575227582021888', '6cjye99XRC0zk0k0'],
  ['147578124073173760', 'MTagGgmIcM2yo1o0'],
];
const featuredSlides = document.createDocumentFragment();
for (const [id, artwork] of featuredPosters) {
  const entry = catalogById.get(id);
  if (!entry) continue;
  const slide = document.querySelector('#feature-product').content.firstElementChild.cloneNode(true);
  const image = slide.querySelector('img');
  image.dataset.src = entry.cover;
  if (entry.cover.endsWith('/' + artwork + '.webp')) {
    image.dataset.srcset = entry.cover + ' 408w, assets/featured/' + artwork + '.webp 832w';
    image.sizes = '(min-width: 520px) 482px, (max-width: 355px) calc(100vw - 26px), calc(100vw - 38px)';
  }
  slide.querySelector('h2').textContent = familyName(entry);
  slide.querySelector('.feature-caption').textContent = productContext(entry) + ' · ' + entry.price;
  slide.querySelector('button').dataset.openProduct = versionKey(entry);
  featuredSlides.append(slide);
}
document.querySelector('#feature-track').append(document.querySelector('#feature-club').content, featuredSlides);
