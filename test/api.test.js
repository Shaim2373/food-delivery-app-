const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createApp } = require('../src/server');
const { createDatabase } = require('../src/db');

function setup() {
  const db = createDatabase(':memory:');
  const { app } = createApp({ db, adminKey: 'test-secret' });
  return { app, db };
}

test('health endpoint responds', async () => {
  const { app, db } = setup();
  const response = await request(app).get('/api/health').expect(200);
  assert.equal(response.body.status, 'ok');
  db.close();
});

test('menu returns seeded items and supports search', async () => {
  const { app, db } = setup();
  const all = await request(app).get('/api/menu').expect(200);
  assert.ok(all.body.items.length >= 5);
  const found = await request(app).get('/api/menu?q=burger').expect(200);
  assert.ok(found.body.items.every(item => item.name.toLowerCase().includes('burger')));
  db.close();
});

test('customer can place an order and look it up by phone', async () => {
  const { app, db } = setup();
  const item = (await request(app).get('/api/menu')).body.items[0];
  const placed = await request(app).post('/api/orders').send({
    name: 'Test Customer', phone: '+60123456789', address: 'Test delivery address',
    paymentMethod: 'Cash on delivery', items: [{ menuItemId: item.id, quantity: 2 }]
  }).expect(201);
  assert.equal(placed.body.order.status, 'Received');
  const history = await request(app).get('/api/orders').query({ phone: '+60123456789' }).expect(200);
  assert.equal(history.body.orders.length, 1);
  assert.equal(history.body.orders[0].id, placed.body.order.id);
  db.close();
});

test('invalid order payload is rejected', async () => {
  const { app, db } = setup();
  await request(app).post('/api/orders').send({ name: '', items: [] }).expect(400);
  db.close();
});

test('admin endpoints require the configured key', async () => {
  const { app, db } = setup();
  await request(app).get('/api/admin/orders').expect(401);
  const added = await request(app).post('/api/admin/menu').set('x-admin-key', 'test-secret')
    .send({ name: 'Test Soup', category: 'Soup', price: 5, emoji: '🥣' }).expect(201);
  assert.ok(added.body.id);
  db.close();
});

test('admin can update an order status', async () => {
  const { app, db } = setup();
  const item = (await request(app).get('/api/menu')).body.items[0];
  const order = await request(app).post('/api/orders').send({
    name: 'Test', phone: '0123456789', address: 'Somewhere', paymentMethod: 'Pay at pickup',
    items: [{ menuItemId: item.id, quantity: 1 }]
  }).expect(201);
  await request(app).patch('/api/admin/orders/' + order.body.order.id)
    .set('x-admin-key', 'test-secret').send({ status: 'Preparing' }).expect(200);
  const orders = await request(app).get('/api/admin/orders').set('x-admin-key', 'test-secret').expect(200);
  assert.equal(orders.body.orders[0].status, 'Preparing');
  db.close();
});