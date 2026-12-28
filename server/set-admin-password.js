// Makes ADMIN_USERNAME / ADMIN_PASSWORD from .env the one and only admin login:
// creates it or resets its password, removes any other admin account (e.g. the
// old name after a username change), and signs out every open session.
// Unlike seed.js it never touches page content.
// Usage: npm run admin:password
require('dotenv').config();
const bcrypt = require('bcrypt');
const { connectDB, mongoose } = require('./db.js');
const AdminUser = require('./models/AdminUser.js');

async function setAdminPassword() {
    const { ADMIN_USERNAME: username, ADMIN_PASSWORD: password } = process.env;
    if (!username || !password) {
        throw new Error('Set ADMIN_USERNAME and ADMIN_PASSWORD in .env first.');
    }

    await connectDB();
    const passwordHash = await bcrypt.hash(password, 12);
    const { upsertedCount } = await AdminUser.updateOne({ username }, { passwordHash }, { upsert: true });
    console.log(upsertedCount ? `Created admin user "${username}".` : `Updated password for "${username}".`);
    const { deletedCount: removed } = await AdminUser.deleteMany({ username: mongoose.trusted({ $ne: username }) });
    if (removed) console.log(`Removed ${removed} other admin account(s).`);

    // connect-mongo keeps logins in the "sessions" collection; only admins have one.
    const { deletedCount: signedOut } = await mongoose.connection.collection('sessions').deleteMany({});
    console.log(`Signed out ${signedOut} open session(s).`);
    await mongoose.disconnect();
}

setAdminPassword().catch((error) => {
    console.error('Failed to set admin password:', error.message);
    process.exit(1);
});
