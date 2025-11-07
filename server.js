// server.js - Vulnerable Node Lab (complete server)
const express = require('express');
const bodyParser = require('body-parser');
const cookieParser = require('cookie-parser');
const multer = require('multer');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const APP_DIR = __dirname;
const DB_PATH = path.join(APP_DIR, 'data', 'data.db');

// ensure folders exist
fs.mkdirSync(path.join(APP_DIR, 'data'), { recursive: true });
fs.mkdirSync(path.join(APP_DIR, 'uploads'), { recursive: true });
fs.mkdirSync(path.join(APP_DIR, 'public'), { recursive: true });
fs.mkdirSync(path.join(APP_DIR, 'views', 'partials'), { recursive: true });

const db = new sqlite3.Database(DB_PATH);

// Express app setup
const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(APP_DIR, 'views'));
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(cookieParser());
app.use('/uploads', express.static(path.join(APP_DIR, 'uploads')));
app.use(express.static(path.join(APP_DIR, 'public')));

// Multer - simple insecure upload (no validation)
const upload = multer({ dest: path.join(APP_DIR, 'uploads/') });

// ---------- GLOBAL LOCALS (to fix title error & header variables) ----------
app.use((req, res, next) => {
  res.locals.title = 'Vulnerable Node Lab';
  res.locals.user = req.cookies?.user || null;
  res.locals.currentPath = req.path;
  next();
});
// ---------------------------------------------------------------------------

// Optional DB init: create minimal schema and seed example rows if tables are missing/empty
function initDbIfNeeded() {
  db.serialize(() => {
    // Create tables if not exist — include created_at on comments with default
    db.run(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE,
      password TEXT
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      description TEXT,
      price REAL
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER,
      author TEXT,
      comment TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY(product_id) REFERENCES products(id)
    )`, (err) => {
      if (err) console.error('Error creating comments table:', err);
    });

    // Migrate existing comments table if missing created_at
    db.all(`PRAGMA table_info(comments)`, (err, cols) => {
      if (err) {
        console.error('PRAGMA table_info error:', err);
        return;
      }
      const hasCreatedAt = cols && cols.some(c => c.name === 'created_at');
      if (!hasCreatedAt) {
        console.log('Migrating: adding created_at column to comments');
        db.run(`ALTER TABLE comments ADD COLUMN created_at TEXT DEFAULT (datetime('now'))`, (alterErr) => {
          if (alterErr) {
            console.error('Failed to ALTER comments table:', alterErr);
            return;
          }
          db.run(`UPDATE comments SET created_at = datetime('now') WHERE created_at IS NULL`, (uErr) => {
            if (uErr) console.error('Failed to backfill created_at:', uErr);
          });
        });
      }
    });

    // Seed users & products if empty
    db.get('SELECT COUNT(*) as cnt FROM users', (err, row) => {
      if (!err && row && row.cnt === 0) {
        db.run("INSERT INTO users (username, password) VALUES (?, ?)", ['admin', 'password']);
        db.run("INSERT INTO users (username, password) VALUES (?, ?)", ['alice', 'alice123']);
      }
    });

    db.get('SELECT COUNT(*) as cnt FROM products', (err, row) => {
      if (!err && row && row.cnt === 0) {
        db.run("INSERT INTO products (name, description, price) VALUES (?, ?, ?)",
          ['Red Bicycle', 'A shiny red bicycle. Great for the city.', 149.99]);
        db.run("INSERT INTO products (name, description, price) VALUES (?, ?, ?)",
          ['Blue Hoodie', 'Comfortable cotton hoodie.', 39.50]);
      }
    });
  });
}

// call init
initDbIfNeeded();

// --- Routes ---

// Home
app.get('/', (req, res) => {
  res.render('index', { title: 'Home' });
});

// Products list
app.get('/products', (req, res) => {
  db.all('SELECT id, name, price FROM products', [], (err, rows) => {
    if (err) {
      console.error('Database error:', err);
      return res.status(500).render('error', { title: 'Error', message: 'DB error: ' + err.message });
    }
    res.render('products', { title: 'Products', products: rows });
  });
});

// Product detail (intentionally vulnerable to SQL injection)
app.get('/product', (req, res) => {
  const id = req.query.id || '';
  const q = 'SELECT * FROM products WHERE id = ' + id;
  db.get(q, [], (err, row) => {
    if (err) return res.status(500).render('error', { title: 'Error', message: 'DB error: ' + err.message });
    if (!row) return res.status(404).render('error', { title: 'Not Found', message: 'Product not found' });

    db.all('SELECT author, comment, created_at FROM comments WHERE product_id = ?', [row.id], (err2, comments) => {
      if (err2) return res.status(500).render('error', { title: 'Error', message: 'DB error' });
      res.render('product', { title: row.name, product: row, comments });
    });
  });
});

// Post comment (no sanitization)
app.post('/comment', (req, res) => {
  const { product_id, author, comment } = req.body;
  if (!product_id) return res.status(400).render('error', { title: 'Error', message: 'Missing product_id' });
  db.run('INSERT INTO comments (product_id, author, comment) VALUES (?, ?, ?)',
    [product_id, author || 'anonymous', comment || ''], function (err) {
      if (err) return res.status(500).render('error', { title: 'Error', message: 'DB error' });
      res.redirect('/product?id=' + product_id);
    });
});

// Search (reflected XSS)
app.get('/search', (req, res) => {
  const q = req.query.q || '';
  res.render('search', { title: 'Search', q });
});

// LOGIN (insecure plaintext password)
app.get('/login', (req, res) => {
  res.render('login', { title: 'Login' });
});

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password)
    return res.status(400).render('error', { title: 'Error', message: 'Missing credentials' });

  db.get('SELECT id, username FROM users WHERE username = ? AND password = ?', [username, password], (err, user) => {
    if (err) return res.status(500).render('error', { title: 'Error', message: 'DB error' });
    if (!user) return res.status(403).render('error', { title: 'Error', message: 'Invalid credentials' });

    res.cookie('user', user.username, { httpOnly: false });
    res.render('message', { title: 'Welcome', message: `Welcome ${user.username}` });
  });
});

// Upload routes
app.get('/upload', (req, res) => {
  res.render('upload', { title: 'Upload' });
});

app.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file)
    return res.status(400).render('error', { title: 'Error', message: 'No file uploaded' });
  res.render('message', {
    title: 'Uploaded',
    message: `Uploaded to: <a href="/uploads/${req.file.filename}">${req.file.originalname}</a>`
  });
});

// Admin (no auth)
app.get('/admin-secret', (req, res) => {
  res.render('admin-secret', { title: 'Admin Secret', serverDate: new Date().toString() });
});

// Who am I (cookies)
app.get('/whoami', (req, res) => {
  res.render('whoami', { title: 'Who Am I', cookies: req.cookies });
});

// Health
app.get('/_health', (req, res) => {
  res.json({ status: 'ok', now: new Date().toISOString() });
});

// Comments list
app.get('/comments', (req, res) => {
  const sql = `
    SELECT c.id, c.product_id, c.author, c.comment, c.created_at, p.name as product_name
    FROM comments c
    LEFT JOIN products p ON p.id = c.product_id
    ORDER BY c.created_at DESC
  `;
  db.all(sql, [], (err, rows) => {
    if (err)
      return res.status(500).render('error', { title: 'Error', message: 'DB error: ' + err.message });
    res.render('comments', { title: 'Comments', comments: rows });
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).render('error', { title: 'Not Found', message: 'Not Found' });
});

// Generic error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).render('error', { title: 'Server Error', message: 'Internal Server Error' });
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('📦 Database checked at', DB_PATH);
  console.log(`🚀 Server running at http://0.0.0.0:${PORT}`);
  console.log('Routes: /, /products, /product?id=, /search, /login, /upload, /admin-secret, /whoami');
});


