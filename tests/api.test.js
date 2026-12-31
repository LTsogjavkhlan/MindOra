const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startApp, eventually, mail } = require('./helpers.js');

let app;
let request;
let models;
let cookie;

const customer = { name: 'Болд', phone: '9911 2233', email: 'bold@example.com', address: 'Улаанбаатар, 1-р хороо' };
const newProduct = (fields) => models.Product.create({ title: 'Цүнх', price: 50000, stock: 10, ...fields });
const order = (items, extra, options) => request('POST', '/api/orders', { items, customer, ...extra }, options);
const stockOf = async (product) => (await models.Product.findById(product._id)).stock;
const admin = (method, url, body) => request(method, `/api/admin${url}`, body, { cookie });

before(async () => {
    app = await startApp();
    ({ request } = app);
    models = app.mongoose.models;
    const passwordHash = await require('bcrypt').hash('correct horse', 4);
    await models.AdminUser.create({ username: 'tester', passwordHash });
    const login = await request('POST', '/api/admin/login', { username: 'tester', password: 'correct horse' });
    assert.equal(login.status, 200);
    cookie = login.headers.get('set-cookie').split(';')[0];
});
after(() => app.stop());
beforeEach(() => { mail.sent = []; mail.failFor = null; });

// ---------------- Orders ----------------

test('an order takes stock, uses database prices and emails both sides', async () => {
    const product = await newProduct();
    const { status, body } = await order([{ productId: product.id, quantity: 2 }]);
    assert.equal(status, 201);
    assert.equal(body.total, 100000);
    assert.equal(await stockOf(product), 8);
    await eventually(async () => (await models.Order.findOne({ orderNumber: body.orderNumber })).unsentEmails.length === 0);
    assert.deepEqual(mail.sent.map((m) => m.to).sort(), ['bold@example.com', 'owner@example.com']);
});

test('many buyers at once can never oversell', async () => {
    const product = await newProduct({ stock: 3 });
    const results = await Promise.all(Array.from({ length: 8 }, () => order([{ productId: product.id, quantity: 1 }])));
    assert.equal(results.filter((r) => r.status === 201).length, 3);
    assert.equal(await stockOf(product), 0);
});

test('a changed price is refused, not charged', async () => {
    const product = await newProduct();
    const { status, body } = await order([{ productId: product.id, quantity: 1, unitPrice: 1 }]);
    assert.equal(status, 409);
    assert.equal(body.priceChanges[0].price, 50000);
    assert.equal(await stockOf(product), 10);
});

test('retrying the same order does not create a second one', async () => {
    const product = await newProduct();
    const send = () => order([{ productId: product.id, quantity: 1 }], { requestId: 'same-request-id-0001' });
    const first = await send();
    const second = await send();
    assert.equal(second.status, 201);
    assert.equal(second.body.orderNumber, first.body.orderNumber);
    assert.equal(await stockOf(product), 9);
});

test('at most 5 of one product, also when split over lines', async () => {
    const product = await newProduct();
    const lines = [{ productId: product.id, quantity: 3 }, { productId: product.id.toUpperCase(), quantity: 3 }];
    assert.equal((await order(lines)).status, 400);
    assert.equal((await order([{ productId: product.id, quantity: -1 }])).status, 400);
    assert.equal(await stockOf(product), 10);
});

test('cancelling returns the stock exactly once', async () => {
    const product = await newProduct();
    const { body } = await order([{ productId: product.id, quantity: 4 }]);
    const { id } = await models.Order.findOne({ orderNumber: body.orderNumber });
    assert.equal((await admin('PATCH', `/orders/${id}/status`, { status: 'cancelled' })).status, 200);
    assert.equal(await stockOf(product), 10);
    await admin('PATCH', `/orders/${id}/status`, { status: 'cancelled' });
    assert.equal((await admin('PATCH', `/orders/${id}/status`, { status: 'confirmed' })).status, 400);
    assert.equal(await stockOf(product), 10);
});

test('saving an old product form does not undo sales', async () => {
    const product = await newProduct();
    await order([{ productId: product.id, quantity: 2 }]);
    const form = new FormData();
    Object.entries({ title: 'Цүнх', price: 50000, stock: 20, stockBase: 10 }).forEach(([k, v]) => form.set(k, String(v)));
    assert.equal((await admin('PUT', `/products/${product.id}`, form)).status, 409);
    assert.equal(await stockOf(product), 8);
});

// ---------------- Emails ----------------

test('a failed email is remembered and can be sent again', async () => {
    const product = await newProduct();
    mail.failFor = (m) => m.to === 'bold@example.com';
    const { status, body } = await order([{ productId: product.id, quantity: 1 }]);
    assert.equal(status, 201); // the order itself is safe
    const find = () => models.Order.findOne({ orderNumber: body.orderNumber });
    const saved = await eventually(async () => { const o = await find(); return o.unsentEmails.length === 1 && o; });
    assert.deepEqual([...saved.unsentEmails], ['customer']);

    assert.equal((await admin('POST', `/orders/${saved.id}/resend-emails`)).status, 502);
    mail.failFor = null;
    mail.sent = [];
    assert.equal((await admin('POST', `/orders/${saved.id}/resend-emails`)).status, 200);
    assert.deepEqual(mail.sent.map((m) => m.to), ['bold@example.com']); // the owner isn't emailed twice
    assert.equal((await find()).unsentEmails.length, 0);
});

test('records from before email tracking are not reported as failed', async () => {
    const { insertedId } = await models.Order.collection.insertOne({
        orderNumber: 1, items: [{ product: new app.mongoose.Types.ObjectId(), title: 'x', unitPrice: 1, quantity: 1 }],
        total: 1, customer, status: 'new', createdAt: new Date(2025, 0, 1),
    });
    await admin('PATCH', `/orders/${insertedId}/status`, { status: 'confirmed' });
    assert.equal((await models.Order.findById(insertedId)).unsentEmails.length, 0);
});

// ---------------- Contact form and enrollment ----------------

test('a contact message is kept even when email is down', async () => {
    mail.failFor = () => true;
    const message = { name: 'Сараа', email: 'saraa@example.com', message: 'Сайн байна уу' };
    assert.equal((await request('POST', '/api/contact', message)).status, 200);
    const saved = await models.ContactSubmission.findOne({ email: 'saraa@example.com' });
    assert.deepEqual([...saved.unsentEmails], ['owner']);
});

test('the contact form rejects bad input, and quickly', async () => {
    const start = Date.now();
    const email = `a@${'.'.repeat(90000)}@`;
    assert.equal((await request('POST', '/api/contact', { name: 'a', message: 'b', email })).status, 400);
    assert.ok(Date.now() - start < 1500);
    assert.equal((await request('POST', '/api/contact', {})).status, 400);
});

test('enrolling in a course', async () => {
    const course = await models.Course.create({ sectionId: 's', title: 'Веб хөгжүүлэлт', description: 'd', categoryLabel: 'c' });
    const student = { courseId: course.id, name: 'Туяа', phone: '88112233', email: 'tuya@example.com' };
    assert.equal((await request('POST', '/api/enrollments', student)).status, 201);
    await eventually(() => mail.sent.length === 2);
    assert.equal((await request('POST', '/api/enrollments', { ...student, website: 'spam' })).status, 400);
    assert.equal((await request('POST', '/api/enrollments', { ...student, phone: '123' })).status, 400);
});

// ---------------- Admin login ----------------

test('every admin route needs a login', async () => {
    const lists = ['hero', 'categories', 'courses', 'products', 'advice-cards', 'orders', 'enrollments', 'contacts', 'testimonials', 'stats', 'settings'];
    for (const name of lists) assert.equal((await request('GET', `/api/admin/${name}`)).status, 401, name);
    assert.equal((await request('POST', `/api/admin/orders/${'a'.repeat(24)}/resend-emails`)).status, 401);
    assert.equal((await admin('GET', '/orders')).status, 200);
});

test('wrong logins fail, and are blocked after 10 tries', async () => {
    const attempt = (body, ip) => request('POST', '/api/admin/login', body, { ip });
    assert.equal((await attempt({ username: { $ne: null }, password: { $ne: null } })).status, 400);
    const ip = '203.0.113.7';
    for (let i = 0; i < 10; i++) assert.equal((await attempt({ username: 'tester', password: 'wrong' }, ip)).status, 401);
    assert.equal((await attempt({ username: 'tester', password: 'correct horse' }, ip)).status, 429);
});

// ---------------- Public content, health, backups ----------------

test('page content is public and briefly cached; errors are not', async () => {
    const page = await request('GET', '/api/content/home');
    assert.equal(page.status, 200);
    assert.match(page.headers.get('cache-control'), /s-maxage=30/);
    const missing = await request('GET', '/api/content/nope');
    assert.equal(missing.status, 404);
    assert.equal(missing.headers.get('cache-control'), null);
});

test('health check answers and is never cached', async () => {
    const { status, headers } = await request('GET', '/api/health');
    assert.equal(status, 200);
    assert.equal(headers.get('cache-control'), 'no-store');
});

test('a backup restores exactly, and never over existing data', async () => {
    const { backup, restore } = require('../server/backup.js');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mindora-backup-'));
    try {
        const { file, counts } = await backup(dir);
        assert.ok(counts.orders > 0);
        assert.equal(counts.sessions, undefined);
        assert.deepEqual(await restore(file, 'restored'), counts);
        const read = (db) => db.collection('orders').find().sort({ _id: 1 }).toArray();
        const client = app.mongoose.connection.getClient();
        assert.deepEqual(await read(client.db('restored')), await read(client.db('mindora_test')));
        await assert.rejects(restore(file, 'mindora_test'), /not empty/);
    } finally {
        fs.rmSync(dir, { recursive: true });
    }
});
