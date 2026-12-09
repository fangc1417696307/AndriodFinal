import { Router } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import multer from 'multer';
import { db } from '../db.js';
import { UPLOAD_DIR } from '../config.js';
import { hashPassword, verifyPassword, signToken, authRequired } from '../auth.js';
import { mapRecord } from '../identify.js';

const router = Router();

/** 把同步抛出的异常交给全局错误处理。 */
const wrap = (fn) => (req, res, next) => {
  try {
    fn(req, res, next);
  } catch (error) {
    next(error);
  }
};

function pageParams(query) {
  const page = Math.max(1, Number(query.page) || 1);
  const size = Math.min(100, Math.max(1, Number(query.size) || 20));
  return { page, size, offset: (page - 1) * size };
}

// ---------------------------------------------------------------------------
// 管理员登录（不需要令牌）
// ---------------------------------------------------------------------------
router.post('/login', wrap((req, res) => {
  const username = String(req.body?.username ?? '').trim();
  const password = String(req.body?.password ?? '');
  const admin = db.prepare('SELECT * FROM admin_user WHERE username = ?').get(username);
  if (!admin || !verifyPassword(password, admin.password_hash)) {
    return res.status(400).json({ message: '账号或密码错误' });
  }
  const token = signToken({ type: 'admin', adminId: admin.id, username: admin.username });
  res.json({ token, admin: { id: admin.id, username: admin.username } });
}));

// 以下接口都需要管理员令牌
router.use(authRequired('admin'));

router.get('/me', (req, res) => {
  res.json({ admin: { id: req.auth.adminId, username: req.auth.username } });
});

// ---------------------------------------------------------------------------
// 用户管理
// ---------------------------------------------------------------------------
const USER_SELECT = `
  user_id AS userId, username, real_name AS realName, phone, avatar,
  status, created_at AS createdAt
`;

router.get('/users', wrap((req, res) => {
  const { page, size, offset } = pageParams(req.query);
  const keyword = `%${String(req.query.keyword ?? '').trim()}%`;
  const where = `
    WHERE (username LIKE ? OR real_name LIKE ? OR IFNULL(phone, '') LIKE ?)
  `;
  const total = db.prepare(`SELECT COUNT(*) AS c FROM user ${where}`)
    .get(keyword, keyword, keyword).c;
  const items = db.prepare(`
    SELECT ${USER_SELECT} FROM user ${where}
    ORDER BY user_id DESC LIMIT ? OFFSET ?
  `).all(keyword, keyword, keyword, size, offset);
  res.json({ items, total, page, size });
}));

router.post('/users', wrap((req, res) => {
  const username = String(req.body?.username ?? '').trim();
  const password = String(req.body?.password ?? '');
  const realName = String(req.body?.realName ?? '').trim() || username;
  const phone = req.body?.phone == null ? null : String(req.body.phone).trim() || null;
  const status = Number(req.body?.status) === 0 ? 0 : 1;

  if (username.length < 3 || username.length > 20) {
    return res.status(400).json({ message: '用户名需为 3-20 位' });
  }
  if (password.length < 6 || password.length > 32) {
    return res.status(400).json({ message: '密码需为 6-32 位' });
  }
  if (db.prepare('SELECT 1 FROM user WHERE username = ?').get(username)) {
    return res.status(400).json({ message: '用户名已存在' });
  }
  const result = db.prepare(`
    INSERT INTO user (username, password_hash, real_name, phone, avatar, status, created_at)
    VALUES (?, ?, ?, ?, NULL, ?, ?)
  `).run(username, hashPassword(password), realName, phone, status, Date.now());
  const user = db.prepare(`SELECT ${USER_SELECT} FROM user WHERE user_id = ?`)
    .get(Number(result.lastInsertRowid));
  res.json({ user });
}));

router.put('/users/:id', wrap((req, res) => {
  const id = Number(req.params.id);
  const user = db.prepare('SELECT * FROM user WHERE user_id = ?').get(id);
  if (!user) return res.status(404).json({ message: '用户不存在' });

  const realName = String(req.body?.realName ?? '').trim();
  const phone = req.body?.phone == null ? null : String(req.body.phone).trim() || null;
  const status = Number(req.body?.status) === 0 ? 0 : 1;
  if (!realName) return res.status(400).json({ message: '姓名不能为空' });

  db.prepare('UPDATE user SET real_name = ?, phone = ?, status = ? WHERE user_id = ?')
    .run(realName, phone, status, id);
  const updated = db.prepare(`SELECT ${USER_SELECT} FROM user WHERE user_id = ?`).get(id);
  res.json({ user: updated });
}));

router.post('/users/:id/reset-password', wrap((req, res) => {
  const id = Number(req.params.id);
  const password = String(req.body?.password ?? '');
  if (password.length < 6 || password.length > 32) {
    return res.status(400).json({ message: '密码需为 6-32 位' });
  }
  const result = db.prepare('UPDATE user SET password_hash = ? WHERE user_id = ?')
    .run(hashPassword(password), id);
  if (result.changes === 0) return res.status(404).json({ message: '用户不存在' });
  res.json({ ok: true });
}));

router.patch('/users/:id/status', wrap((req, res) => {
  const id = Number(req.params.id);
  const status = Number(req.body?.status) === 0 ? 0 : 1;
  const result = db.prepare('UPDATE user SET status = ? WHERE user_id = ?').run(status, id);
  if (result.changes === 0) return res.status(404).json({ message: '用户不存在' });
  res.json({ ok: true, status });
}));

router.delete('/users/:id', wrap((req, res) => {
  const id = Number(req.params.id);
  const result = db.prepare('DELETE FROM user WHERE user_id = ?').run(id);
  if (result.changes === 0) return res.status(404).json({ message: '用户不存在' });
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------------
// 分类管理
// ---------------------------------------------------------------------------
router.get('/categories', wrap((req, res) => {
  const items = db.prepare(`
    SELECT c.category_id AS categoryId, c.code, c.name, c.sort, c.remark,
           (SELECT COUNT(*) FROM mushroom m WHERE m.category_code = c.code) AS mushroomCount
    FROM category c
    ORDER BY c.sort, c.category_id
  `).all();
  res.json({ items });
}));

router.post('/categories', wrap((req, res) => {
  const code = String(req.body?.code ?? '').trim();
  const name = String(req.body?.name ?? '').trim();
  const sort = Number(req.body?.sort) || 0;
  const remark = req.body?.remark == null ? null : String(req.body.remark).trim() || null;
  if (!code || !name) return res.status(400).json({ message: '编码和名称不能为空' });
  if (db.prepare('SELECT 1 FROM category WHERE code = ?').get(code)) {
    return res.status(400).json({ message: '分类编码已存在' });
  }
  const result = db.prepare(
    'INSERT INTO category (code, name, sort, remark) VALUES (?, ?, ?, ?)',
  ).run(code, name, sort, remark);
  res.json({ categoryId: Number(result.lastInsertRowid) });
}));

router.put('/categories/:id', wrap((req, res) => {
  const id = Number(req.params.id);
  const current = db.prepare('SELECT * FROM category WHERE category_id = ?').get(id);
  if (!current) return res.status(404).json({ message: '分类不存在' });

  const code = String(req.body?.code ?? '').trim();
  const name = String(req.body?.name ?? '').trim();
  const sort = Number(req.body?.sort) || 0;
  const remark = req.body?.remark == null ? null : String(req.body.remark).trim() || null;
  if (!code || !name) return res.status(400).json({ message: '编码和名称不能为空' });
  const conflict = db.prepare('SELECT category_id FROM category WHERE code = ? AND category_id != ?')
    .get(code, id);
  if (conflict) return res.status(400).json({ message: '分类编码已存在' });

  db.exec('BEGIN');
  try {
    db.prepare('UPDATE category SET code = ?, name = ?, sort = ?, remark = ? WHERE category_id = ?')
      .run(code, name, sort, remark, id);
    // 编码被图鉴引用，需同步更新图鉴里的冗余字段
    if (code !== current.code) {
      db.prepare('UPDATE mushroom SET category_code = ?, category_name = ? WHERE category_code = ?')
        .run(code, name, current.code);
    } else {
      db.prepare('UPDATE mushroom SET category_name = ? WHERE category_code = ?').run(name, code);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  res.json({ ok: true });
}));

router.delete('/categories/:id', wrap((req, res) => {
  const id = Number(req.params.id);
  const current = db.prepare('SELECT * FROM category WHERE category_id = ?').get(id);
  if (!current) return res.status(404).json({ message: '分类不存在' });
  const used = db.prepare('SELECT COUNT(*) AS c FROM mushroom WHERE category_code = ?')
    .get(current.code).c;
  if (used > 0) {
    return res.status(400).json({ message: `该分类下还有 ${used} 个图鉴，请先调整分类` });
  }
  db.prepare('DELETE FROM category WHERE category_id = ?').run(id);
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------------
// 图鉴管理
// ---------------------------------------------------------------------------
const MUSHROOM_SELECT = `
  mushroom_id AS mushroomId, name, alias,
  category_code AS categoryCode, category_name AS categoryName,
  edible_type AS edibleType, growth_season AS growthSeason,
  toxicity_desc AS toxicityDesc, edible_advice AS edibleAdvice,
  content, morphology, distribution, cover_image AS coverImage,
  view_count AS viewCount, status, updated_at AS updatedAt
`;

function attachRegions(rows) {
  if (rows.length === 0) return rows;
  const ids = rows.map((row) => row.mushroomId);
  const placeholders = ids.map(() => '?').join(',');
  const links = db.prepare(`
    SELECT mushroom_id AS mushroomId, region_code AS regionCode
    FROM mushroom_region WHERE mushroom_id IN (${placeholders})
  `).all(...ids);
  const map = new Map(ids.map((id) => [id, []]));
  for (const link of links) {
    map.get(link.mushroomId)?.push(link.regionCode);
  }
  return rows.map((row) => ({ ...row, regions: map.get(row.mushroomId) ?? [] }));
}

function normalizeMushroom(body) {
  const name = String(body?.name ?? '').trim();
  const categoryCode = String(body?.categoryCode ?? '').trim();
  const edibleType = [1, 2, 3].includes(Number(body?.edibleType)) ? Number(body.edibleType) : 3;
  const text = (value) => {
    if (value == null) return null;
    const trimmed = String(value).trim();
    return trimmed === '' ? null : trimmed;
  };
  const coverImage = text(body?.coverImage);
  const regions = Array.isArray(body?.regions)
    ? [...new Set(body.regions.map((item) => String(item).trim()).filter(Boolean))]
    : [];
  return {
    name,
    alias: text(body?.alias),
    categoryCode,
    edibleType,
    growthSeason: text(body?.growthSeason),
    toxicityDesc: text(body?.toxicityDesc),
    edibleAdvice: text(body?.edibleAdvice),
    content: text(body?.content),
    morphology: text(body?.morphology),
    distribution: text(body?.distribution),
    coverImage,
    regions,
  };
}

function categoryNameOf(code) {
  return db.prepare('SELECT name FROM category WHERE code = ?').get(code)?.name ?? '';
}

function replaceRegions(mushroomId, regions) {
  db.prepare('DELETE FROM mushroom_region WHERE mushroom_id = ?').run(mushroomId);
  const insert = db.prepare(
    'INSERT OR IGNORE INTO mushroom_region (mushroom_id, region_code) VALUES (?, ?)',
  );
  for (const code of regions) insert.run(mushroomId, code);
}

router.get('/mushrooms', wrap((req, res) => {
  const { page, size, offset } = pageParams(req.query);
  const keyword = `%${String(req.query.keyword ?? '').trim()}%`;
  const categoryCode = String(req.query.categoryCode ?? '').trim();
  const edibleType = Number(req.query.edibleType) || 0;

  const conditions = [
    "(name LIKE ? OR IFNULL(alias, '') LIKE ?)",
  ];
  const params = [keyword, keyword];
  if (categoryCode) {
    conditions.push('category_code = ?');
    params.push(categoryCode);
  }
  if (edibleType > 0) {
    conditions.push('edible_type = ?');
    params.push(edibleType);
  }
  const where = `WHERE ${conditions.join(' AND ')}`;

  const total = db.prepare(`SELECT COUNT(*) AS c FROM mushroom ${where}`).get(...params).c;
  const items = db.prepare(`
    SELECT ${MUSHROOM_SELECT} FROM mushroom ${where}
    ORDER BY status DESC, mushroom_id DESC
    LIMIT ? OFFSET ?
  `).all(...params, size, offset);
  res.json({ items: attachRegions(items), total, page, size });
}));

router.get('/mushrooms/:id', wrap((req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare(`SELECT ${MUSHROOM_SELECT} FROM mushroom WHERE mushroom_id = ?`).get(id);
  if (!row) return res.status(404).json({ message: '图鉴不存在' });
  res.json({ mushroom: attachRegions([row])[0] });
}));

router.post('/mushrooms', wrap((req, res) => {
  const data = normalizeMushroom(req.body);
  if (!data.name) return res.status(400).json({ message: '名称不能为空' });
  if (!data.categoryCode || !db.prepare('SELECT 1 FROM category WHERE code = ?').get(data.categoryCode)) {
    return res.status(400).json({ message: '请选择有效的分类' });
  }
  const categoryName = categoryNameOf(data.categoryCode);
  const now = Date.now();

  db.exec('BEGIN');
  try {
    const result = db.prepare(`
      INSERT INTO mushroom (
        name, alias, category_code, category_name, edible_type,
        growth_season, toxicity_desc, edible_advice, content, morphology,
        distribution, cover_image, view_count, status, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?)
    `).run(
      data.name, data.alias, data.categoryCode, categoryName, data.edibleType,
      data.growthSeason, data.toxicityDesc, data.edibleAdvice, data.content,
      data.morphology, data.distribution, data.coverImage, now,
    );
    const id = Number(result.lastInsertRowid);
    replaceRegions(id, data.regions);
    db.exec('COMMIT');
    res.json({ mushroomId: id });
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}));

router.put('/mushrooms/:id', wrap((req, res) => {
  const id = Number(req.params.id);
  if (!db.prepare('SELECT 1 FROM mushroom WHERE mushroom_id = ?').get(id)) {
    return res.status(404).json({ message: '图鉴不存在' });
  }
  const data = normalizeMushroom(req.body);
  if (!data.name) return res.status(400).json({ message: '名称不能为空' });
  if (!data.categoryCode || !db.prepare('SELECT 1 FROM category WHERE code = ?').get(data.categoryCode)) {
    return res.status(400).json({ message: '请选择有效的分类' });
  }
  const categoryName = categoryNameOf(data.categoryCode);

  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE mushroom SET
        name = ?, alias = ?, category_code = ?, category_name = ?, edible_type = ?,
        growth_season = ?, toxicity_desc = ?, edible_advice = ?, content = ?,
        morphology = ?, distribution = ?, cover_image = ?, updated_at = ?
      WHERE mushroom_id = ?
    `).run(
      data.name, data.alias, data.categoryCode, categoryName, data.edibleType,
      data.growthSeason, data.toxicityDesc, data.edibleAdvice, data.content,
      data.morphology, data.distribution, data.coverImage, Date.now(), id,
    );
    replaceRegions(id, data.regions);
    db.exec('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}));

router.patch('/mushrooms/:id/status', wrap((req, res) => {
  const id = Number(req.params.id);
  const status = Number(req.body?.status) === 0 ? 0 : 1;
  const result = db.prepare('UPDATE mushroom SET status = ?, updated_at = ? WHERE mushroom_id = ?')
    .run(status, Date.now(), id);
  if (result.changes === 0) return res.status(404).json({ message: '图鉴不存在' });
  res.json({ ok: true, status });
}));

router.delete('/mushrooms/:id', wrap((req, res) => {
  const id = Number(req.params.id);
  db.exec('BEGIN');
  try {
    const result = db.prepare('DELETE FROM mushroom WHERE mushroom_id = ?').run(id);
    if (result.changes === 0) {
      db.exec('ROLLBACK');
      return res.status(404).json({ message: '图鉴不存在' });
    }
    db.prepare('DELETE FROM mushroom_region WHERE mushroom_id = ?').run(id);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------------
// 地区管理
// ---------------------------------------------------------------------------
function parseCities(row) {
  let cities = [];
  try {
    cities = JSON.parse(row.citiesJson ?? '[]');
  } catch {
    cities = [];
  }
  return { ...row, cities };
}

router.get('/regions', wrap((req, res) => {
  const items = db.prepare(`
    SELECT r.code, r.name, r.macro, r.cities_json AS citiesJson,
           (SELECT COUNT(DISTINCT mr.mushroom_id) FROM mushroom_region mr
            WHERE mr.region_code IN (r.macro, 'NATIONAL')) AS mushroomCount
    FROM region r
    ORDER BY r.code
  `).all();
  res.json({ items: items.map(parseCities) });
}));

function normalizeCities(body) {
  if (Array.isArray(body?.cities)) {
    return body.cities
      .map((item) => ({
        code: String(item?.code ?? '').trim(),
        name: String(item?.name ?? '').trim(),
      }))
      .filter((item) => item.code && item.name);
  }
  if (typeof body?.citiesJson === 'string') {
    JSON.parse(body.citiesJson); // 校验非法 JSON
    return JSON.parse(body.citiesJson);
  }
  return [];
}

router.post('/regions', wrap((req, res) => {
  const code = String(req.body?.code ?? '').trim();
  const name = String(req.body?.name ?? '').trim();
  const macro = String(req.body?.macro ?? '').trim();
  if (!code || !name || !macro) return res.status(400).json({ message: '编码、名称、大区不能为空' });
  if (db.prepare('SELECT 1 FROM region WHERE code = ?').get(code)) {
    return res.status(400).json({ message: '地区编码已存在' });
  }
  const cities = normalizeCities(req.body);
  db.prepare('INSERT INTO region (code, name, macro, cities_json) VALUES (?, ?, ?, ?)')
    .run(code, name, macro, JSON.stringify(cities));
  res.json({ ok: true });
}));

router.put('/regions/:code', wrap((req, res) => {
  const code = String(req.params.code);
  if (!db.prepare('SELECT 1 FROM region WHERE code = ?').get(code)) {
    return res.status(404).json({ message: '地区不存在' });
  }
  const name = String(req.body?.name ?? '').trim();
  const macro = String(req.body?.macro ?? '').trim();
  if (!name || !macro) return res.status(400).json({ message: '名称、大区不能为空' });
  const cities = normalizeCities(req.body);
  db.prepare('UPDATE region SET name = ?, macro = ?, cities_json = ? WHERE code = ?')
    .run(name, macro, JSON.stringify(cities), code);
  res.json({ ok: true });
}));

router.delete('/regions/:code', wrap((req, res) => {
  const code = String(req.params.code);
  // 图鉴关联的是大区（macro），删除省份本身不会破坏关联
  const result = db.prepare('DELETE FROM region WHERE code = ?').run(code);
  if (result.changes === 0) return res.status(404).json({ message: '地区不存在' });
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------------
// 识别记录审核
// ---------------------------------------------------------------------------
router.get('/records', wrap((req, res) => {
  const { page, size, offset } = pageParams(req.query);
  const conditions = [];
  const params = [];

  const userId = Number(req.query.userId);
  if (Number.isInteger(userId) && userId > 0) {
    conditions.push('r.user_id = ?');
    params.push(userId);
  }
  const reviewStatus = Number(req.query.reviewStatus);
  if (reviewStatus === 0 || reviewStatus === 1 || reviewStatus === 2) {
    conditions.push('r.review_status = ?');
    params.push(reviewStatus);
  }
  const keyword = String(req.query.keyword ?? '').trim();
  if (keyword) {
    conditions.push('r.predicted_name LIKE ?');
    params.push(`%${keyword}%`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const total = db.prepare(`
    SELECT COUNT(*) AS c FROM identify_record r ${where}
  `).get(...params).c;
  const rows = db.prepare(`
    SELECT r.*, u.username
    FROM identify_record r
    LEFT JOIN user u ON u.user_id = r.user_id
    ${where}
    ORDER BY r.identify_time DESC, r.record_id DESC
    LIMIT ? OFFSET ?
  `).all(...params, size, offset);

  const items = rows.map((row) => ({
    ...mapRecord(row),
    username: row.username,
  }));
  res.json({ items, total, page, size });
}));

router.get('/records/:id', wrap((req, res) => {
  const recordId = Number(req.params.id);
  const row = db.prepare(`
    SELECT r.*, u.username FROM identify_record r
    LEFT JOIN user u ON u.user_id = r.user_id
    WHERE r.record_id = ?
  `).get(recordId);
  if (!row) return res.status(404).json({ message: '记录不存在' });
  res.json({ record: { ...mapRecord(row), username: row.username } });
}));

router.put('/records/:id/review', wrap((req, res) => {
  const recordId = Number(req.params.id);
  const reviewStatus = Number(req.body?.reviewStatus);
  if (![0, 1, 2].includes(reviewStatus)) {
    return res.status(400).json({ message: '审核状态只能是 0 待审核 / 1 通过 / 2 驳回' });
  }
  const reviewRemark = req.body?.reviewRemark == null
    ? null
    : String(req.body.reviewRemark).trim() || null;
  const result = db.prepare(`
    UPDATE identify_record
    SET review_status = ?, review_remark = ?, reviewer_id = ?, review_time = ?
    WHERE record_id = ?
  `).run(reviewStatus, reviewRemark, req.auth.adminId, Date.now(), recordId);
  if (result.changes === 0) return res.status(404).json({ message: '记录不存在' });
  res.json({ ok: true });
}));

// ---------------------------------------------------------------------------
// 图片上传
// ---------------------------------------------------------------------------
const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `mushroom-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXT.has(ext) || !ALLOWED_MIME.has(file.mimetype)) {
      return cb(new Error('仅支持 jpg/png/webp 图片'));
    }
    cb(null, true);
  },
});

router.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ message: '请选择图片' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

export default router;
