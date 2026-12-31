// Sends the emails for a saved order, enrollment or contact message and keeps
// track of the ones that didn't go out. Each record starts with every email
// listed in `unsentEmails`; a name is removed once that email is sent, so even a
// server that dies half-way leaves a trace the admin panel can show and retry.
const mailer = require('./mailer.js');

const EMAILS = {
    Order: { owner: mailer.sendOrderNotification, customer: mailer.sendOrderConfirmation },
    Enrollment: { owner: mailer.sendEnrollmentNotification, customer: mailer.sendEnrollmentConfirmation },
    ContactSubmission: { owner: mailer.sendContactMail },
};

// Mongoose field for the models above. New records must be created with
// unsentEmails: allEmails(<model name>); older ones have none and are left alone.
const unsentEmailsField = { type: [{ type: String, enum: ['owner', 'customer'] }] };
const allEmails = (modelName) => Object.keys(EMAILS[modelName]);

// Sends whatever is still unsent. Never throws; resolves to the names that failed.
async function sendEmails(record) {
    const Model = record.constructor;
    const failed = [];
    await Promise.all([...record.unsentEmails].map(async (name) => {
        try {
            await EMAILS[Model.modelName][name](record);
        } catch (error) {
            failed.push(name);
            console.error(`${Model.modelName} ${record._id}: email to ${name} failed:`, error);
            return;
        }
        await Model.updateOne({ _id: record._id }, { $pull: { unsentEmails: name } })
            .catch((error) => console.error(`${Model.modelName} ${record._id}: could not mark email as sent:`, error));
    }));
    return failed;
}

module.exports = { sendEmails, allEmails, unsentEmailsField };
