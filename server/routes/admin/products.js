const { mongoose } = require('../../db.js');
const Product = require('../../models/Product.js');
const { upload, uploadImageBuffer } = require('../../upload.js');
const createCrudRouter = require('./crudFactory.js');

function parseFeatures(features) {
    if (Array.isArray(features)) return features;
    if (typeof features === 'string' && features.trim()) {
        return features.split(',').map((f) => f.trim()).filter(Boolean);
    }
    return [];
}

// Orders change stock while the edit form is open. The form sends the stock it
// opened with (stockBase); stock is only written when the admin changed it, and
// only if it still equals stockBase, so a save can never undo a sale.
const stockChanged = (body) => body.stock !== undefined && Number(body.stock) !== Number(body.stockBase);

const router = createCrudRouter(Product, {
    listKey: 'products',
    itemKey: 'product',
    notFoundMessage: 'Бүтээгдэхүүн олдсонгүй.',
    uploadMiddleware: upload.array('images', 8),
    imageUrls: (product) => (product.images || []).map((img) => img.url),
    beforeUpdate(product, req) {
        const currentStock = product.stock ?? 0;
        if (!stockChanged(req.body) || Number(req.body.stockBase) === currentStock) return null;
        return {
            message: `Энэ хооронд үлдэгдэл өөрчлөгдсөн (одоо ${currentStock}). Үлдэгдлээ шалгаад дахин хадгална уу.`,
            currentStock,
        };
    },
    updateFilter(req) {
        if (!stockChanged(req.body)) return {};
        const base = Number(req.body.stockBase);
        // Products saved before stock existed have none, shown as 0.
        return { stock: base === 0 ? mongoose.trusted({ $in: [0, null] }) : base };
    },
    async buildData(req) {
        const data = { ...req.body };
        if (data.features !== undefined) data.features = parseFeatures(data.features);
        delete data.imageAlts;
        delete data.stockBase;
        if (req.method === 'PUT' && !stockChanged(req.body)) delete data.stock;

        if (req.files && req.files.length) {
            const alts = Array.isArray(req.body.imageAlts)
                ? req.body.imageAlts
                : (req.body.imageAlts ? [req.body.imageAlts] : []);
            data.images = await Promise.all(
                req.files.map(async (file, i) => ({
                    url: await uploadImageBuffer(file.buffer),
                    alt: alts[i] || data.title || '',
                }))
            );
        }

        return data;
    },
});

module.exports = router;
