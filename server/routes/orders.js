const { Router } = require('express');
const { waitUntil } = require('@vercel/functions');
const { mongoose } = require('../db.js');
const asyncHandler = require('../asyncHandler.js');
const createRateLimiter = require('../rateLimit.js');
const Order = require('../models/Order.js');
const { placeOrder } = require('../orders.js');
const { sendOrderNotification, sendOrderConfirmation } = require('../mailer.js');
const { EMAIL_REGEX, PHONE_REGEX, normalizePhone, cleanText } = require('../validation.js');

const router = Router();

const MAX_LINES = 30;
const MAX_QUANTITY = 5; // per product; the cart uses the same limit (public/js/html-utils.js)

const orderRateLimit = createRateLimiter({
    name: 'order',
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: 'Хэт олон захиалга илгээлээ. Түр хүлээгээд дахин оролдоно уу.',
});

const REQUEST_ID_REGEX = /^[\w-]{16,64}$/;

const orderPlaced = (res, order) => res.status(201).json({
    success: true,
    orderNumber: order.orderNumber,
    total: order.total,
    message: `Захиалга #${order.orderNumber} амжилттай. Бид тантай удахгүй холбогдоно.`,
});

const badRequest = (res, message) => res.status(400).json({ success: false, message });

router.post('/', orderRateLimit, asyncHandler(async (req, res) => {
    const body = req.body || {};

    // Honeypot: a field hidden from people that bots tend to fill in.
    if (cleanText(body.website)) return badRequest(res, 'Хүсэлт буруу байна.');

    const items = Array.isArray(body.items) ? body.items : [];
    if (!items.length || items.length > MAX_LINES) return badRequest(res, 'Сагс хоосон байна.');
    const requested = [];
    const totals = new Map(); // per product, so repeated lines can't get around the limit
    for (const item of items) {
        const productId = typeof item?.productId === 'string' ? item.productId : '';
        const quantity = Number(item?.quantity);
        if (!mongoose.isValidObjectId(productId) || !Number.isInteger(quantity) || quantity < 1) {
            return badRequest(res, 'Сагсанд буруу бүтээгдэхүүн байна.');
        }
        totals.set(productId.toLowerCase(), (totals.get(productId.toLowerCase()) || 0) + quantity);
        if (totals.get(productId.toLowerCase()) > MAX_QUANTITY) {
            return badRequest(res, `Нэг бүтээгдэхүүнээс хамгийн ихдээ ${MAX_QUANTITY} ширхэг захиална уу.`);
        }
        const unitPrice = typeof item.unitPrice === 'number' ? item.unitPrice : undefined;
        requested.push({ productId: productId.toLowerCase(), quantity, unitPrice });
    }

    const c = body.customer || {};
    const customer = {
        name: cleanText(c.name, 100),
        phone: normalizePhone(cleanText(c.phone, 30)),
        email: cleanText(c.email, 200),
        address: cleanText(c.address, 500),
        note: cleanText(c.note, 500),
    };
    if (!customer.name) return badRequest(res, 'Нэрээ оруулна уу.');
    if (!PHONE_REGEX.test(customer.phone)) return badRequest(res, '8 оронтой зөв утасны дугаар оруулна уу.');
    if (!EMAIL_REGEX.test(customer.email)) return badRequest(res, 'Зөв имэйл хаяг оруулна уу.');
    if (customer.address.length < 5) return badRequest(res, 'Хүргэх хаягаа дэлгэрэнгүй оруулна уу.');

    // A retry of an order that was already saved gets the same answer again:
    // no second order, no second email.
    const requestId = typeof body.requestId === 'string' && REQUEST_ID_REGEX.test(body.requestId) ? body.requestId : undefined;
    const findExisting = () => (requestId ? Order.findOne({ requestId }).lean() : null);
    const existing = await findExisting();
    if (existing) return orderPlaced(res, existing);

    let order;
    try {
        order = await placeOrder(requested, customer, requestId);
    } catch (error) {
        // The same request may have been saved by a parallel attempt just now.
        const saved = await findExisting();
        if (saved) return orderPlaced(res, saved);
        if (error.shortages) {
            const { shortages, priceChanges = [] } = error;
            return res.status(error.status).json({ success: false, message: error.message, shortages, priceChanges });
        }
        throw error;
    }

    // The order is saved; an email hiccup shouldn't turn it into an error for the customer.
    // waitUntil keeps a Vercel function alive until they are sent; elsewhere it does nothing.
    waitUntil(Promise.allSettled([sendOrderNotification(order), sendOrderConfirmation(order)]).then((results) => {
        results.filter((r) => r.status === 'rejected')
            .forEach((r) => console.error(`Order #${order.orderNumber} email failed:`, r.reason));
    }));

    orderPlaced(res, order);
}));

module.exports = router;
