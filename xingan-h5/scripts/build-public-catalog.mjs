import assert from 'node:assert/strict';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// 两个输入分别是六个公开价目频道的逐帖核对记录，以及按原图路径索引的 WebP 转码结果。
const [snapshotFile, mediaFile] = process.argv.slice(2);
const site = fileURLToPath(new URL('../', import.meta.url));

function buildCategories() {
  const library = join(site, '../兴安电竞玩法库/20_产品与交付');
  const directory = readFileSync(join(library, '服务目录.md'), 'utf8');
  const groups = {};
  const seen = new Set();
  for (const [, category, title, path] of directory.matchAll(/^\| ([^|]+) \| \[([^\]]+)\]\(<([^>]+\.md)>\) \|/gm)) {
    const manual = readFileSync(join(library, path), 'utf8');
    const meta = manual.match(/^---\r?\n([\s\S]*?)\r?\n---/)[1];
    const fields = Object.fromEntries([...meta.matchAll(/^(\w+): "([^"]+)"$/gm)].map(([, k, v]) => [k, v]));
    assert.ok(fields.brand === '兴安电竞' && fields.type === 'service-manual' && fields.status === 'current', path);
    assert.equal(fields.category, category, '手册与服务目录分类不同：' + path);
    assert.ok(fields.game && !seen.has(fields.game + '|' + title), '服务重复或游戏缺失：' + path);
    seen.add(fields.game + '|' + title);
    const game = fields.game === '三角洲行动' ? '三角洲' : fields.game;
    ((groups[game] ??= {})[category] ??= []).push(title);
  }
  assert.ok(seen.size, '未读取到服务目录');
  const target = join(site, 'catalog-categories.js');
  const lines = ['// 由 scripts/build-public-catalog.mjs --categories 从兴安电竞服务目录及手册生成。', 'const serviceDirectory = {'];
  for (const [game, categories] of Object.entries(groups)) {
    lines.push('  ' + JSON.stringify(game) + ': {');
    for (const [category, names] of Object.entries(categories)) lines.push('    ' + JSON.stringify(category) + ': ' + JSON.stringify(names) + ',');
    lines.push('  },');
  }
  const temp = target + '.' + process.pid + '.tmp';
  writeFileSync(temp, lines.concat('};', '').join('\n'));
  renameSync(temp, target);
  console.log(seen.size + ' 份兴安服务手册');
}

if (snapshotFile === '--categories') {
  buildCategories();
  process.exit(0);
}
if (!snapshotFile || !mediaFile) throw new Error('用法：node scripts/build-public-catalog.mjs <频道记录.json> <转码结果.json> 或 --categories');
const snapshot = JSON.parse(readFileSync(snapshotFile, 'utf8'));
const media = JSON.parse(readFileSync(mediaFile, 'utf8'));
const root = 'https://www.kookapp.cn/app/channels/1913355034430746/';
const channels = ['6005992498433727', '4688057708982492', '6730156561432080',
  '2978212186032698', '7620991733293040', '3314131381249551'];
const seen = new Set();
const imagePath = /^\/(?:assets|attachments)\/\d{4}-\d{2}\/\d{2}\/[A-Za-z0-9]+\.(?:png|jpe?g|webp)$/i;
const lines = [
  '// KOOK 9377 商品原帖，按频道原顺序排列。帖子编号在 JavaScript 中必须保留为字符串。',
  '// 每行依次为原帖编号、完整标题、频道标签、频道封面、正文附件（本地文件名、宽、高、原图）。',
  'const kookCatalogPosts = {',
];
assert.equal(snapshot.length, channels.length);
for (const channel of channels) {
  const section = snapshot.find(({ url }) => url === root + channel);
  assert.ok(section?.items.length && section.items.length === section.listed.length, '频道清单不完整 ' + channel);
  lines.push('  ' + JSON.stringify(channel) + ': [');
  section.items.forEach((post, index) => {
    assert.match(post.id, /^\d{17,20}$/);
    assert.ok(!seen.has(post.id) && post.title && post.paths.length, '原帖重复或缺少内容 ' + post.id);
    seen.add(post.id);
    assert.deepEqual(section.listed[index], [post.title, post.tag, post.cover]);
    assert.match(post.cover, imagePath);
    const cover = basename(post.cover, extname(post.cover));
    assert.equal(media[post.cover]?.cover?.file, cover);
    assert.ok(existsSync(join(site, 'assets/kook/covers', cover + '.webp')));
    const posters = post.paths.map((original) => {
      assert.match(original, imagePath);
      const { file, width, height } = media[original].poster;
      assert.match(file, /^[a-zA-Z0-9-]+$/);
      assert.ok(width > 0 && height > 0 && existsSync(join(site, 'assets/kook', file + '.webp')));
      return [file, width, height, original];
    });
    // 手游机密「清图版小小巨人」已下架，仍核对原帖及附件。
    if (post.id === '147580565443314432') return;
    lines.push('    ' + JSON.stringify([post.id, post.title, post.tag, post.cover, posters]) + ',');
  });
  lines.push('  ],');
}
const destination = join(site, 'catalog-data.js');
buildCategories();
const temporary = destination + '.' + process.pid + '.tmp';
writeFileSync(temporary, lines.concat('};', '').join('\n'));
renameSync(temporary, destination);
console.log(seen.size + ' 条 KOOK 商品原帖');
