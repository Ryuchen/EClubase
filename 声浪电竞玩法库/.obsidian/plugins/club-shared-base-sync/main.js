// Generated from plugin.cjs + engine.cjs by build.cjs.
'use strict';

const {Plugin, Notice, Modal} = require('obsidian');
const fs = require('node:fs');
const path = require('node:path');
const {SharedSyncEngine, MAPPINGS} = (() => {
const module = {exports: {}};
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const MAPPINGS = Object.freeze(['80_共享引用', '99_模板/共享模板']);
const BRANDS = Object.freeze(['兴安电竞', '声浪电竞']);
const PLUGIN_ID = 'club-shared-base-sync';
const digest = buffer => crypto.createHash('sha256').update(buffer).digest('hex');
const plain = value => value && typeof value === 'object' && !Array.isArray(value);
const iso = () => new Date().toISOString();

function normalizedRelative(value) {
  if (typeof value !== 'string' || !value || value.includes('\\') || path.isAbsolute(value)) {
    throw new Error('非法相对路径');
  }
  const parts = value.split('/');
  if (parts.some(part => !part || part === '.' || part === '..' || /[:\u0000-\u001f]/.test(part))) {
    throw new Error('路径包含越界或不安全片段');
  }
  if (!MAPPINGS.some(mapping => value === mapping || value.startsWith(mapping + '/'))) {
    throw new Error('路径不在共享目录允许清单内：' + value);
  }
  return value;
}

function inside(root, relative) {
  const result = path.resolve(root, relative);
  const difference = path.relative(root, result);
  if (!difference || difference.startsWith('..' + path.sep) || difference === '..' || path.isAbsolute(difference)) {
    throw new Error('拒绝越界路径：' + relative);
  }
  return result;
}

function noLink(stat, filename) {
  if (stat.isSymbolicLink()) throw new Error('拒绝符号链接／目录联接：' + filename);
}

function safeRoot(root, allowMissing = false) {
  if (typeof root !== 'string' || !path.isAbsolute(root)) throw new Error('库目录必须是绝对路径');
  const resolved = path.resolve(root);
  if (!fs.existsSync(resolved)) {
    if (allowMissing) return resolved;
    throw new Error('库目录不存在：' + resolved);
  }
  const stat = fs.lstatSync(resolved);
  noLink(stat, resolved);
  if (!stat.isDirectory()) throw new Error('库目录不是普通目录：' + resolved);
  return resolved;
}

function inspectPath(root, relative) {
  const target = inside(root, relative);
  let cursor = root;
  const parts = path.relative(root, target).split(path.sep);
  for (let index = 0; index < parts.length; index++) {
    cursor = path.join(cursor, parts[index]);
    if (!fs.existsSync(cursor)) {
      // existsSync follows a dangling link. lstat is needed to reject that case too.
      try { noLink(fs.lstatSync(cursor), cursor); } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      continue;
    }
    const stat = fs.lstatSync(cursor);
    noLink(stat, cursor);
    if (index < parts.length - 1 && !stat.isDirectory()) throw new Error('父路径不是目录：' + cursor);
  }
  return target;
}

function ensureDirectory(root, relative) {
  const target = inside(root, relative);
  let cursor = root;
  for (const part of path.relative(root, target).split(path.sep)) {
    cursor = path.join(cursor, part);
    if (!fs.existsSync(cursor)) {
      try { noLink(fs.lstatSync(cursor), cursor); } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      fs.mkdirSync(cursor);
    }
    const stat = fs.lstatSync(cursor);
    noLink(stat, cursor);
    if (!stat.isDirectory()) throw new Error('目录不安全：' + cursor);
  }
}

function atomicWrite(root, relative, buffer) {
  inspectPath(root, relative);
  const parent = path.dirname(relative);
  if (parent !== '.') ensureDirectory(root, parent);
  const target = inspectPath(root, relative);
  const temporaryRelative = relative + '.shared-sync-' + crypto.randomUUID() + '.tmp';
  const temporary = inspectPath(root, temporaryRelative);
  fs.writeFileSync(temporary, buffer, {flag: 'wx'});
  try {
    inspectPath(root, relative);
    fs.renameSync(temporary, target);
  } finally {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
}

function scalar(value) {
  const trimmed = value.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try { return JSON.parse(trimmed); } catch { throw new Error('元数据引号不完整'); }
  }
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) return trimmed.slice(1, -1).replace(/''/g, "'");
  return trimmed.replace(/\s+#.*$/, '').trim();
}

function metadata(buffer, relative) {
  const text = buffer.toString('utf8').replace(/^\uFEFF/, '').replace(/\r\r?\n/g, '\n');
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text);
  if (!match) throw new Error('共享文件缺少有效 frontmatter：' + relative);
  const fields = Object.create(null);
  let lastKey = null;
  for (const line of match[1].split('\n')) {
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const field = /^([A-Za-z][A-Za-z0-9_-]*):(?:\s*(.*))?$/.exec(line);
    if (field) {
      const [, key, value = ''] = field;
      if (Object.hasOwn(fields, key)) throw new Error('元数据键重复：' + key + '，' + relative);
      fields[key] = value ? scalar(value) : [];
      lastKey = key;
    } else if (/^\s*-\s+/.test(line) && lastKey === 'applies_to' && Array.isArray(fields[lastKey])) {
      fields[lastKey].push(scalar(line.replace(/^\s*-\s+/, '')));
    } else if (/^\s*-\s+/.test(line) && lastKey && lastKey !== 'applies_to') {
      // YAML also permits block sequences without extra indentation.
    } else if (/^\s/.test(line)) {
      // Unknown nested metadata (sources, history, etc.) is retained byte-for-byte.
      if (lastKey === 'applies_to') throw new Error('applies_to 必须是品牌列表：' + relative);
    } else {
      throw new Error('无法解析的元数据行：' + relative);
    }
  }
  if (typeof fields.id !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N}_.:-]{0,160}$/u.test(fields.id)) {
    throw new Error('共享文件缺少合法唯一 id：' + relative);
  }
  const isRule = relative.startsWith('80_共享引用/');
  const allowedType = isRule ? ['shared-rule'] : ['shared-template', 'template'];
  if (!allowedType.includes(fields.type)) throw new Error('禁止同步非共享规则／模板：' + relative);
  const allowedStatus = isRule ? ['current', 'retired'] : ['template', 'current', 'retired'];
  if (!allowedStatus.includes(fields.status)) throw new Error('共享文件状态不合法：' + relative);
  if (isRule) {
    let applies = fields.applies_to;
    if (typeof applies === 'string' && /^\[.*\]$/.test(applies)) {
      applies = applies.slice(1, -1).split(',').map(scalar).filter(Boolean);
    }
    if (!Array.isArray(applies) || applies.length !== 2 || new Set(applies).size !== 2 || !BRANDS.every(brand => applies.includes(brand))) {
      throw new Error('共享规则必须明确适用兴安电竞与声浪电竞：' + relative);
    }
  }
  return fields;
}

function tombstone(fields, relative) {
  return Buffer.from('---\nid: ' + fields.id + '\ntype: ' + fields.type + '\nstatus: retired\n---\n' +
    '# 共享内容已停用\n\n> [!warning] 此条款已由共享源库明确停用\n' +
    '> 不得继续作为当前规则、价格或模板使用。请到共享源库查阅替代条款并更新引用。\n\n' +
    '原引用路径：`' + relative + '`。历史正文保存在本库同步组件的历史备份中。\n', 'utf8');
}

function localNameMap(value = {}) {
  if (!plain(value)) throw new Error('共享文件名配置无效');
  const names = new Map();
  const claimed = new Set();
  for (const [source, target] of Object.entries(value)) {
    normalizedRelative(source);
    normalizedRelative(target);
    if (!source.startsWith('80_共享引用/') || !source.endsWith('.md') ||
        !target.endsWith('.md') || path.posix.dirname(source) !== path.posix.dirname(target)) {
      throw new Error('本库文件名只能在同一共享规则目录中调整');
    }
    const key = target.toLowerCase();
    if (claimed.has(key) || source.toLowerCase() === key) throw new Error('本库共享文件名重复');
    names.set(source, target);
    claimed.add(key);
  }
  for (const source of names.keys()) {
    if (claimed.has(source.toLowerCase())) throw new Error('本库共享文件名相互覆盖');
  }
  return names;
}

class SharedSyncEngine {
  constructor(options) {
    this.vaultRoot = safeRoot(options.vaultRoot);
    this.masterVaultRoot = safeRoot(options.masterVaultRoot, true);
    if (!BRANDS.includes(options.brand)) throw new Error('品牌必须固定为兴安电竞或声浪电竞');
    this.brand = options.brand;
    if (options.localRuleOverrides !== undefined && !Array.isArray(options.localRuleOverrides)) throw new Error("localRuleOverrides 必须是路径列表");
    this.localRuleOverrides = new Set((options.localRuleOverrides || []).map(relative => {
      normalizedRelative(relative);
      if (!relative.startsWith("80_共享引用/") || !relative.endsWith(".md")) throw new Error("独立条款仅允许80_共享引用中的单篇Markdown路径");
      return relative;
    }));
    this.localRuleFileNames = localNameMap(options.localRuleFileNames);
    this.onStatus = typeof options.onStatus === 'function' ? options.onStatus : () => {};
    const relative = path.relative(this.vaultRoot, this.masterVaultRoot);
    const reverse = path.relative(this.masterVaultRoot, this.vaultRoot);
    if (!relative || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative)) ||
        (!reverse.startsWith('..' + path.sep) && reverse !== '..' && !path.isAbsolute(reverse))) {
      throw new Error('共享源库与品牌库必须是相互独立的目录');
    }
    this.privateRelative = '.obsidian/plugins/' + PLUGIN_ID;
    ensureDirectory(this.vaultRoot, this.privateRelative);
    this.state = this.loadState();
    this.running = null;
  }

  localPath(source) { return this.localRuleFileNames.get(source) || source; }

  privatePath(relative) { return this.privateRelative + '/' + relative; }

  loadState() {
    const filename = inspectPath(this.vaultRoot, this.privatePath('state.json'));
    if (!fs.existsSync(filename)) return {schema: 1, records: {}};
    const parsed = JSON.parse(fs.readFileSync(filename, 'utf8'));
    if (parsed.schema !== 1 || !plain(parsed.records)) throw new Error('同步状态文件格式无效');
    for (const [relative, record] of Object.entries(parsed.records)) {
      normalizedRelative(relative);
      if (!relative.endsWith('.md') || !plain(record) || !/^[a-f0-9]{64}$/.test(record.hash || '')) {
        throw new Error('同步状态包含非法文件记录');
      }
    }
    return parsed;
  }

  storeSnapshot(buffer) {
    const hash = digest(buffer);
    const relative = this.privatePath('snapshots/' + hash + '.bin');
    const filename = inspectPath(this.vaultRoot, relative);
    if (!fs.existsSync(filename)) atomicWrite(this.vaultRoot, relative, buffer);
    else if (digest(fs.readFileSync(filename)) !== hash) throw new Error('历史快照校验失败：' + hash);
    return hash;
  }

  loadSnapshot(hash) {
    if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error('非法快照哈希');
    const filename = inspectPath(this.vaultRoot, this.privatePath('snapshots/' + hash + '.bin'));
    const buffer = fs.readFileSync(filename);
    if (digest(buffer) !== hash) throw new Error('共享缓存快照已损坏');
    return buffer;
  }

  backup(buffer, relative, kind) {
    const hash = digest(buffer);
    const suffix = kind === 'history' ? hash : iso().replace(/[:.]/g, '-') + '-' + crypto.randomUUID();
    const destination = this.privatePath(kind + '/' + relative + '.' + suffix + '.md');
    const filename = inspectPath(this.vaultRoot, destination);
    if (!fs.existsSync(filename)) atomicWrite(this.vaultRoot, destination, buffer);
    return destination;
  }

  inventory() {
    safeRoot(this.masterVaultRoot);
    const entries = [];
    const ids = new Set();
    const walk = relative => {
      if (this.localRuleOverrides.has(relative)) return;
      const filename = inspectPath(this.masterVaultRoot, relative);
      const stat = fs.lstatSync(filename);
      noLink(stat, filename);
      if (stat.isDirectory()) {
        for (const name of fs.readdirSync(filename).sort()) walk(relative + '/' + name);
        return;
      }
      if (!stat.isFile()) throw new Error('源库含非普通文件：' + relative);
      if (path.extname(relative).toLowerCase() !== '.md') return;
      normalizedRelative(relative);
      const before = fs.statSync(filename);
      const buffer = fs.readFileSync(filename);
      const after = fs.statSync(filename);
      if (before.mtimeMs !== after.mtimeMs || before.size !== after.size || before.ino !== after.ino) {
        throw new Error('源文件正在变化，稍后自动重试：' + relative);
      }
      const fields = metadata(buffer, relative);
      if (ids.has(fields.id)) throw new Error('共享 id 重复：' + fields.id);
      ids.add(fields.id);
      entries.push({relative, buffer, fields});
    };
    for (const mapping of MAPPINGS) {
      if (!fs.existsSync(inspectPath(this.masterVaultRoot, mapping))) throw new Error('共享源目录缺失：' + mapping);
      walk(mapping);
    }
    if (!entries.some(entry => entry.relative.startsWith('80_共享引用/'))) throw new Error('共享规则目录为空，拒绝当作有效空库');
    return entries;
  }

  finish(result) {
    result.checkedAt = iso();
    result.brand = this.brand;
    result.masterVaultRoot = this.masterVaultRoot;
    atomicWrite(this.vaultRoot, this.privatePath('sync-health.json'), Buffer.from(JSON.stringify(result, null, 2) + '\n'));
    try { this.onStatus(result); } catch { /* UI failure must never change sync decisions. */ }
    return result;
  }

  recoverCached(result) {
    for (const [relative, record] of Object.entries(this.state.records)) {
      if (this.localRuleOverrides.has(relative)) continue;
      const filename = inspectPath(this.vaultRoot, this.localPath(normalizedRelative(relative)));
      const existing = fs.existsSync(filename) ? fs.readFileSync(filename) : null;
      if (existing && digest(existing) === record.hash) continue;
      const expected = this.loadSnapshot(record.hash);
      if (existing) this.backup(existing, relative, 'conflicts');
      atomicWrite(this.vaultRoot, this.localPath(relative), expected);
      result.restored++;
    }
  }

  async reconcile() {
    if (this.running) return this.running;
    this.running = this.doReconcile().finally(() => { this.running = null; });
    return this.running;
  }

  async doReconcile() {
    const result = {status: 'ok', files: 0, updated: 0, restored: 0, retired: 0, missing: [], message: ''};
    let entries;
    try {
      entries = this.inventory();
      // Preflight the complete batch before changing any active mirror.
      const sources = new Set([...Object.keys(this.state.records), ...this.localRuleOverrides,
        ...this.localRuleFileNames.keys(), ...entries.map(entry => entry.relative)]);
      const destinations = new Set();
      for (const source of sources) {
        const local = this.localPath(source);
        const key = local.toLowerCase();
        if (destinations.has(key)) throw new Error('共享文件名冲突：' + local);
        destinations.add(key);
        inspectPath(this.vaultRoot, local);
      }
    } catch (error) {
      result.status = 'stale';
      result.message = '使用最近核验缓存；共享源未完成同步：' + error.message;
      try { this.recoverCached(result); } catch (cacheError) {
        result.status = 'error';
        result.message += '；缓存恢复失败：' + cacheError.message;
      }
      return this.finish(result);
    }
    try {
      const seen = new Set(entries.map(entry => entry.relative));
      const records = Object.fromEntries(Object.entries(this.state.records).filter(([relative]) => !this.localRuleOverrides.has(relative)));
      for (const entry of entries) {
        const {relative, buffer, fields} = entry;
        const retired = fields.status === 'retired';
        const expected = retired ? tombstone(fields, relative) : buffer;
        const expectedHash = digest(expected);
        const previous = records[relative];
        const filename = inspectPath(this.vaultRoot, this.localPath(relative));
        const existing = fs.existsSync(filename) ? fs.readFileSync(filename) : null;
        const currentHash = existing ? digest(existing) : null;
        if (existing && currentHash !== expectedHash && (!previous || currentHash !== previous.hash)) {
          this.backup(existing, relative, 'conflicts');
          result.restored++;
        } else if (!existing && previous) result.restored++;
        if (retired) {
          this.backup(buffer, relative, 'history');
          if (previous && !previous.retired) this.backup(this.loadSnapshot(previous.hash), relative, 'history');
          result.retired++;
        }
        this.storeSnapshot(expected);
        if (currentHash !== expectedHash) {
          atomicWrite(this.vaultRoot, this.localPath(relative), expected);
          result.updated++;
        }
        records[relative] = {id: fields.id, hash: expectedHash, sourceHash: digest(buffer), retired, verifiedAt: iso()};
        result.files++;
      }
      for (const [relative, record] of Object.entries(records)) {
        if (seen.has(relative)) continue;
        result.missing.push(relative);
        const filename = inspectPath(this.vaultRoot, this.localPath(normalizedRelative(relative)));
        const existing = fs.existsSync(filename) ? fs.readFileSync(filename) : null;
        if (!existing || digest(existing) !== record.hash) {
          if (existing) this.backup(existing, relative, 'conflicts');
          atomicWrite(this.vaultRoot, this.localPath(relative), this.loadSnapshot(record.hash));
          result.restored++;
        }
      }
      this.state = {schema: 1, records, verifiedAt: iso()};
      atomicWrite(this.vaultRoot, this.privatePath('state.json'), Buffer.from(JSON.stringify(this.state, null, 2) + '\n'));
      if (result.missing.length) {
        result.status = 'stale';
        result.message = '共享源缺少 ' + result.missing.length + ' 个已引用文件，缓存尚未核验；请恢复源文件或明确标记 retired。';
      } else result.message = '共享基础库已核验：' + result.files + ' 个文件';
    } catch (error) {
      result.status = 'error';
      result.message = '共享同步未完成：' + error.message;
    }
    return this.finish(result);
  }
}

module.exports = {SharedSyncEngine, MAPPINGS, BRANDS, metadata, digest};

if (require.main === module) {
  const [vaultRoot, masterVaultRoot, brand] = process.argv.slice(2);
  (async () => {
    try {
      const settingsFile = path.join(safeRoot(vaultRoot), '.obsidian', 'plugins', PLUGIN_ID, 'data.json');
      const settings = fs.existsSync(settingsFile) ? JSON.parse(fs.readFileSync(settingsFile, 'utf8')) : {};
      const {localRuleOverrides, localRuleFileNames} = settings;
      const result = await new SharedSyncEngine({vaultRoot, masterVaultRoot, brand, localRuleOverrides, localRuleFileNames}).reconcile();
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
      if (result.status !== 'ok') process.exitCode = 2;
    } catch (error) { process.stderr.write(error.message + '\n'); process.exitCode = 1; }
  })();
}

return module.exports;
})();

module.exports = class ClubSharedBaseSync extends Plugin {
  async onload() {
    this.status = this.addStatusBarItem();
    this.stopped = false;
    this.lastResult = null;
    this.watcher = null;
    this.debounceTimer = null;
    this.lastNoticeStatus = null;
    const settings = await this.loadData();
    const vaultRoot = this.app.vault.adapter.getBasePath?.();
    try {
      if (!settings || !vaultRoot) throw new Error('缺少本机源库或品牌配置');
      this.engine = new SharedSyncEngine({
        vaultRoot,
        masterVaultRoot: settings.masterVaultRoot,
        brand: settings.brand,
        localRuleOverrides: settings.localRuleOverrides || [],
        localRuleFileNames: settings.localRuleFileNames || {},
        onStatus: result => this.showStatus(result)
      });
    } catch (error) {
      this.showStatus({status: 'error', message: error.message});
      return;
    }
    this.addCommand({id: 'reconcile', name: '立即核验共享基础库', callback: () => this.sync(true)});
    this.addCommand({id: 'show-sync-status', name: '查看共享同步状态', callback: () => {
      const modal = new Modal(this.app);
      modal.titleEl.setText('共享基础库同步状态');
      modal.contentEl.createEl('pre', {text: JSON.stringify(this.lastResult || {}, null, 2)});
      modal.contentEl.createEl('p', {text: '共用内容只在共享源库修改。已登记的本店独立条款由本店维护，其余80_共享引用和共享模板自动同步。'});
      modal.open();
    }});
    this.status.addEventListener('click', () => this.sync(true));
    const scheduleMirror = file => {
      if (file?.path && MAPPINGS.some(mapping => file.path === mapping || file.path.startsWith(mapping + '/'))) this.schedule();
    };
    for (const event of ['modify', 'delete', 'create']) this.registerEvent(this.app.vault.on(event, scheduleMirror));
    this.registerEvent(this.app.vault.on('rename', (file, oldPath) => {
      scheduleMirror(file);
      if (MAPPINGS.some(mapping => oldPath === mapping || oldPath.startsWith(mapping + '/'))) this.schedule();
    }));
    this.registerInterval(window.setInterval(() => {
      this.startWatcher();
      this.sync();
    }, 30000));
    this.startWatcher();
    await this.sync();
  }

  showStatus(result) {
    if (this.stopped) return;
    this.lastResult = result;
    const label = result.status === 'ok' ? '共享：已核验' : (result.status === 'stale' ? '共享：缓存／未同步' : '共享：异常');
    this.status.setText(label);
    this.status.setAttribute('aria-label', result.message || label);
    this.status.setAttribute('title', result.message || label);
    if (result.status !== 'ok' && this.lastNoticeStatus !== result.message) new Notice(result.message || label, 10000);
    this.lastNoticeStatus = result.status === 'ok' ? null : result.message;
  }

  startWatcher() {
    if (this.stopped || this.watcher || !this.engine || !fs.existsSync(this.engine.masterVaultRoot)) return;
    try {
      this.watcher = fs.watch(this.engine.masterVaultRoot, {recursive: true}, (_event, filename) => {
        const relative = filename ? String(filename).split(path.sep).join('/') : '';
        if (!relative || MAPPINGS.some(mapping => relative === mapping || relative.startsWith(mapping + '/'))) this.schedule();
      });
      this.watcher.on('error', () => {
        this.watcher?.close();
        this.watcher = null;
        this.schedule();
      });
    } catch { this.watcher = null; }
  }

  schedule() {
    if (this.stopped) return;
    if (this.debounceTimer) window.clearTimeout(this.debounceTimer);
    this.debounceTimer = window.setTimeout(() => { this.debounceTimer = null; this.sync(); }, 500);
  }

  async sync(manual = false) {
    if (this.stopped || !this.engine) return;
    try {
      const result = await this.engine.reconcile();
      if (manual) new Notice(result.message, 6000);
    } catch (error) { this.showStatus({status: 'error', message: '共享同步异常：' + error.message}); }
  }

  onunload() {
    this.stopped = true;
    this.watcher?.close();
    this.watcher = null;
    if (this.debounceTimer) window.clearTimeout(this.debounceTimer);
    this.debounceTimer = null;
  }
};
