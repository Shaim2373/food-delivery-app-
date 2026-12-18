const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

const seed = [
  ['Classic Smash Burger', 'Burgers', 'Juicy beef patty, cheddar, lettuce and house sauce.', 12.90, '🍔'],
  ['Crispy Chicken Burger', 'Burgers', 'Crispy chicken, slaw and pepper mayo.', 11.50, '🍗'],
  ['Margherita Pizza', 'Pizza', 'Tomato, mozzarella and fresh basil.', 16.90, '🍕'],
  ['Pepperoni Pizza', 'Pizza', 'Pepperoni, mozzarella and tomato sauce.', 19.90, '🍕'],
  ['Creamy Alfredo Pasta', 'Pasta', 'Cream sauce, parmesan and parsley.', 15.50, '🍝'],
  ['Spicy Seafood Noodles', 'Pasta', 'Wok-tossed noodles with seafood and chili.', 17.90, '🍜'],
  ['Garden Fresh Salad', 'Healthy', 'Greens, avocado, cucumber and citrus dressing.', 10.90, '🥗'],
  ['Mango Smoothie', 'Drinks', 'Fresh mango blended with yogurt.', 7.50, '🥭'],
  ['Iced Latte', 'Drinks', 'Double espresso with chilled milk.', 8.00, '🧋'],
  ['Chocolate Brownie', 'Desserts', 'Warm chocolate brownie with a soft centre.', 6.90, '🍫']
];

function createDatabase(filename = process.env.DATABASE_FILE || path.join(process.cwd(), 'data', 'food-delivery.sqlite')) {
  if (filename !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(filename)), { recursive: true });
  const db = new Database(filename);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS menu_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL CHECK(price >= 0),
      emoji TEXT NOT NULL DEFAULT '🍽️',
      available INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      subtotal REAL NOT NULL,
      delivery_fee REAL NOT NULL,
      total REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'Received',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      menu_item_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      price REAL NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0)
    );
  `);
  if (db.prepare('SELECT COUNT(*) AS count FROM menu_items').get().count === 0) {
    const insert = db.prepare('INSERT INTO menu_items (name, category, description, price, emoji) VALUES (?, ?, ?, ?, ?)');
    const transaction = db.transaction(items => items.forEach(item => insert.run(...item)));
    transaction(seed);
  }
  return db;
}

module.exports = { createDatabase };