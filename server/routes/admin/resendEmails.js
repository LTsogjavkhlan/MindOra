const asyncHandler = require('../../asyncHandler.js');
const { sendEmails } = require('../../notify.js');

// POST /:id/resend-emails - tries the emails that never went out once more.
const resendEmails = (Model) => asyncHandler(async (req, res) => {
    const record = await Model.findById(req.params.id);
    if (!record) return res.status(404).json({ success: false, message: 'Олдсонгүй.' });
    const failed = await sendEmails(record);
    if (failed.length) {
        return res.status(502).json({ success: false, message: 'Имэйл илгээгдсэнгүй. Gmail тохиргоогоо шалгаад дахин оролдоно уу.' });
    }
    res.json({ success: true });
});

module.exports = resendEmails;
