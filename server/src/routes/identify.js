import { Router } from 'express';
import multer from 'multer';
import { authRequired } from '../auth.js';
import { identifyAndSave } from '../identify.js';

const router = Router();

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      return cb(new Error('仅支持 jpg/png/webp 图片'));
    }
    cb(null, true);
  },
});

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/**
 * 上传图片并在服务端识别，返回新生成的识别记录。
 * multipart/form-data，字段名 file，最大 5MB。
 */
router.post(
  '/',
  authRequired('user'),
  upload.single('file'),
  wrap(async (req, res) => {
    if (!req.file) return res.status(400).json({ message: '请选择要识别的图片' });
    const { record, warning } = await identifyAndSave({
      userId: req.auth.userId,
      buffer: req.file.buffer,
      originalname: req.file.originalname,
    });
    res.json({ record, warning });
  }),
);

export default router;
