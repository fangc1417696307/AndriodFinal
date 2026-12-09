import { Router } from 'express';
import { db } from '../db.js';
import { authRequired } from '../auth.js';
import { mapRecord } from '../identify.js';

const router = Router();

router.use(authRequired('user'));

function pageParams(query) {
  const page = Math.max(1, Number(query.page) || 1);
  const size = Math.min(100, Math.max(1, Number(query.size) || 20));
  return { page, size, offset: (page - 1) * size };
}

function toInt(value) {
  const number = Number(value);
  return Number.isInteger(number) ? number : null;
}

/** 我的识别记录，支持收藏、可食性、品种、关键词、审核状态筛选。 */
router.get('/', (req, res) => {
  const { page, size, offset } = pageParams(req.query);
  const conditions = ['user_id = ?'];
  const params = [req.auth.userId];

  const favorite = toInt(req.query.favorite);
  if (favorite === 0 || favorite === 1) {
    conditions.push('favorite = ?');
    params.push(favorite);
  }
  const edibleType = toInt(req.query.edibleType);
  if (edibleType != null) {
    conditions.push('edible_type = ?');
    params.push(edibleType);
  }
  const mushroomId = toInt(req.query.mushroomId);
  if (mushroomId != null) {
    conditions.push('mushroom_id = ?');
    params.push(mushroomId);
  }
  const reviewStatus = toInt(req.query.reviewStatus);
  if (reviewStatus != null) {
    conditions.push('review_status = ?');
    params.push(reviewStatus);
  }
  const keyword = String(req.query.keyword ?? '').trim();
  if (keyword) {
    conditions.push('predicted_name LIKE ?');
    params.push(`%${keyword}%`);
  }

  const where = `WHERE ${conditions.join(' AND ')}`;
  const total = db.prepare(`SELECT COUNT(*) AS c FROM identify_record ${where}`).get(...params).c;
  const rows = db.prepare(`
    SELECT * FROM identify_record ${where}
    ORDER BY identify_time DESC, record_id DESC
    LIMIT ? OFFSET ?
  `).all(...params, size, offset);

  res.json({ items: rows.map(mapRecord), total, page, size });
});

/** 记录详情，附带关联品种摘要。 */
router.get('/:id', (req, res) => {
  const recordId = Number(req.params.id);
  if (!Number.isInteger(recordId)) return res.status(400).json({ message: '参数错误' });
  const row = db.prepare(`
    SELECT * FROM identify_record WHERE record_id = ? AND user_id = ?
  `).get(recordId, req.auth.userId);
  if (!row) return res.status(404).json({ message: '记录不存在' });
  const record = mapRecord(row);
  record.mushroom = row.mushroom_id == null ? null : db.prepare(`
    SELECT mushroom_id AS mushroomId, name, edible_type AS edibleType,
           cover_image AS coverImage, toxicity_desc AS toxicityDesc,
           edible_advice AS edibleAdvice
    FROM mushroom WHERE mushroom_id = ?
  `).get(row.mushroom_id) ?? null;
  res.json({ record });
});

/** 收藏 / 取消收藏；不传 favorite 时按当前状态切换。 */
router.put('/:id/favorite', (req, res) => {
  const recordId = Number(req.params.id);
  if (!Number.isInteger(recordId)) return res.status(400).json({ message: '参数错误' });
  const row = db.prepare(`
    SELECT favorite FROM identify_record WHERE record_id = ? AND user_id = ?
  `).get(recordId, req.auth.userId);
  if (!row) return res.status(404).json({ message: '记录不存在' });

  const requested = toInt(req.body?.favorite);
  const favorite = requested === 0 || requested === 1
    ? requested
    : (row.favorite === 1 ? 0 : 1);
  db.prepare('UPDATE identify_record SET favorite = ? WHERE record_id = ?')
    .run(favorite, recordId);
  res.json({ favorite });
});

/** 删除我的记录。 */
router.delete('/:id', (req, res) => {
  const recordId = Number(req.params.id);
  if (!Number.isInteger(recordId)) return res.status(400).json({ message: '参数错误' });
  const result = db.prepare(`
    DELETE FROM identify_record WHERE record_id = ? AND user_id = ?
  `).run(recordId, req.auth.userId);
  if (result.changes === 0) return res.status(404).json({ message: '记录不存在' });
  res.json({ ok: true });
});

export default router;
