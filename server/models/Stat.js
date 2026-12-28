const { mongoose } = require('../db.js');

// "MindOra in numbers" figures on the home page About section. Only verified
// numbers belong here: the stats bar stays hidden until at least one exists.
const statSchema = new mongoose.Schema({
    order: { type: Number, required: true, default: 0, set: (v) => Number(v) || 0 },
    value: { type: String, required: [true, 'Тоо заавал шаардлагатай.'], trim: true, maxlength: [12, 'Тоо 12 тэмдэгтээс хэтрэхгүй.'] },
    label: { type: String, required: [true, 'Тайлбар заавал шаардлагатай.'], trim: true, maxlength: [40, 'Тайлбар 40 тэмдэгтээс хэтрэхгүй.'] },
});

statSchema.index({ order: 1 });

module.exports = mongoose.model('Stat', statSchema);
