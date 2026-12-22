import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, realpath, readFile } from 'node:fs/promises';
import { resolve, relative, isAbsolute, extname, join, sep } from 'node:path';
const caps = {
  project: 1024 ** 3,
  poster: 12 * 1024 ** 2,
  preview: 32 * 1024 ** 2,
  extra: 128 * 1024 ** 2,
};
const poster = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};
const preview = { '.mp4': 'video/mp4', '.webm': 'video/webm' };
const clean = (v, n, label) => {
  if (typeof v !== 'string' || !v.trim() || v.trim().length > n)
    throw Error('字段无效：' + label);
  return v.trim();
};
const arr = (v, label) => {
  if (!Array.isArray(v) || !v.length || v.length > 24)
    throw Error('标签无效：' + label);
  return v.map((x) => clean(x, 100, label));
};
export async function readBound(root, path) {
  if (
    typeof path !== 'string' ||
    path.length > 800 ||
    path
      .split('/')
      .some(
        (p) =>
          !p ||
          p.startsWith('.') ||
          /[\\:*?"<>|\x00-\x1f]/.test(p) ||
          /[. ]$/.test(p) ||
          /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(p),
      )
  )
    throw Error('不安全的包内路径');
  let f = root;
  for (const part of path.split('/')) {
    f = join(f, part);
    const x = await lstat(f);
    if (x.isSymbolicLink()) throw Error('不接收链接：' + path);
  }
  const physical = await realpath(f),
    rel = relative(root, physical),
    st = await lstat(physical);
  if (
    !rel ||
    isAbsolute(rel) ||
    rel === '..' ||
    rel.startsWith('..' + sep) ||
    !st.isFile()
  )
    throw Error('包内文件无效：' + path);
  return [physical, st];
}
export async function makePlan(dir, file = '投稿清单.json') {
  const root = await realpath(resolve(dir)),
    [d, ds] = await readBound(root, file);
  if (ds.size > 128 * 1024) throw Error('清单过大');
  const x = JSON.parse((await readFile(d, 'utf8')).replace(/^\uFEFF/, ''));
  const category = clean(x.category, 40, 'category');
  if (!['模板', '工具', '案例'].includes(category)) throw Error('分类无效');
  const assetKey = clean(x.assetKey, 96, 'assetKey');
  if (!/^[a-z][a-z0-9_-]{0,95}$/.test(assetKey)) throw Error('资产 ID 无效');
  if (!Array.isArray(x.files) || x.files.length < 3 || x.files.length > 400)
    throw Error('文件数量无效');
  if (
    ['project', 'poster', 'preview'].some(
      (role) => x.files.filter((x) => x?.role === role).length !== 1,
    )
  )
    throw Error('必须各指定一份工程、封面、短预览');
  const seen = new Set(),
    files = [];
  for (const f of x.files) {
    if (!f || !Object.hasOwn(caps, f.role) || typeof f.path !== 'string')
      throw Error('未知文件角色');
    if (f.path !== f.path.normalize('NFC'))
      throw Error('文件名须先统一为 NFC：' + f.path);
    const key = f.path.toLowerCase();
    if (seen.has(key) || key === '资产标签.json' || key === file.toLowerCase())
      throw Error('重复或保留的路径：' + f.path);
    seen.add(key);
    const [src, before] = await readBound(root, f.path);
    const ext = extname(f.path).toLowerCase();
    const mime =
      f.role === 'poster'
        ? poster[ext]
        : f.role === 'preview'
          ? preview[ext]
          : 'application/octet-stream';
    if (!mime || !before.size || before.size > caps[f.role])
      throw Error('格式或大小不符合投稿限制：' + f.path);
    const sha = createHash('sha256');
    for await (const chunk of createReadStream(src)) sha.update(chunk);
    const [, after] = await readBound(root, f.path);
    if (
      before.size !== after.size ||
      before.mtimeMs !== after.mtimeMs ||
      before.ino !== after.ino
    )
      throw Error('文件在核对时变更：' + f.path);
    files.push({
      path: f.path.normalize('NFC'),
      role: f.role,
      bytes: before.size,
      digest: sha.digest('hex'),
      mime,
    });
  }
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return {
    action: 'upload',
    category,
    channel: clean(x.channel, 100, 'channel'),
    title: clean(x.title, 180, 'title'),
    assetKey,
    version: clean(x.version, 48, 'version'),
    uses: arr(x.uses, 'uses'),
    style: arr(x.style, 'style'),
    format: arr(x.format, 'format'),
    usage: clean(x.usage, 16000, 'usage'),
    prompt: clean(x.prompt, 16000, 'prompt'),
    origin: clean(x.origin, 16000, 'origin'),
    caseSource: x.caseSource ? clean(x.caseSource, 2200, 'caseSource') : '',
    files,
  };
}

export async function verifyProvenance(dir, plan) {
  const root = await realpath(resolve(dir)),
    [f, info] = await readBound(root, '同版预览记录.json');
  if (info.size > 128 * 1024) throw Error('同版预览记录过大');
  const x = JSON.parse((await readFile(f, 'utf8')).replace(/^\uFEFF/, ''));
  if (
    typeof x.method !== 'string' ||
    !x.method.trim() ||
    !Array.isArray(x.assets) ||
    x.assets.length !== 3
  )
    throw Error('同版预览来源记录不完整');
  for (const e of plan.files.filter((f) => f.role !== 'extra')) {
    if (
      x.assets.filter(
        (a) => a.role === e.role && a.path === e.path && a.sha256 === e.digest,
      ).length !== 1
    )
      throw Error('同版预览记录与文件不一致：' + e.role);
  }
  return {
    method: x.method,
    assets: x.assets.map(({ role, path, sha256 }) => ({ role, path, sha256 })),
  };
}
