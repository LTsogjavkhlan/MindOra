const Testimonial = require('../../models/Testimonial.js');
const { upload, uploadImageBuffer } = require('../../upload.js');
const createCrudRouter = require('./crudFactory.js');

const router = createCrudRouter(Testimonial, {
    listKey: 'testimonials',
    itemKey: 'testimonial',
    notFoundMessage: 'Сэтгэгдэл олдсонгүй.',
    uploadMiddleware: upload.single('image'),
    imageUrls: (t) => [t.imageUrl],
    async buildData(req) {
        const data = { ...req.body };
        if (req.file) data.imageUrl = await uploadImageBuffer(req.file.buffer);
        return data;
    },
});

module.exports = router;
