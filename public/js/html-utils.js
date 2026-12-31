// Shared by content-loader.js, zuwluguu.js and admin.js so the escaping logic
// has one source of truth instead of being copy-pasted into each file.
window.escapeHtml = function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

// Form rules shared by the contact form, checkout and course enrollment
// (the server applies the same rules in server/validation.js).
window.isValidPhone = (value) => /^\d{8}$/.test(String(value).replace(/[\s\-()]/g, ''));
window.isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim());

// fetch() rejects with raw English text ("Failed to fetch") when offline or the
// server is unreachable; visitors get this message instead.
window.fetchOrExplain = (url, options) => fetch(url, options).catch(() => {
    throw new Error('Сервертэй холбогдож чадсангүй. Интернэт холболтоо шалгаад дахин оролдоно уу.');
});

// Most units of one product per order (enforced by server/routes/orders.js).
window.MAX_PER_PRODUCT = 5;

// Course level/format values (server/models/Course.js) -> labels.
window.COURSE_LEVELS = { beginner: 'Анхан', intermediate: 'Дунд', advanced: 'Ахисан' };
window.COURSE_FORMATS = { online: 'Онлайн', classroom: 'Танхим', hybrid: 'Хосолсон' };

// Images marked data-fallback show a placeholder when they can't be loaded. (One
// listener instead of onerror="..." attributes, which the site's security policy
// in vercel.json blocks along with every other inline script.)
document.addEventListener('error', (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.hasAttribute('data-fallback')) return;
    img.removeAttribute('data-fallback');
    img.removeAttribute('srcset');
    img.src = '/assets/images/placeholder.svg';
}, true);

// ---------------- Right-sized images ----------------
// Smaller WebP copies of the bundled photos: assets/images/opt/<name>-<width>.webp.
// When adding or replacing one of these photos, regenerate its copies too, or
// remove it from this list (the original is then used as is).
const BUNDLED_IMAGE_WIDTHS = {
    'cow-7200409-copy.jpg': [640, 960, 1280, 1600, 1920],
    'hero1.jpg': [640, 960, 1200],
    'hero2.jpg': [640, 960, 1280, 1600, 1920],
    'hero3.jpg': [640, 960, 1280, 1600, 1920],
    'handshake.jpg': [480, 960],
    'surgaltcategory1.png': [192],
    'surgaltcategory2.png': [192],
    'surgaltcategory3.png': [192],
};
['card1', 'card2', 'card3', 'card4', 'service1', 'surgalt1', 'surgalt2', 'surgalt3']
    .forEach((name) => { BUNDLED_IMAGE_WIDTHS[`${name}.jpg`] = [320, 640]; });
const CLOUDINARY_WIDTHS = [160, 320, 640, 960, 1280, 1920];
const CLOUDINARY_URL = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(v\d+\/.+)$/;

// Every size available for an image, smallest first ([] = only the original).
function imageVersions(url) {
    const bundled = /^\/?assets\/images\/([\w-]+\.(?:jpg|png))$/.exec(url);
    if (bundled && Object.hasOwn(BUNDLED_IMAGE_WIDTHS, bundled[1])) {
        const base = `/assets/images/opt/${bundled[1].replace(/\.\w+$/, '')}`;
        return BUNDLED_IMAGE_WIDTHS[bundled[1]].map((width) => ({ width, url: `${base}-${width}.webp` }));
    }
    // Uploads from the admin panel: Cloudinary resizes and compresses on request.
    const uploaded = CLOUDINARY_URL.exec(url);
    if (uploaded) {
        return CLOUDINARY_WIDTHS.map((width) => ({ width, url: `${uploaded[1]}f_auto,q_auto,c_limit,w_${width}/${uploaded[2]}` }));
    }
    return [];
}

// One address, for an image shown at a fixed size: the smallest version at least
// `width` pixels wide, or the original when there is none.
window.imageAt = (url, width) => imageVersions(String(url || '')).find((v) => v.width >= width)?.url || String(url || '');

// The src/srcset/sizes attributes for an <img>, already escaped. `sizes` says how
// wide the image is on the page, so the browser downloads the version that fits.
window.imageAttrs = function imageAttrs(url, sizes, prefix = '') {
    const versions = imageVersions(String(url || ''));
    const src = `${prefix}src="${escapeHtml(url)}"`;
    if (!versions.length) return src;
    const srcset = versions.map((v) => `${v.url.replace(/,/g, '%2C')} ${v.width}w`).join(', ');
    return `${src} ${prefix}srcset="${escapeHtml(srcset)}" sizes="${escapeHtml(sizes)}"`;
};

// Whole tögrög -> "1,289,000₮" (the site's existing price style).
const PRICE_FORMAT = new Intl.NumberFormat('mn-MN');
window.formatPrice = function formatPrice(amount) {
    return `${PRICE_FORMAT.format(Number(amount) || 0)}₮`;
};

// "2024.03.15" / "2024.03.15 16:43". Numeric on purpose: Chrome ships without
// Mongolian locale data, so Intl month names silently fall back to English.
window.formatDate = function formatDate(value, { time = false, utc = false } = {}) {
    const d = new Date(value);
    const get = (local, utcGetter) => (utc ? d[utcGetter]() : d[local]());
    const pad = (n) => String(n).padStart(2, '0');
    const date = `${get('getFullYear', 'getUTCFullYear')}.${pad(get('getMonth', 'getUTCMonth') + 1)}.${pad(get('getDate', 'getUTCDate'))}`;
    return time ? `${date} ${pad(get('getHours', 'getUTCHours'))}:${pad(get('getMinutes', 'getUTCMinutes'))}` : date;
};

// CMS links may only be relative paths, #anchors, http(s), mailto: or tel:.
// Anything else (javascript:, data:, ...) is replaced with "#".
window.safeUrl = function safeUrl(value) {
    const url = String(value == null ? '' : value).trim();
    if (!url) return '';
    const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url.replace(/[\s\u0000-\u001f]/g, ''));
    return !scheme || /^(https?|mailto|tel)$/i.test(scheme[1]) ? url : '#';
};

// For CMS-authored rich text (e.g. case-study bodies): keeps only basic
// formatting tags, drops every attribute except a safe href on links.
const ALLOWED_TAGS = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'UL', 'OL', 'LI', 'H3', 'H4', 'BLOCKQUOTE', 'A']);

window.sanitizeHtml = function sanitizeHtml(html) {
    const doc = new DOMParser().parseFromString(String(html == null ? '' : html), 'text/html');
    (function clean(node) {
        [...node.children].forEach((el) => {
            if (!ALLOWED_TAGS.has(el.tagName)) {
                // Keep the text of unknown tags, but not of script/style-like ones.
                if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|TEMPLATE|NOSCRIPT)$/.test(el.tagName)) el.remove();
                else { clean(el); el.replaceWith(...el.childNodes); }
                return;
            }
            const href = el.tagName === 'A' ? window.safeUrl(el.getAttribute('href')) : '';
            [...el.attributes].forEach((attr) => el.removeAttribute(attr.name));
            if (href) el.setAttribute('href', href);
            clean(el);
        });
    })(doc.body);
    return doc.body.innerHTML;
};
