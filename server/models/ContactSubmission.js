const { mongoose } = require('../db.js');
const { unsentEmailsField } = require('../notify.js');

const CONTACT_STATUSES = ['new', 'replied'];

const contactSubmissionSchema = new mongoose.Schema({
    name: { type: String, required: true },
    phone: { type: String, default: '' },
    email: { type: String, required: true },
    subject: { type: String, default: '' },
    message: { type: String, required: true },
    sourcePage: { type: String, default: '' },
    // Messages saved before this field existed have no status; they count as 'new'.
    status: { type: String, enum: CONTACT_STATUSES, default: 'new' },
    unsentEmails: unsentEmailsField,
    createdAt: { type: Date, default: Date.now },
});

contactSubmissionSchema.index({ createdAt: -1 });

module.exports = mongoose.model('ContactSubmission', contactSubmissionSchema);
module.exports.CONTACT_STATUSES = CONTACT_STATUSES;
