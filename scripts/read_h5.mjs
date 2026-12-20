// 复用官网实际的海报校验、跨难度分组和选档逻辑，截在 DOM 初始化之前。
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';

const read = name => readFileSync(new URL('../xingan-h5/' + name + '.js', import.meta.url), 'utf8');
const code = ['catalog-data', 'catalog-categories', 'tier-data', 'play-guides', 'kook-prices'].map(read);
const catalog = read('catalog');
const end = catalog.indexOf('const catalogChips =');
assert.ok(end > 0);
code.push(catalog.slice(0, end), '({catalogVariants, familyName, versionKey, currentEdition, detailModes, detailRateTables, selectableRates, deltaManualAliases, platforms, modeNames})');
const api = runInNewContext(code.join('\n'), {}, { timeout: 5000 });
const result = api.catalogVariants.map(entry => {
  assert.ok(entry.verified && entry.game, entry.id);
  const edition = api.currentEdition(entry);
  const name = api.familyName(entry);
  const manual = name === '三角洲 · 常规陪玩' ? '常规陪玩-' + api.platforms[entry.platform]
    : api.deltaManualAliases.get(name) || name.replace(/\s*·\s*/g, '-').replace(/\s/g, '');
  const modes = api.detailModes(entry).map(mode => {
    const tables = api.detailRateTables(entry, mode);
    const rates = api.selectableRates(tables).map(({ key, value, label }) => ({ key, value, label }));
    return { mode, tables, rates };
  });
  return { key: api.versionKey(entry), post: entry.sourceId, name, manual: entry.category ? manual : null,
    game: entry.game, category: entry.category, platform: entry.platform, mode: entry.mode,
    consultOnly: entry.consultOnly, poster: entry.posters.map(row => row[0]), price: entry.price, note: entry.note, summary: entry.summary,
    order: edition?.order || [entry.orderNote], notice: edition?.notice, rules: entry.rules,
    playNotes: edition?.playNotes, modes };
});
console.log(JSON.stringify(result));
