const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const LOG_FILE = path.join(UPLOAD_DIR, 'index.json');

if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
if (!fs.existsSync(LOG_FILE)) fs.writeFileSync(LOG_FILE, '[]');

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ts = Date.now();
    const rnd = Math.random().toString(36).slice(2, 8);
    cb(null, `${ts}_${rnd}.jpg`);
  }
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOAD_DIR));
app.use(express.json({ limit: '10mb' }));

// 接收前端上传的 base64 或 blob
app.post('/api/upload', upload.single('photo'), (req, res) => {
  let filename = req.file ? req.file.filename : null;

  // 兼容 base64 上传
  if (!filename && req.body.image) {
    const base64 = req.body.image.replace(/^data:image\/\w+;base64,/, '');
    filename = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
    fs.writeFileSync(path.join(UPLOAD_DIR, filename), Buffer.from(base64, 'base64'));
  }

  if (!filename) return res.status(400).json({ ok: false, error: 'no image' });

  const record = {
    file: filename,
    ip: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
    ua: req.headers['user-agent'] || '',
    time: new Date().toISOString()
  };
  const list = JSON.parse(fs.readFileSync(LOG_FILE, 'utf8'));
  list.unshift(record);
  fs.writeFileSync(LOG_FILE, JSON.stringify(list, null, 2));

  res.json({ ok: true });
});

// 后台拿列表
app.get('/api/list', (req, res) => {
  const list = JSON.parse(fs.readFileSync(LOG_FILE, 'utf8'));
  res.json(list);
});

// 后台删一张
app.delete('/api/delete/:file', (req, res) => {
  const f = req.params.file.replace(/[^a-zA-Z0-9_.-]/g, '');
  const full = path.join(UPLOAD_DIR, f);
  if (fs.existsSync(full)) fs.unlinkSync(full);
  const list = JSON.parse(fs.readFileSync(LOG_FILE, 'utf8')).filter(x => x.file !== f);
  fs.writeFileSync(LOG_FILE, JSON.stringify(list, null, 2));
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`shoot running on http://localhost:${PORT}`);
  console.log(`admin: http://localhost:${PORT}/admin.html`);
});
