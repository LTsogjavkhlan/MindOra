const { Router } = require('express');
const { mongoose } = require('../../db.js');
const asyncHandler = require('../../asyncHandler.js');
const ContactSubmission = require('../../models/ContactSubmission.js');
const { CONTACT_STATUSES } = require('../../models/ContactSubmission.js');
const resendEmails = require('./resendEmails.js');

const router = Router();

const LIST_LIMIT = 200;

// Older messages have no status field: treat them as 'new' everywhere.
// `trusted()`: sanitizeFilter is on globally; this operator is ours.
function statusFilter(status) {
    if (status === 'new') return { status: mongoose.trusted({ $in: ['new', null] }) };
    return CONTACT_STATUSES.includes(status) ? { status } : {};
}

// Newest first, optionally one status; `counts` drives the tab badge.
router.get('/', asyncHandler(async (req, res) => {
    const [contacts, grouped] = await Promise.all([
        ContactSubmission.find(statusFilter(req.query.status)).sort({ createdAt: -1 }).limit(LIST_LIMIT).lean(),
        ContactSubmission.aggregate([{ $group: { _id: { $ifNull: ['$status', 'new'] }, count: { $sum: 1 } } }]),
    ]);
    const counts = Object.fromEntries(CONTACT_STATUSES.map((s) => [s, 0]));
    grouped.forEach((g) => { counts[g._id] = g.count; });
    res.json({ success: true, contacts: contacts.map((c) => ({ ...c, status: c.status || 'new' })), counts });
}));

router.patch('/:id/status', asyncHandler(async (req, res) => {
    const { status } = req.body || {};
    if (!CONTACT_STATUSES.includes(status)) {
        return res.status(400).json({ success: false, message: 'Төлөв буруу байна.' });
    }
    const contact = await ContactSubmission.findByIdAndUpdate(req.params.id, { status }, { returnDocument: 'after' });
    if (!contact) return res.status(404).json({ success: false, message: 'Мессеж олдсонгүй.' });
    res.json({ success: true, contact });
}));

router.post('/:id/resend-emails', resendEmails(ContactSubmission));

module.exports = router;
