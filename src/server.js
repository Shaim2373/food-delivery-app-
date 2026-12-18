require('dotenv').config();
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const { createDatabase } = require('./db');

function createApp(options = {}) {
  const db = options.db || createDatabase(options.databaseFile);
  const adminKey = options.adminKey ?? process.env.ADMIN_KEY;
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(express.json({ limit: '32kb' }));
  app.use(express.static(path.join(__dirname, '..', 'public')));

  const adminOnly = (req, res, next) => {
    if (!adminKey || !req.get('x-admin-key') || req.get('x-admin-key') !== adminKey) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    next();
  };
  const clean = value => typeof value === 'string' ? value.trim() : '';
  const validPrice = value => Number.isFinite(Number(value)) && Number(value) >= 0;

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

  app.get('/api/menu', (req, res) => {
    const q = clean(req.query.q).toLowerCase();
    const category = clean(req.query.category);
    let items = db.prepare('SELECT id, name, category, description, price, emoji, available FROM menu_items WHERE available = 1 ORDER BY category, name').all();
    if (category && category !== 'All') items = items.filter(item => item.category === category);
    if (q) items = items.filter(item => [item.name, item.description, item.category].some(v => v.toLowerCase().includes(q)));
    res.json({ items, categories: ['All', ...new Set(db.prepare('SELECT category FROM menu_items WHERE available = 1 ORDER BY category').all().map(x => x.category))] });
  });

  app.post('/api/orders', (req, res) => {
    const { name, phone, address, paymentMethod, notes = '', items } = req.body || {};
    if (!clean(name) || clean(name).length > 80 || !/^[+\d()\-\s]{7,20}$/.test(clean(phone)) ||
        !clean(address) || clean(address).length > 300 ||
        !['Cash on delivery', 'Pay at pickup'].includes(paymentMethod) ||
        !Array.isArray(items) || items.length < 1 || items.length > 30) {
      return res.status(400).json({ error: 'Please provide valid customer, delivery and item details.' });
    }
    const quantities = new Map();
    for (const item of items) {
      if (!Number.isInteger(item.menuItemId) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) {
        return res.status(400).json({ error: 'Invalid item or quantity.' });
      }
      quantities.set(item.menuItemId, (quantities.get(item.menuItemId) || 0) + item.quantity);
    }
    if ([...quantities.values()].some(qty => qty > 20)) return res.status(400).json({ error: 'Maximum 20 of each item.' });
    const getItem = db.prepare('SELECT id, name, price FROM menu_items WHERE id = ? AND available = 1');
    const selected = [...quantities].map(([id, quantity]) => ({ item: getItem.get(id), quantity }));
    if (selected.some(row => !row.item)) return res.status(400).json({ error: 'One or more menu items are unavailable.' });
    const subtotal = Math.round(selected.reduce((sum, row) => sum + row.item.price * row.quantity, 0) * 100) / 100;
    const deliveryFee = subtotal >= 30 ? 0 : 3;
    const createOrder = db.transaction(() => {
      const result = db.prepare(`INSERT INTO orders (customer_name, phone, address, payment_method, notes, subtotal, delivery_fee, total)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(clean(name), clean(phone), clean(address), paymentMethod, clean(notes).slice(0, 500), subtotal, deliveryFee, subtotal + deliveryFee);
      const insert = db.prepare('INSERT INTO order_items (order_id, menu_item_id, name, price, quantity) VALUES (?, ?, ?, ?, ?)');
      selected.forEach(row => insert.run(result.lastInsertRowid, row.item.id, row.item.name, row.item.price, row.quantity));
      return Number(result.lastInsertRowid);
    });
    const id = createOrder();
    res.status(201).json({ order: db.prepare('SELECT id, total, status, created_at AS createdAt FROM orders WHERE id = ?').get(id) });
  });

  app.get('/api/orders', (req, res) => {
    const phone = clean(req.query.phone);
    if (!/^[+\d()\-\s]{7,20}$/.test(phone)) return res.status(400).json({ error: 'A valid phone number is required.' });
    const orders = db.prepare('SELECT id, total, status, created_at AS createdAt FROM orders WHERE phone = ? ORDER BY id DESC LIMIT 30').all(phone);
    res.json({ orders });
  });

  app.get('/api/admin/orders', adminOnly, (_req, res) => {
    const orders = db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 100').all();
    const items = db.prepare('SELECT order_id AS orderId, name, price, quantity FROM order_items ORDER BY id').all();
    res.json({ orders: orders.map(order => ({ ...order, items: items.filter(item => item.orderId === order.id) })) });
  });

  app.patch('/api/admin/orders/:id', adminOnly, (req, res) => {
    const statuses = ['Received', 'Preparing', 'Out for delivery', 'Completed', 'Cancelled'];
    if (!Number.isInteger(Number(req.params.id)) || !statuses.includes(req.body?.status)) return res.status(400).json({ error: 'Invalid order status.' });
    const result = db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(req.body.status, Number(req.params.id));
    if (!result.changes) return res.status(404).json({ error: 'Order not found.' });
    res.json({ success: true });
  });

  app.post('/api/admin/menu', adminOnly, (req, res) => {
    const { name, category, description = '', price, emoji = '🍽️' } = req.body || {};
    if (!clean(name) || clean(name).length > 100 || !clean(category) || clean(category).length > 50 || !validPrice(price) || !clean(emoji)) {
      return res.status(400).json({ error: 'Valid name, category and non-negative price are required.' });
    }
    const result = db.prepare('INSERT INTO menu_items (name, category, description, price, emoji) VALUES (?, ?, ?, ?, ?)')
      .run(clean(name), clean(category), clean(description).slice(0, 300), Number(price), clean(emoji).slice(0, 8));
    res.status(201).json({ id: Number(result.lastInsertRowid) });
  });

  app.patch('/api/admin/menu/:id', adminOnly, (req, res) => {
    const id = Number(req.params.id);
    const current = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id);
    if (!Number.isInteger(id) || !current) return res.status(404).json({ error: 'Menu item not found.' });
    const next = { name: clean(req.body?.name ?? current.name), category: clean(req.body?.category ?? current.category),
      description: clean(req.body?.description ?? current.description), price: req.body?.price ?? current.price,
      emoji: clean(req.body?.emoji ?? current.emoji), available: req.body?.available ?? Boolean(current.available) };
    if (!next.name || !next.category || !validPrice(next.price) || typeof next.available !== 'boolean') return res.status(400).json({ error: 'Invalid menu item data.' });
    db.prepare('UPDATE menu_items SET name=?, category=?, description=?, price=?, emoji=?, available=? WHERE id=?')
      .run(next.name, next.category, next.description, Number(next.price), next.emoji, next.available ? 1 : 0, id);
    res.json({ success: true });
  });

  app.delete('/api/admin/menu/:id', adminOnly, (req, res) => {
    const result = db.prepare('UPDATE menu_items SET available = 0 WHERE id = ?').run(Number(req.params.id));
    if (!result.changes) return res.status(404).json({ error: 'Menu item not found.' });
    res.status(204).end();
  });

  app.use((err, _req, res, _next) => {
    if (err instanceof SyntaxError && 'body' in err) return res.status(400).json({ error: 'Invalid JSON.' });
    res.status(500).json({ error: 'Internal server error.' });
  });
  return { app, db };
}

if (require.main === module) {
  const { app } = createApp();
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => console.log(`BiteDash running at http://localhost:${port}`));
}
module.exports = { createApp };