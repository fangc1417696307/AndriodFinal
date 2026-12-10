import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** server/ 目录 */
export const ROOT = path.resolve(__dirname, '..');
/** 仓库根目录 */
export const PROJECT_ROOT = path.resolve(ROOT, '..');

export const PORT = Number(process.env.PORT || 3000);
export const JWT_SECRET = process.env.JWT_SECRET || 'mogu-dev-secret-please-change';
export const DATA_DIR = path.join(ROOT, 'data');
export const UPLOAD_DIR = path.join(ROOT, 'uploads');
export const SEED_DIR = path.join(PROJECT_ROOT, 'app', 'src', 'main', 'assets', 'seed');
export const ADMIN_DIST = path.join(PROJECT_ROOT, 'admin', 'dist');

/** 首次启动自动创建的管理员账号 */
export const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

/** 识别引擎：deepseek（服务端调用视觉模型）或 mock（本地模拟）。 */
export const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY || '';
export const DEEPSEEK_BASE_URL = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com';
export const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-flash';
export const IDENTIFY_ENGINE = process.env.IDENTIFY_ENGINE
  || (DEEPSEEK_API_KEY ? 'deepseek' : 'mock');
/** 视觉推理较慢，默认 60 秒。 */
export const IDENTIFY_TIMEOUT_MS = Number(process.env.IDENTIFY_TIMEOUT_MS || 60000);
/** Top1 判为可食、置信度低于该值且 Top3 含毒时，按安全策略降级为「未识别」。 */
export const MIN_EDIBLE_CONFIDENCE = Number(process.env.MIN_EDIBLE_CONFIDENCE || 0.6);
