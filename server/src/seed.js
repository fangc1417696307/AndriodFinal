import fs from 'node:fs';
import path from 'node:path';
import { db } from './db.js';
import { SEED_DIR, PROJECT_ROOT, UPLOAD_DIR, ADMIN_USERNAME, ADMIN_PASSWORD } from './config.js';
import { hashPassword } from './auth.js';

function readSeedJson(file) {
  return JSON.parse(fs.readFileSync(path.join(SEED_DIR, file), 'utf8'));
}

/**
 * 首次启动导入图鉴种子数据，并创建默认管理员。
 * 数据已存在时跳过，不会覆盖管理端后来的修改。
 */
export function seedIfNeeded() {
  // 首次运行时把 App 内置封面复制到上传目录，仓库无需重复保存图片
  const coverSrc = path.join(PROJECT_ROOT, 'app', 'src', 'main', 'assets', 'covers');
  const coverDst = path.join(UPLOAD_DIR, 'covers');
  if (fs.existsSync(coverSrc) && !fs.existsSync(coverDst)) {
    fs.cpSync(coverSrc, coverDst, { recursive: true });
    console.log('[seed] 已复制内置封面图到 server/uploads/covers');
  }

  const adminCount = db.prepare('SELECT COUNT(*) AS c FROM admin_user').get().c;
  if (adminCount === 0) {
    db.prepare('INSERT INTO admin_user (username, password_hash, created_at) VALUES (?, ?, ?)')
      .run(ADMIN_USERNAME, hashPassword(ADMIN_PASSWORD), Date.now());
    console.log(`[seed] 已创建管理员账号：${ADMIN_USERNAME} / ${ADMIN_PASSWORD}`);
  }

  // 演示账号，便于课程验收
  if (!db.prepare('SELECT 1 FROM user WHERE username = ?').get('demo')) {
    db.prepare(`
      INSERT INTO user (username, password_hash, real_name, phone, avatar, status, created_at)
      VALUES (?, ?, ?, NULL, NULL, 1, ?)
    `).run('demo', hashPassword('123456'), '演示用户', Date.now());
    console.log('[seed] 已创建演示账号：demo / 123456');
  }

  const mushroomCount = db.prepare('SELECT COUNT(*) AS c FROM mushroom').get().c;
  if (mushroomCount > 0) return;

  const categories = readSeedJson('categories.json');
  const mushrooms = readSeedJson('mushrooms.json');
  const regionsFile = readSeedJson('regions.json');

  const insertCategory = db.prepare(
    'INSERT INTO category (code, name, sort, remark) VALUES (?, ?, ?, ?)',
  );
  const insertMushroom = db.prepare(`
    INSERT INTO mushroom (
      mushroom_id, name, alias, category_code, category_name, edible_type,
      growth_season, toxicity_desc, edible_advice, content, morphology,
      distribution, cover_image, view_count, status, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertLink = db.prepare(
    'INSERT OR IGNORE INTO mushroom_region (mushroom_id, region_code) VALUES (?, ?)',
  );
  const insertRegion = db.prepare(
    'INSERT INTO region (code, name, macro, cities_json) VALUES (?, ?, ?, ?)',
  );

  db.exec('BEGIN');
  try {
    for (const c of categories) {
      insertCategory.run(c.code, c.name, c.sort ?? 0, c.remark ?? null);
    }
    for (const m of mushrooms) {
      // 种子里的 coverImage 形如 covers/xx.jpg，统一改成本服务器可访问的路径
      const cover = m.coverImage ? `/uploads/${m.coverImage}` : null;
      insertMushroom.run(
        m.mushroomId,
        m.name,
        m.alias ?? null,
        m.categoryCode ?? '',
        m.categoryName ?? '',
        m.edibleType ?? 3,
        m.growthSeason ?? null,
        m.toxicityDesc ?? null,
        m.edibleAdvice ?? null,
        m.content ?? null,
        m.morphology ?? null,
        m.distribution ?? null,
        cover,
        0,
        1,
        Date.now(),
      );
      for (const code of m.regions ?? []) {
        insertLink.run(m.mushroomId, code);
      }
    }
    for (const p of regionsFile.provinces ?? []) {
      insertRegion.run(p.code, p.name, p.macro, JSON.stringify(p.cities ?? []));
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  console.log(
    `[seed] 已导入 ${mushrooms.length} 个图鉴、${categories.length} 个分类、${(regionsFile.provinces ?? []).length} 个省级地区`,
  );
}
