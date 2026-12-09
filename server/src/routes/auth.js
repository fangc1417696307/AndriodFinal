import { Router } from 'express';
import { db } from '../db.js';
import { hashPassword, verifyPassword, signToken, authRequired } from '../auth.js';

const router = Router();

const USER_COLUMNS = `
  user_id AS userId, username, real_name AS realName, phone, avatar,
  status, created_at AS createdAt
`;

function publicUser(row) {
  return {
    // 兼容原始行（user_id）和别名行（userId）
    userId: row.userId ?? row.user_id,
    username: row.username,
    realName: row.realName ?? row.real_name,
    phone: row.phone,
    avatar: row.avatar,
    status: row.status,
    createdAt: row.createdAt ?? row.created_at,
  };
}

function findUser(username) {
  return db.prepare('SELECT * FROM user WHERE username = ? LIMIT 1').get(username);
}

/** App 登录：用户名 + 密码，返回 JWT。 */
router.post('/login', (req, res) => {
  const username = String(req.body?.username ?? '').trim();
  const password = String(req.body?.password ?? '');
  if (!username || !password) {
    return res.status(400).json({ message: '请输入用户名和密码' });
  }
  const user = findUser(username);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(400).json({ message: '用户名或密码错误' });
  }
  if (user.status !== 1) {
    return res.status(403).json({ message: '账号已被禁用，请联系管理员' });
  }
  const token = signToken({ type: 'user', userId: user.user_id, username: user.username });
  res.json({ token, user: publicUser(user) });
});

/** App 注册：用户名 3-20 位，密码 6-32 位。 */
router.post('/register', (req, res) => {
  const username = String(req.body?.username ?? '').trim();
  const password = String(req.body?.password ?? '');
  if (username.length < 3 || username.length > 20) {
    return res.status(400).json({ message: '用户名需为 3-20 位' });
  }
  if (password.length < 6 || password.length > 32) {
    return res.status(400).json({ message: '密码需为 6-32 位' });
  }
  if (findUser(username)) {
    return res.status(400).json({ message: '用户名已存在' });
  }
  const now = Date.now();
  const result = db.prepare(`
    INSERT INTO user (username, password_hash, real_name, phone, avatar, status, created_at)
    VALUES (?, ?, ?, NULL, NULL, 1, ?)
  `).run(username, hashPassword(password), username, now);

  const user = db.prepare(`SELECT ${USER_COLUMNS} FROM user WHERE user_id = ?`)
    .get(Number(result.lastInsertRowid));
  const token = signToken({ type: 'user', userId: user.userId, username: user.username });
  res.json({ token, user: publicUser(user) });
});

/** 当前登录用户信息（用于 App 启动时校验登录态）。 */
router.get('/me', authRequired('user'), (req, res) => {
  const user = db.prepare(`SELECT ${USER_COLUMNS} FROM user WHERE user_id = ?`)
    .get(req.auth.userId);
  if (!user) return res.status(401).json({ message: '用户不存在' });
  if (user.status !== 1) return res.status(403).json({ message: '账号已被禁用' });
  res.json({ user: publicUser(user) });
});

/** 修改资料。 */
router.put('/profile', authRequired('user'), (req, res) => {
  const realName = String(req.body?.realName ?? '').trim();
  const phone = req.body?.phone == null ? null : String(req.body.phone).trim() || null;
  const avatar = req.body?.avatar == null ? null : String(req.body.avatar).trim() || null;
  if (!realName) return res.status(400).json({ message: '姓名不能为空' });
  db.prepare('UPDATE user SET real_name = ?, phone = ?, avatar = ? WHERE user_id = ?')
    .run(realName, phone, avatar, req.auth.userId);
  const user = db.prepare(`SELECT ${USER_COLUMNS} FROM user WHERE user_id = ?`)
    .get(req.auth.userId);
  res.json({ user: publicUser(user) });
});

/** 修改密码，需校验原密码。 */
router.post('/change-password', authRequired('user'), (req, res) => {
  const oldPassword = String(req.body?.oldPassword ?? '');
  const newPassword = String(req.body?.newPassword ?? '');
  if (newPassword.length < 6 || newPassword.length > 32) {
    return res.status(400).json({ message: '新密码需为 6-32 位' });
  }
  const user = db.prepare('SELECT * FROM user WHERE user_id = ?').get(req.auth.userId);
  if (!user || !verifyPassword(oldPassword, user.password_hash)) {
    return res.status(400).json({ message: '原密码不正确' });
  }
  db.prepare('UPDATE user SET password_hash = ? WHERE user_id = ?')
    .run(hashPassword(newPassword), req.auth.userId);
  res.json({ ok: true });
});

export default router;
