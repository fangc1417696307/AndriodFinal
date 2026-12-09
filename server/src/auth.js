import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from './config.js';

/** 密码使用 scrypt + 随机盐，格式 salt:hash（均为 hex）。 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const actual = crypto.scryptSync(String(password), salt, 32);
  const expected = Buffer.from(hash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

export function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

/**
 * 校验 Bearer 令牌。type 为 'admin' 或 'user'。
 */
export function authRequired(type) {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return res.status(401).json({ message: '未登录' });
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      if (type && payload.type !== type) {
        return res.status(403).json({ message: '无权访问' });
      }
      req.auth = payload;
      next();
    } catch {
      return res.status(401).json({ message: '登录已过期，请重新登录' });
    }
  };
}
