// Saves the whole database to one compressed file in backups/ (never committed).
// Only reads from the database. Uploaded photos live on Cloudinary and are not included.
// Usage: npm run backup
//        npm run restore -- backups/<file> --to <new database name>
// Restoring only ever fills an EMPTY database, so it can't overwrite live data.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { connectDB, mongoose } = require('./db.js');

const { EJSON } = mongoose.mongo.BSON; // keeps dates and ids exact
const BACKUP_DIR = path.join(__dirname, '..', 'backups');
const SKIP = new Set(['sessions', 'ratelimits']); // temporary data

const readBackup = (file) => EJSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8'), { relaxed: false });

async function backup(dir = BACKUP_DIR) {
    const { db } = mongoose.connection;
    const names = (await db.listCollections({}, { nameOnly: true }).toArray())
        .map((c) => c.name).filter((name) => !SKIP.has(name) && !name.startsWith('system.')).sort();
    const collections = {};
    for (const name of names) collections[name] = await db.collection(name).find().toArray();

    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `mindora-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json.gz`);
    fs.writeFileSync(file, zlib.gzipSync(EJSON.stringify({ createdAt: new Date(), collections }, { relaxed: false })));

    // Read it back: a backup that can't be opened is no backup.
    const saved = readBackup(file).collections;
    for (const name of names) {
        if (saved[name]?.length !== collections[name].length) throw new Error(`Backup check failed for "${name}".`);
    }
    return { file, counts: Object.fromEntries(names.map((name) => [name, collections[name].length])) };
}

async function restore(file, databaseName) {
    const { collections } = readBackup(file);
    const db = mongoose.connection.getClient().db(databaseName);
    if ((await db.listCollections({}, { nameOnly: true }).toArray()).length) {
        throw new Error(`Database "${databaseName}" is not empty. Choose a new name.`);
    }
    const counts = {};
    for (const [name, docs] of Object.entries(collections)) {
        if (docs.length) await db.collection(name).insertMany(docs);
        counts[name] = await db.collection(name).countDocuments();
    }
    return counts;
}

async function main([command, file, flag, databaseName]) {
    if (command === 'restore' && !(file && flag === '--to' && databaseName)) {
        throw new Error('Usage: npm run restore -- backups/<file> --to <new database name>');
    }
    await connectDB();
    if (command === 'restore') {
        console.table(await restore(file, databaseName));
        console.log(`Restored into "${databaseName}". To use it, put that name in MONGODB_URI.`);
    } else {
        const result = await backup();
        console.table(result.counts);
        console.log(`Saved ${result.file}\nIt contains customer names, phones and addresses: keep it private.`);
    }
    await mongoose.disconnect();
}

if (require.main === module) {
    main(process.argv.slice(2)).catch((error) => {
        console.error(error.message);
        process.exit(1);
    });
}

module.exports = { backup, restore };
