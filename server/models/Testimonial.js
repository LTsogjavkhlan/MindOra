const { mongoose } = require('../db.js');

// Home page testimonials. Only real, owner-supplied quotes belong here: the
// section stays hidden on the site until at least one exists.
const testimonialSchema = new mongoose.Schema({
    order: { type: Number, required: true, default: 0, set: (v) => Number(v) || 0 },
    name: { type: String, required: [true, 'Нэр заавал шаардлагатай.'], trim: true, maxlength: [80, 'Нэр 80 тэмдэгтээс хэтрэхгүй.'] },
    role: { type: String, default: '', trim: true, maxlength: [80, 'Албан тушаал 80 тэмдэгтээс хэтрэхгүй.'] },
    quote: { type: String, required: [true, 'Сэтгэгдэл заавал шаардлагатай.'], trim: true, maxlength: [600, 'Сэтгэгдэл 600 тэмдэгтээс хэтрэхгүй.'] },
    // Optional ISO date (YYYY-MM-DD) shown in the popup.
    date: {
        type: String,
        default: '',
        validate: { validator: (v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), message: 'Огноо ОООО-СС-ӨӨ хэлбэртэй байна.' },
    },
    imageUrl: { type: String, default: '' },
    imageAlt: { type: String, default: '', trim: true },
});

testimonialSchema.index({ order: 1 });

module.exports = mongoose.model('Testimonial', testimonialSchema);
