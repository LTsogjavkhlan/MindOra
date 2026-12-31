const { Router } = require('express');
const asyncHandler = require('../../asyncHandler.js');
const SiteSettings = require('../../models/SiteSettings.js');
const { cleanText } = require('../../validation.js');

const router = Router();
const FIELDS = ['email', 'phone', 'linkedinUrl', 'githubUrl'];

router.get('/', asyncHandler(async (req, res) => {
    res.json({ success: true, settings: await SiteSettings.get() });
}));

router.put('/', asyncHandler(async (req, res) => {
    const update = Object.fromEntries(FIELDS.map((f) => [f, cleanText(req.body[f], 200)]));
    const settings = await SiteSettings.findOneAndUpdate({ key: 'site' }, update, {
        returnDocument: 'after',
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
        context: 'query',
    }).lean();
    res.json({ success: true, settings });
}));

module.exports = router;
