const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, 'data', 'memoir.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// 建表
db.exec(`
  CREATE TABLE IF NOT EXISTS chapters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL DEFAULT '',
    subtitle TEXT DEFAULT '',
    cover_color TEXT DEFAULT '#f4e8d8',
    cover_image TEXT DEFAULT '',
    photo_date TEXT DEFAULT '',
    location TEXT DEFAULT '',
    mood TEXT DEFAULT '',
    sort_order INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chapter_id INTEGER NOT NULL,
    filename TEXT NOT NULL,
    original_name TEXT DEFAULT '',
    thumbnail TEXT DEFAULT '',
    sort_order INTEGER DEFAULT 0,
    FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS music (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL DEFAULT '未命名',
    filename TEXT NOT NULL,
    is_active INTEGER DEFAULT 0,
    sort_order INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT DEFAULT ''
  );
`);

// 默认设置
const upsertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');

// 迁移：给 chapters 表添加新字段（兼容已有数据库）
try {
  db.exec(`ALTER TABLE chapters ADD COLUMN photo_date TEXT DEFAULT ''`);
} catch (e) { /* 列已存在则忽略 */ }
try {
  db.exec(`ALTER TABLE chapters ADD COLUMN location TEXT DEFAULT ''`);
} catch (e) { /* 列已存在则忽略 */ }
try {
  db.exec(`ALTER TABLE chapters ADD COLUMN mood TEXT DEFAULT ''`);
} catch (e) { /* 列已存在则忽略 */ }

upsertSetting.run('album_title', '我们的故事');
upsertSetting.run('album_subtitle', '那些年，最美的时光');

// ========== Chapters ==========
const chapterStmts = {
  all: db.prepare('SELECT * FROM chapters ORDER BY sort_order, id'),
  getById: db.prepare('SELECT * FROM chapters WHERE id = ?'),
  insert: db.prepare('INSERT INTO chapters (title, subtitle, cover_color, cover_image, photo_date, location, mood, sort_order) VALUES (@title, @subtitle, @cover_color, @cover_image, @photo_date, @location, @mood, @sort_order)'),
  update: db.prepare('UPDATE chapters SET title=@title, subtitle=@subtitle, cover_color=@cover_color, cover_image=@cover_image, photo_date=@photo_date, location=@location, mood=@mood, sort_order=@sort_order WHERE id=@id'),
  delete: db.prepare('DELETE FROM chapters WHERE id = ?'),
  maxOrder: db.prepare('SELECT COALESCE(MAX(sort_order),0) as max_order FROM chapters'),
};

const Chapters = {
  all() { return chapterStmts.all.all(); },
  getById(id) { return chapterStmts.getById.get(id); },
  create(data) {
    const maxOrder = chapterStmts.maxOrder.get().max_order;
    return chapterStmts.insert.run({ title: data.title || '', subtitle: data.subtitle || '', cover_color: data.cover_color || '#f4e8d8', cover_image: data.cover_image || '', photo_date: data.photo_date || '', location: data.location || '', mood: data.mood || '', sort_order: data.sort_order ?? maxOrder + 1 });
  },
  update(id, data) {
    return chapterStmts.update.run({ id, title: data.title, subtitle: data.subtitle, cover_color: data.cover_color, cover_image: data.cover_image, photo_date: data.photo_date, location: data.location, mood: data.mood, sort_order: data.sort_order });
  },
  delete(id) { return chapterStmts.delete.run(id); },
  reorder(ids) {
    const stmt = db.prepare('UPDATE chapters SET sort_order = ? WHERE id = ?');
    const tx = db.transaction((ids) => { ids.forEach((id, i) => stmt.run(i + 1, id)); });
    tx(ids);
  }
};

// ========== Photos ==========
const photoStmts = {
  byChapter: db.prepare('SELECT * FROM photos WHERE chapter_id = ? ORDER BY sort_order, id'),
  all: db.prepare('SELECT * FROM photos ORDER BY chapter_id, sort_order, id'),
  getById: db.prepare('SELECT * FROM photos WHERE id = ?'),
  insert: db.prepare('INSERT INTO photos (chapter_id, filename, original_name, thumbnail, sort_order) VALUES (@chapter_id, @filename, @original_name, @thumbnail, @sort_order)'),
  update: db.prepare('UPDATE photos SET chapter_id=@chapter_id, sort_order=@sort_order WHERE id=@id'),
  delete: db.prepare('DELETE FROM photos WHERE id = ?'),
  maxOrder: db.prepare('SELECT COALESCE(MAX(sort_order),0) as max_order FROM photos WHERE chapter_id = ?'),
};

const Photos = {
  byChapter(chapterId) { return photoStmts.byChapter.all(chapterId); },
  all() { return photoStmts.all.all(); },
  getById(id) { return photoStmts.getById.get(id); },
  create(data) {
    const maxOrder = photoStmts.maxOrder.get(data.chapter_id).max_order;
    return photoStmts.insert.run({
      chapter_id: data.chapter_id, filename: data.filename, original_name: data.original_name || '',
      thumbnail: data.thumbnail || '', sort_order: data.sort_order ?? maxOrder + 1
    });
  },
  update(id, data) {
    return photoStmts.update.run({ id, chapter_id: data.chapter_id, sort_order: data.sort_order });
  },
  delete(id) { return photoStmts.delete.run(id); },
  reorder(ids) {
    const stmt = db.prepare('UPDATE photos SET sort_order = ? WHERE id = ?');
    const tx = db.transaction((ids) => { ids.forEach((id, i) => stmt.run(i + 1, id)); });
    tx(ids);
  }
};

// ========== Music ==========
const musicStmts = {
  all: db.prepare('SELECT * FROM music ORDER BY sort_order, id'),
  active: db.prepare('SELECT * FROM music WHERE is_active = 1 ORDER BY sort_order, id'),
  insert: db.prepare('INSERT INTO music (title, filename, is_active, sort_order) VALUES (@title, @filename, @is_active, @sort_order)'),
  delete: db.prepare('DELETE FROM music WHERE id = ?'),
  getById: db.prepare('SELECT * FROM music WHERE id = ?'),
  setActive: db.prepare('UPDATE music SET is_active = ? WHERE id = ?'),
  maxOrder: db.prepare('SELECT COALESCE(MAX(sort_order),0) as max_order FROM music'),
};

const Music = {
  all() { return musicStmts.all.all(); },
  active() { return musicStmts.active.all(); },
  getById(id) { return musicStmts.getById.get(id); },
  create(data) {
    const maxOrder = musicStmts.maxOrder.get().max_order;
    return musicStmts.insert.run({ title: data.title || '未命名', filename: data.filename, is_active: data.is_active ? 1 : 0, sort_order: data.sort_order ?? maxOrder + 1 });
  },
  delete(id) { return musicStmts.delete.run(id); },
  setActive(id, active) { return musicStmts.setActive.run(active ? 1 : 0, id); }
};

// ========== Settings ==========
const settingStmts = {
  get: db.prepare('SELECT value FROM settings WHERE key = ?'),
  set: db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)'),
  all: db.prepare('SELECT * FROM settings'),
};

const Settings = {
  get(key) { const row = settingStmts.get.get(key); return row ? row.value : null; },
  set(key, value) { return settingStmts.set.run(key, value); },
  all() { return settingStmts.all.all(); }
};

module.exports = { db, Chapters, Photos, Music, Settings };
