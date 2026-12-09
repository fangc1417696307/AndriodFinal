import { Router } from 'express';
import { db } from '../db.js';

const router = Router();

const MUSHROOM_COLUMNS = `
  mushroom_id AS mushroomId, name, alias,
  category_code AS categoryCode, category_name AS categoryName,
  edible_type AS edibleType, growth_season AS growthSeason,
  toxicity_desc AS toxicityDesc, edible_advice AS edibleAdvice,
  content, morphology, distribution, cover_image AS coverImage,
  view_count AS viewCount, status, updated_at AS updatedAt
`;

/**
 * App 启动 / 下拉刷新时拉取全量数据，写入本地 Room。
 * 图鉴只返回已上架（status = 1）的条目。
 */
router.get('/', (req, res) => {
  const mushrooms = db.prepare(
    `SELECT ${MUSHROOM_COLUMNS} FROM mushroom WHERE status = 1 ORDER BY mushroom_id`,
  ).all();
  const categories = db.prepare(
    'SELECT category_id AS categoryId, code, name, sort, remark FROM category ORDER BY sort, category_id',
  ).all();
  const regions = db.prepare(
    'SELECT code, name, macro, cities_json AS citiesJson FROM region ORDER BY code',
  ).all();
  const mushroomRegions = db.prepare(
    'SELECT mushroom_id AS mushroomId, region_code AS regionCode FROM mushroom_region ORDER BY mushroom_id',
  ).all();

  res.json({
    serverTime: Date.now(),
    mushrooms,
    categories,
    regions,
    mushroomRegions,
  });
});

/** 图鉴详情浏览量 +1（App 打开详情时调用，可选项）。 */
router.post('/view/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: '参数错误' });
  db.prepare('UPDATE mushroom SET view_count = view_count + 1 WHERE mushroom_id = ?').run(id);
  res.json({ ok: true });
});

export default router;
