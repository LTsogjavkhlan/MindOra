// Runs the real app against a temporary MongoDB with a fake mailer.
// Nothing here can reach the real database, Gmail or Cloudinary.
const os = require('node:os');
const path = require('node:path');
const { MongoMemoryReplSet } = require('mongodb-memory-server-core');

// Set before the app loads: dotenv never overrides variables that already exist.
Object.assign(process.env, {
    NODE_ENV: 'test', SESSION_SECRET: 'test-secret', TRUST_PROXY: '1', DNS_SERVERS: '', VERCEL: '',
    GMAIL_USER: 'shop@example.com', GMAIL_APP_PASSWORD: 'x', CONTACT_TO_EMAIL: 'owner@example.com',
    CLOUDINARY_CLOUD_NAME: 'none', CLOUDINARY_API_KEY: 'x', CLOUDINARY_API_SECRET: 'x',
});

const mail = { sent: [], failFor: null };
const nodemailer = require('nodemailer');
nodemailer.createTransport = () => ({
    sendMail: async (message) => {
        if (mail.failFor?.(message)) throw new Error('SMTP is down (test)');
        mail.sent.push(message);
    },
});

async function startApp() {
    // Orders use transactions, which need a replica set.
    const mongo = await MongoMemoryReplSet.create({
        replSet: { count: 1 },
        binary: { version: '8.2.6', downloadDir: path.join(os.homedir(), '.cache', 'mongodb-binaries') },
    });
    process.env.MONGODB_URI = mongo.getUri('mindora_test');
    const app = require('../server/app.js');
    const { connectDB, mongoose } = require('../server/db.js');
    await connectDB();
    if (!['127.0.0.1', 'localhost'].includes(mongoose.connection.host)) throw new Error('Refusing to test on a real database.');
    await Promise.all(Object.values(mongoose.models).map((Model) => Model.init())); // unique indexes
    const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const base = `http://127.0.0.1:${server.address().port}`;

    let lastIp = 0;
    // Each request comes from a new address unless `ip` is given, so rate limits don't interfere.
    async function request(method, url, body, { ip = `10.0.${lastIp >> 8}.${lastIp++ & 255}`, cookie } = {}) {
        const isForm = body instanceof FormData;
        const response = await fetch(base + url, {
            method,
            headers: {
                'x-forwarded-for': ip,
                ...(cookie && { cookie }),
                ...(body && !isForm && { 'content-type': 'application/json' }),
            },
            body: isForm ? body : body && JSON.stringify(body),
        });
        return { status: response.status, headers: response.headers, body: await response.json() };
    }

    async function stop() {
        server.closeAllConnections();
        await new Promise((resolve) => { server.close(resolve); });
        await mongoose.disconnect();
        await mongo.stop();
        setImmediate(() => process.exit()); // the session store keeps its own connection open
    }

    return { base, request, stop, mongoose };
}

// Emails go out after the response, so wait for the expected state.
async function eventually(check, ms = 5000) {
    const end = Date.now() + ms;
    for (;;) {
        const value = await check();
        if (value) return value;
        if (Date.now() > end) throw new Error('Timed out waiting');
        await new Promise((resolve) => { setTimeout(resolve, 25); });
    }
}

module.exports = { startApp, eventually, mail };
