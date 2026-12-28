const { Router } = require('express');
const ContactSubmission = require('../models/ContactSubmission.js');
const { sendContactMail } = require('../mailer.js');
const asyncHandler = require('../asyncHandler.js');
const createRateLimiter = require('../rateLimit.js');
const { EMAIL_REGEX, PHONE_REGEX, normalizePhone, cleanText } = require('../validation.js');

const router = Router();

const contactRateLimit = createRateLimiter({
    name: 'contact',
    windowMs: 10 * 60 * 1000,
    max: 5,
    message: 'Хэт олон удаа илгээлээ. Түр хүлээгээд дахин оролдоно уу.',
});

router.post('/', contactRateLimit, asyncHandler(async (req, res) => {
    const { name, phone, email, subject, message, sourcePage } = req.body || {};

    if (!name || !String(name).trim() || !email || !String(email).trim() || !message || !String(message).trim()) {
        return res.status(400).json({ success: false, message: 'Шаардлагатай бүх талбарыг бөглөнө үү.' });
    }

    // Length first: the regex gets very slow on huge input and would block the server.
    if (String(email).length > 254 || !EMAIL_REGEX.test(String(email).trim())) {
        return res.status(400).json({ success: false, message: 'Зөв имэйл хаяг оруулна уу.' });
    }

    if (phone && !PHONE_REGEX.test(normalizePhone(phone))) {
        return res.status(400).json({ success: false, message: '8 оронтой зөв утасны дугаар оруулна уу.' });
    }

    // Capped to the same lengths as the form's maxlength attributes.
    const fields = {
        name: cleanText(String(name), 80),
        phone: phone ? cleanText(String(phone), 20) : '',
        email: cleanText(String(email), 254),
        subject: subject ? cleanText(String(subject), 150) : '',
        message: cleanText(String(message), 3000),
        sourcePage: sourcePage ? cleanText(String(sourcePage), 150) : '',
    };

    await ContactSubmission.create(fields);

    // The message is already saved (and visible in the admin panel), so a
    // failed notification email is the owner's problem, not the visitor's:
    // reporting an error here would only make them send it again.
    try {
        await sendContactMail(fields);
    } catch (error) {
        console.error('Failed to send contact email (submission saved):', error);
    }
    return res.json({ success: true, message: 'Мессеж тань хүрлээ. Баярлалаа! Удахгүй имэйлээр хариу өгнө.' });
}));

module.exports = router;
