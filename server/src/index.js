import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { PORT, UPLOAD_DIR, ADMIN_DIST, IDENTIFY_ENGINE, DEEPSEEK_MODEL } from './config.js';
import { seedIfNeeded } from './seed.js';
import authRouter from './routes/auth.js';
import syncRouter from './routes/sync.js';
import adminRouter from './routes/admin.js';
import identifyRouter from './routes/identify.js';
import recordsRouter from './routes/records.js';

seedIfNeeded();

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

app.use('/api/auth', authRouter);
app.use('/api/sync', syncRouter);
app.use('/api/admin', adminRouter);
app.use('/api/identify', identifyRouter);
app.use('/api/records', recordsRouter);

app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: Date.now() });
});

// 管理端静态页面（admin/dist 构建后才会存在）
if (!fs.existsSync(ADMIN_DIST)) {
  console.warn('[提示] 未找到 admin/dist，管理页面暂不可用。请先执行：cd admin && npm install && npm run build');
}
if (fs.existsSync(ADMIN_DIST)) {
  app.use(express.static(ADMIN_DIST));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next();
    res.sendFile(path.join(ADMIN_DIST, 'index.html'));
  });
}

// 统一错误处理
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? '图片大小不能超过 5MB' : err.message;
    return res.status(400).json({ message });
  }
  const text = String(err?.message ?? '');
  if (text.includes('UNIQUE constraint failed')) {
    return res.status(400).json({ message: '数据已存在，请检查唯一字段' });
  }
  console.error('[error]', err);
  res.status(500).json({ message: text || '服务器内部错误' });
});

function lanAddresses() {
  const result = [];
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal) result.push(entry.address);
    }
  }
  return result;
}

app.listen(PORT, '0.0.0.0', () => {
  console.log('----------------------------------------------');
  console.log('Mogu 后端已启动');
  console.log(`  管理端：http://localhost:${PORT}/`);
  console.log('  管理员：admin / admin123（首次启动创建）');
  console.log(`  识别引擎：${IDENTIFY_ENGINE}${IDENTIFY_ENGINE === 'deepseek' ? `（${DEEPSEEK_MODEL}）` : '（本地模拟，配置 DEEPSEEK_API_KEY 后自动启用在线识别）'}`);
  for (const ip of lanAddresses()) {
    console.log(`  手机访问：http://${ip}:${PORT}`);
  }
  console.log('  手机需与电脑连接同一 Wi-Fi');
  console.log('----------------------------------------------');
});
