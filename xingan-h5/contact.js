const wecomSupportUrl = document.querySelector('.contact-link').href;
const kookLobbyUrl = 'https://www.kookapp.cn/app/channels/1913355034430746/9715821469856840';
const groupCodeFile = 'assets/order-group.png';
const contactSheet = document.getElementById('contact-sheet');
const serviceChannels = document.getElementById('service-channels');
const copyFeedback = document.getElementById('copy-feedback');
let currentProductSummary = '';

function externalChannelLink(link, url) {
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

for (const link of document.querySelectorAll('[data-contact-shortcut="service"]')) {
  externalChannelLink(link, wecomSupportUrl);
}

function receptionLink(title, caption, badge, url) {
  const link = externalChannelLink(document.createElement('a'), url);
  link.className = 'reception-link';
  const text = document.createElement('span');
  text.append(elementWithText('strong', '', title), elementWithText('small', '', caption));
  link.append(badge, text);
  link.insertAdjacentHTML('beforeend', iconMarkup('external'));
  return link;
}

function orderGroupCode() {
  const block = document.createElement('div');
  block.className = 'order-group-code';
  const heading = elementWithText('h3', '', '兴安电竞点单群');
  const button = document.createElement('button');
  button.className = 'group-qr-button';
  button.type = 'button';
  button.setAttribute('aria-label', '放大点单群二维码');
  button.setAttribute('aria-haspopup', 'dialog');
  const qr = new Image(1125, 1125);
  qr.alt = '兴安电竞点单群入群二维码';
  qr.loading = 'lazy';
  qr.decoding = 'async';
  qr.src = groupCodeFile;
  button.append(qr);
  button.addEventListener('click', () => openPosterViewer(qr, qr.alt, groupCodeFile));
  const save = elementWithText('a', 'save-group-code', '保存群二维码');
  save.href = groupCodeFile;
  save.download = '兴安电竞点单群.png';
  const copy = document.createElement('div');
  copy.append(heading, elementWithText('p', '', '微信长按识别入群，或保存后在「扫一扫」中从相册选择。'), save);
  block.append(button, copy);
  return block;
}

function receptionOptions() {
  const options = document.createDocumentFragment();
  const avatar = document.querySelector('.brand picture').cloneNode(true);
  avatar.className = 'reception-avatar';
  const service = receptionLink('企业微信客服', '商品咨询、充值与售后', avatar, wecomSupportUrl);
  const group = orderGroupCode();
  const kookIcon = new Image(39, 39);
  kookIcon.src = 'assets/kook-app-icon.webp';
  kookIcon.alt = '';
  const lobby = receptionLink('KOOK 下单大厅', '进入 9377 接待大厅', kookIcon, kookLobbyUrl);
  options.append(service, lobby, group);
  return options;
}

function renderServiceContacts() {
  if (!serviceChannels.childElementCount) serviceChannels.append(receptionOptions());
}

function openContact(productKey, trigger) {
  if (contactSheet.open) return;
  const product = variantByKey.get(productKey);
  document.getElementById('contact-product').hidden = !product;
  document.getElementById('contact-title').textContent = product?.consultOnly ? '仅咨询与查单' : product ? '咨询与点单' : '点单方式';
  currentProductSummary = '';
  copyFeedback.textContent = '';
  if (product) {
    const version = trigger?.dataset.orderSelection || [product.game, productContext(product), product.price].join(' · ');
    const name = familyName(product);
    document.getElementById('contact-product-name').textContent = name;
    document.getElementById('contact-product-version').textContent = version;
    currentProductSummary = [name, version].join('\n');
  }
  document.getElementById('contact-options').replaceChildren(receptionOptions());
  trigger?.focus({ preventScroll: true });
  contactSheet.showModal();
  contactSheet.querySelector('.contact-scroll').scrollTop = 0;
}

document.getElementById('copy-product').addEventListener('click', async () => {
  const summary = currentProductSummary;
  if (!summary) return;
  try {
    await navigator.clipboard.writeText(summary);
    if (contactSheet.open && currentProductSummary === summary) copyFeedback.textContent = '已复制，可粘贴给接待。';
  } catch {
    if (!contactSheet.open || currentProductSummary !== summary) return;
    const range = document.createRange();
    range.selectNodeContents(document.getElementById('contact-product-name').parentElement);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    copyFeedback.textContent = '请复制已选中的商品信息。';
  }
});

document.addEventListener('click', (event) => {
  const trigger = event.target.closest('[data-open-contact]');
  if (!trigger || event.defaultPrevented) return;
  event.preventDefault();
  openContact(trigger.dataset.productKey, trigger);
});
