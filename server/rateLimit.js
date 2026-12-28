const { mongoose } = require('./db.js');

// Counts live in MongoDB, not in memory: on Vercel requests are spread over
// several short-lived instances that don't share memory. Each document covers one
// IP in one time window and deletes itself afterwards.
const RateLimit = mongoose.model('RateLimit', new mongoose.Schema({
    _id: { type: String, required: true }, // "<limiter>:<window>:<ip>"
    count: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
}));

async function countHit(id, expiresAt) {
    const update = () => RateLimit.findOneAndUpdate(
        { _id: id },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
        { returnDocument: 'after', upsert: true },
    ).lean();
    try {
        return (await update()).count;
    } catch (error) {
        // Two first hits at the same moment: one created the document, so just retry.
        if (error.code === 11000) return (await update()).count;
        throw error;
    }
}

// Per-IP limit of `max` requests in each fixed window of `windowMs`.
function createRateLimiter({ name, windowMs, max, message }) {
    return function rateLimit(req, res, next) {
        const window = Math.floor(Date.now() / windowMs);
        countHit(`${name}:${window}:${req.ip}`, new Date((window + 1) * windowMs))
            .then((count) => (count > max ? res.status(429).json({ success: false, message }) : next()))
            .catch(next);
    };
}

module.exports = createRateLimiter;
