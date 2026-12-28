const { mongoose } = require('../db.js');
const { EMAIL_REGEX, normalizePhone } = require('../validation.js');

// Site-wide contact details (one document). Every field is optional: a blank
// field hides its contact card / footer link on every page, so placeholder
// details never ship.
const httpsUrl = (host) => ({
    validator: (v) => !v || new RegExp(`^https://(www\\.)?${host}/\\S+$`, 'i').test(v),
    message: `Холбоос https://${host}/... хэлбэртэй байна.`,
});

const siteSettingsSchema = new mongoose.Schema({
    // Fixed key so there is only ever one settings document.
    key: { type: String, default: 'site', unique: true, immutable: true },
    email: {
        type: String,
        default: '',
        trim: true,
        lowercase: true,
        validate: { validator: (v) => !v || EMAIL_REGEX.test(v), message: 'Имэйл хаяг буруу байна.' },
    },
    phone: {
        type: String,
        default: '',
        trim: true,
        validate: { validator: (v) => !v || /^\+?\d{6,15}$/.test(normalizePhone(v)), message: 'Утасны дугаар буруу байна.' },
    },
    linkedinUrl: { type: String, default: '', trim: true, validate: httpsUrl('linkedin\\.com') },
    githubUrl: { type: String, default: '', trim: true, validate: httpsUrl('github\\.com') },
});

siteSettingsSchema.statics.get = async function get() {
    return (await this.findOne({ key: 'site' }).lean()) || { email: '', phone: '', linkedinUrl: '', githubUrl: '' };
};

module.exports = mongoose.model('SiteSettings', siteSettingsSchema);
