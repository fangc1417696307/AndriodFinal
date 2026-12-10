import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db } from './db.js';
import {
  DEEPSEEK_API_KEY,
  DEEPSEEK_BASE_URL,
  DEEPSEEK_MODEL,
  IDENTIFY_ENGINE,
  IDENTIFY_TIMEOUT_MS,
  MIN_EDIBLE_CONFIDENCE,
  UPLOAD_DIR,
} from './config.js';

const UNRECOGNIZED = '未识别';
const EDIBLE_UNKNOWN = 3;
const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const RECORD_IMAGE_DIR = path.join(UPLOAD_DIR, 'records');
fs.mkdirSync(RECORD_IMAGE_DIR, { recursive: true });

/** 去掉首尾空白、统一小写，用于品种名匹配。 */
function normalize(name) {
  return String(name ?? '').trim().toLowerCase();
}

function splitAliases(alias) {
  return String(alias ?? '')
    .split(/[、，,;；/]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function onShelfMushrooms() {
  return db.prepare(`
    SELECT mushroom_id AS mushroomId, name, alias, edible_type AS edibleType
    FROM mushroom WHERE status = 1 ORDER BY mushroom_id
  `).all();
}

/**
 * 品种索引：中文名 / 别名都做精确匹配。
 * 同一个别名指向多个品种时视为歧义，宁可判未识别，也不误配成有毒/可食。
 */
function buildIndex(mushrooms) {
  const byName = new Map();
  const byAlias = new Map();
  for (const mushroom of mushrooms) {
    byName.set(normalize(mushroom.name), mushroom);
  }
  for (const mushroom of mushrooms) {
    for (const alias of splitAliases(mushroom.alias)) {
      const key = normalize(alias);
      const current = byAlias.get(key);
      if (current && current.mushroomId !== mushroom.mushroomId) {
        byAlias.set(key, null);
      } else if (current !== null) {
        byAlias.set(key, mushroom);
      }
    }
  }
  return { byName, byAlias };
}

function matchMushroom(name, index) {
  const key = normalize(name);
  if (!key) return null;
  return index.byName.get(key) ?? index.byAlias.get(key) ?? null;
}

function buildPrompt(mushrooms) {
  const lines = mushrooms.map((mushroom) => {
    const aliases = splitAliases(mushroom.alias);
    const aliasText = aliases.length ? `，别名：${aliases.join('、')}` : '';
    return `${mushroom.mushroomId}. ${mushroom.name}${aliasText}`;
  });
  return `你是一个蘑菇图鉴辅助工具。用户会提供一张图片。
请只从下面的品种列表中选择候选，禁止编造列表外的品种：
${lines.join('\n')}

要求：
1. 最多给出 3 个候选，按置信度从高到低排列。
2. confidence 为 0 到 1 之间的小数，表示你对该候选的置信度。
3. 如果图片不是蘑菇，或无法可靠判断，top3 返回空数组并把 uncertain 设为 true。
4. 不要给出“可食用”结论，只做品种候选。
5. 只输出 JSON，不要输出 Markdown 代码块或解释文字。
JSON 格式：
{"top3":[{"name":"品种名","confidence":0.85}],"uncertain":false}`;
}

/** 从模型返回里截取 JSON，兼容 ```json 包裹和前后说明文字。 */
function extractJson(content) {
  const text = String(content ?? '').trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/, '')
    .replace(/```\s*$/, '')
    .trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('模型返回格式不正确');
  return text.slice(start, end + 1);
}

function parseCandidates(content) {
  const parsed = JSON.parse(extractJson(content));
  if (parsed?.uncertain === true) return [];
  const list = Array.isArray(parsed?.top3) ? parsed.top3 : [];
  return list
    .slice(0, 3)
    .map((item) => ({
      name: String(item?.name ?? '').trim(),
      confidence: Math.min(1, Math.max(0, Number(item?.confidence) || 0)),
    }))
    .filter((item) => item.name);
}

async function callDeepSeek(imageBuffer, mime, prompt) {
  if (!DEEPSEEK_API_KEY) {
    throw new Error('服务器未配置 DEEPSEEK_API_KEY');
  }
  const base = DEEPSEEK_BASE_URL.replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), IDENTIFY_TIMEOUT_MS);
  try {
    const response = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
      },
      body: JSON.stringify({
        model: DEEPSEEK_MODEL,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              {
                type: 'image_url',
                image_url: {
                  url: `data:${mime};base64,${imageBuffer.toString('base64')}`,
                  detail: 'high',
                },
              },
            ],
          },
        ],
        temperature: 0.1,
        max_tokens: 800,
        stream: false,
        // deepseek-flash 默认开启思考模式，容易把 max_tokens 耗在推理上导致 content 为空
        thinking: { type: 'disabled' },
      }),
    });
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(`DeepSeek 返回 ${response.status}${text ? `：${text.slice(0, 200)}` : ''}`);
    }
    const data = await response.json();
    return data?.choices?.[0]?.message?.content ?? '';
  } finally {
    clearTimeout(timer);
  }
}

function unrecognized(confidence, top3 = []) {
  return {
    mushroomId: null,
    predictedName: UNRECOGNIZED,
    edibleType: EDIBLE_UNKNOWN,
    confidence,
    top3,
  };
}

/** 把模型候选解析成可落库的预测结果，并按本地安全策略做降级。 */
function resolvePrediction(candidates, index, mushrooms) {
  const top3 = candidates.map((candidate) => {
    const matched = matchMushroom(candidate.name, index);
    return {
      name: matched?.name ?? candidate.name,
      confidence: candidate.confidence,
      edibleType: matched?.edibleType ?? EDIBLE_UNKNOWN,
      mushroomId: matched?.mushroomId ?? null,
    };
  });
  if (!top3.length) return unrecognized(0, []);

  const first = top3[0];
  if (first.mushroomId == null) return unrecognized(first.confidence, top3);

  const mushroom = mushrooms.find((item) => item.mushroomId === first.mushroomId);
  if (!mushroom) return unrecognized(first.confidence, top3);

  const hasToxicCandidate = top3.some((item) => item.edibleType === 2);
  if (mushroom.edibleType === 1
    && first.confidence < MIN_EDIBLE_CONFIDENCE
    && hasToxicCandidate) {
    return unrecognized(first.confidence, top3);
  }

  return {
    mushroomId: mushroom.mushroomId,
    predictedName: mushroom.name,
    edibleType: mushroom.edibleType,
    confidence: first.confidence,
    top3,
  };
}

/** 未配置 Key 时的本地模拟：结果只做演示，明确标记 source=mock。 */
function mockPrediction(mushrooms, buffer) {
  let seed = 0;
  for (let i = 0; i < buffer.length; i += 997) seed = (seed + buffer[i]) % 100000;
  const candidates = mushrooms.filter((item) => item.edibleType === 1);
  const pool = candidates.length ? candidates : mushrooms;
  const picked = pool[seed % pool.length];
  const top3 = [{
    name: picked.name,
    confidence: 0.72,
    edibleType: picked.edibleType,
    mushroomId: picked.mushroomId,
  }];
  return {
    mushroomId: picked.mushroomId,
    predictedName: picked.name,
    edibleType: picked.edibleType,
    confidence: 0.72,
    top3,
  };
}

function detectExt(originalname) {
  const ext = path.extname(String(originalname ?? '')).toLowerCase();
  return ALLOWED_EXT.has(ext) ? ext : '.jpg';
}

function detectMime(ext) {
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

export function saveRecordImage(buffer, originalname) {
  const ext = detectExt(originalname);
  const filename = `record-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  fs.writeFileSync(path.join(RECORD_IMAGE_DIR, filename), buffer);
  return `/uploads/records/${filename}`;
}

/**
 * 服务端识别：调用 DeepSeek（或本地模拟）→ 保存图片 → 落库识别记录。
 * 在线识别失败时按安全策略降级为「未识别」，仍保留记录和图片。
 */
export async function identifyAndSave({ userId, buffer, originalname }) {
  const mushrooms = onShelfMushrooms();
  if (!mushrooms.length) {
    throw new Error('图鉴数据为空，请先在管理端导入图鉴');
  }

  const index = buildIndex(mushrooms);
  let prediction;
  let warning = null;
  let source;

  if (IDENTIFY_ENGINE === 'deepseek') {
    source = 'deepseek';
    try {
      const prompt = buildPrompt(mushrooms);
      const content = await callDeepSeek(buffer, detectMime(detectExt(originalname)), prompt);
      prediction = resolvePrediction(parseCandidates(content), index, mushrooms);
    } catch (error) {
      warning = `在线识别失败：${error.message ?? '网络异常'}，已按未识别处理`;
      prediction = unrecognized(0, []);
    }
  } else {
    source = 'mock';
    prediction = mockPrediction(mushrooms, buffer);
  }

  const imageUrl = saveRecordImage(buffer, originalname);
  const identifyTime = Date.now();
  const result = db.prepare(`
    INSERT INTO identify_record (
      user_id, image_url, mushroom_id, predicted_name, edible_type, confidence,
      top3, favorite, review_status, identify_time, source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)
  `).run(
    userId,
    imageUrl,
    prediction.mushroomId,
    prediction.predictedName,
    prediction.edibleType,
    prediction.confidence,
    JSON.stringify(prediction.top3),
    identifyTime,
    source,
  );

  return {
    record: getRecord(result.lastInsertRowid),
    warning,
  };
}

export function mapRecord(row) {
  if (!row) return null;
  return {
    recordId: row.record_id,
    imageUrl: row.image_url,
    mushroomId: row.mushroom_id,
    predictedName: row.predicted_name,
    edibleType: row.edible_type,
    confidence: row.confidence,
    top3: row.top3,
    favorite: row.favorite,
    reviewStatus: row.review_status,
    reviewRemark: row.review_remark,
    reviewTime: row.review_time,
    identifyTime: row.identify_time,
    source: row.source,
  };
}

export function getRecord(recordId) {
  return mapRecord(db.prepare('SELECT * FROM identify_record WHERE record_id = ?').get(recordId));
}
