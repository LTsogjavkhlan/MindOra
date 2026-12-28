const dns = require('dns');
const mongoose = require('mongoose');

// Wraps any user-supplied `$`-operator objects in query filters with $eq,
// so request values can never turn into query operators (NoSQL injection).
mongoose.set('sanitizeFilter', true);

// On some Windows setups, Node's DNS resolver picks up the router's IPv6
// link-local DNS server, which fails SRV lookups (mongodb+srv://) even
// though the OS resolver works fine. Opt in with e.g. DNS_SERVERS=8.8.8.8,1.1.1.1.
// This is process-wide, so it only applies when explicitly configured.
if (process.env.DNS_SERVERS) {
    dns.setServers(process.env.DNS_SERVERS.split(',').map((s) => s.trim()).filter(Boolean));
}

let connecting = null;

// Safe to call on every request: connects once and shares the result. A failed
// attempt is forgotten, so the next call tries again.
function connectDB() {
    if (!process.env.MONGODB_URI) {
        return Promise.reject(new Error('MONGODB_URI is not set in .env'));
    }
    connecting ||= mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 })
        .then(() => console.log('Connected to MongoDB'))
        .catch((error) => {
            connecting = null;
            throw error;
        });
    return connecting;
}

module.exports = { connectDB, mongoose };
