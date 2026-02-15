const express = require('express');
const cors = require('cors');
const multer = require('multer');
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');
const { Chapters, Photos, Music, Settings } = require('./database');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

// 静态文件
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/admin', express.static(path.join(__dirname, 'admin/dist')));

// ========== 文件上传配置 ==========
const photoStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, 'uploads/photos')),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
  }
});
const photoUpload = multer({
  storage: photoStorage,
  fileFilter: (req, file, cb) => {
    if (/^image\//.test(file.mimetype)) cb(null, true);
    else cb(new Error('只能上传图片文件'));
  },
  limits: { fileSize: 20 * 1024 * 1024 }
});

const musicStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, 'uploads/music')),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
  }
});
const musicUpload = multer({
  storage: musicStorage,
  fileFilter: (req, file, cb) => {
    if (/^audio\//.test(file.mimetype)) cb(null, true);
    else cb(new Error('只能上传音频文件'));
  },
  limits: { fileSize: 50 * 1024 * 1024 }
});

// 生成缩略图
async function createThumbnail(filename) {
  const src = path.join(__dirname, 'uploads/photos', filename);
  const thumbName = `thumb_${filename}`;
  const dest = path.join(__dirname, 'uploads/thumbnails', thumbName);
  try {
    await sharp(src).resize(400, 400, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80 }).toFile(dest);
    return thumbName;
  } catch (e) {
    console.error('缩略图生成失败:', e.message);
    return '';
  }
}

// ========== 前台 API ==========
app.get('/api/album', (req, res) => {
  try {
    const chapters = Chapters.all();
    const allPhotos = Photos.all();
    const music = Music.active();
    const settings = Settings.all();

    const albumData = chapters.map(ch => ({
      ...ch,
      photos: allPhotos.filter(p => p.chapter_id === ch.id)
    }));

    res.json({
      settings: Object.fromEntries(settings.map(s => [s.key, s.value])),
      chapters: albumData,
      music
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ========== 章节 API ==========
app.get('/api/chapters', (req, res) => {
  res.json(Chapters.all());
});

app.post('/api/chapters', (req, res) => {
  try {
    const result = Chapters.create(req.body);
    res.json({ id: result.lastInsertRowid, ...req.body });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/chapters/reorder', (req, res) => {
  try {
    Chapters.reorder(req.body.ids);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/chapters/:id', (req, res) => {
  try {
    Chapters.update(Number(req.params.id), req.body);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/chapters/:id', (req, res) => {
  try {
    Chapters.delete(Number(req.params.id));
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ========== 照片 API ==========
app.get('/api/photos', (req, res) => {
  const chapterId = req.query.chapter_id;
  if (chapterId) {
    res.json(Photos.byChapter(Number(chapterId)));
  } else {
    res.json(Photos.all());
  }
});

app.post('/api/photos/upload', photoUpload.array('photos', 50), async (req, res) => {
  try {
    const chapterId = Number(req.body.chapter_id);
    if (!chapterId) return res.status(400).json({ error: '缺少 chapter_id' });

    const results = [];
    for (const file of req.files) {
      const thumbnail = await createThumbnail(file.filename);
      const result = Photos.create({
        chapter_id: chapterId,
        filename: file.filename,
        original_name: Buffer.from(file.originalname, 'latin1').toString('utf8'),
        thumbnail
      });
      results.push({ id: result.lastInsertRowid, filename: file.filename, thumbnail });
    }
    res.json(results);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/photos/reorder', (req, res) => {
  try {
    Photos.reorder(req.body.ids);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/photos/:id', (req, res) => {
  try {
    const photo = Photos.getById(Number(req.params.id));
    if (!photo) return res.status(404).json({ error: '照片不存在' });
    Photos.update(Number(req.params.id), {
      chapter_id: req.body.chapter_id ?? photo.chapter_id,
      sort_order: req.body.sort_order ?? photo.sort_order
    });
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/photos/:id', (req, res) => {
  try {
    const photo = Photos.getById(Number(req.params.id));
    if (photo) {
      // 删除文件
      const photoPath = path.join(__dirname, 'uploads/photos', photo.filename);
      const thumbPath = path.join(__dirname, 'uploads/thumbnails', photo.thumbnail);
      if (fs.existsSync(photoPath)) fs.unlinkSync(photoPath);
      if (photo.thumbnail && fs.existsSync(thumbPath)) fs.unlinkSync(thumbPath);
      Photos.delete(Number(req.params.id));
    }
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ========== 音乐 API ==========
app.get('/api/music', (req, res) => {
  res.json(Music.all());
});

app.post('/api/music/upload', musicUpload.single('music'), (req, res) => {
  try {
    const title = req.body.title || path.parse(req.file.originalname).name;
    const result = Music.create({
      title,
      filename: req.file.filename,
      is_active: req.body.is_active === 'true' || req.body.is_active === '1'
    });
    res.json({ id: result.lastInsertRowid, title, filename: req.file.filename });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/music/:id/active', (req, res) => {
  try {
    Music.setActive(Number(req.params.id), req.body.is_active);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/music/:id', (req, res) => {
  try {
    const music = Music.getById(Number(req.params.id));
    if (music) {
      const filePath = path.join(__dirname, 'uploads/music', music.filename);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      Music.delete(Number(req.params.id));
    }
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ========== 设置 API ==========
app.get('/api/settings', (req, res) => {
  const settings = Settings.all();
  res.json(Object.fromEntries(settings.map(s => [s.key, s.value])));
});

app.put('/api/settings', (req, res) => {
  try {
    for (const [key, value] of Object.entries(req.body)) {
      Settings.set(key, value);
    }
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// admin SPA fallback
app.get('/admin/*', (req, res) => {
  res.sendFile(path.join(__dirname, 'admin/dist/index.html'));
});

app.listen(PORT, () => {
  console.log(`✨ 回忆录服务已启动: http://localhost:${PORT}`);
  console.log(`📖 前台相册: http://localhost:${PORT}`);
  console.log(`⚙️  后台管理: http://localhost:${PORT}/admin`);
});
