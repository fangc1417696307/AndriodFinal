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
