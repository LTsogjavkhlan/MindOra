// Fetches this page's content from the CMS API and renders it into the
// existing static markup (which stays as a fallback if the fetch fails).
// Fires 'content:rendered' when done (success or failure) so each page's
// own script can safely set up carousels/animations/galleries afterward.
(function () {
    const PAGE = document.body.dataset.page;
    if (!PAGE) return;

    const HERO_BODY_SELECTOR = { td: '.hero-subtitle', surgalt: '.hero-description', zuwluguu: '.hero-subtitle' };
    const IMG_FALLBACK = `onerror="this.onerror=null;this.removeAttribute('srcset');this.src='/assets/images/placeholder.svg'"`;

    // How wide each kind of image is on the page (see imageAttrs in html-utils.js).
    const SIZES = {
        // The photo covers the screen, so on a tall phone it is wider than the screen.
        hero: '(max-width: 768px) 65vh, max(100vw, 150vh)',
        card: '(max-width: 768px) 92vw, 380px',
        icon: '96px',
        avatar: '110px',
    };

    // Escaped as a CSS string so a quote in the URL can't break out of url().
    const cssUrl = (url) => `url("${String(url).replace(/["\\\n]/g, '\\$&')}")`;

    // Admin-entered SVG path data: only path-command characters can pass.
    const svgPath = (d) => String(d || '').replace(/[^a-zA-Z0-9.,\s-]/g, '');

    function renderSimpleHero(slide) {
        if (!slide) return;
        const heroSection = document.querySelector('.hero-section');
        const titleEl = document.querySelector('.hero-title');
        const bodyEl = document.querySelector(HERO_BODY_SELECTOR[PAGE]);
        if (titleEl) titleEl.textContent = slide.title;
        if (bodyEl) bodyEl.textContent = slide.body;
        if (heroSection && slide.imageUrl) {
            heroSection.style.backgroundImage = `linear-gradient(rgba(0,0,0,0.45), rgba(0,0,0,0.45)), ${cssUrl(imageAt(slide.imageUrl, 1600))}`;
            heroSection.style.backgroundSize = 'cover';
            heroSection.style.backgroundPosition = 'center';
        }
    }

    function buildSlideEl(slide, index, total) {
        const div = document.createElement('div');
        div.className = 'slide' + (index === 0 ? ' active' : '');
        div.dataset.index = String(index);
        div.setAttribute('role', 'group');
        div.setAttribute('aria-roledescription', 'slide');
        div.setAttribute('aria-label', `${index + 1} / ${total}: ${slide.title}`);

        const content = document.createElement('div');
        content.className = 'slide-content';

        // Only the first slide is the page's <h1>; the rest are h2 so the
        // page has a single top-level heading.
        const heading = document.createElement(index === 0 ? 'h1' : 'h2');
        if (index === 0) heading.id = 'hero-title';
        heading.textContent = slide.title;
        content.appendChild(heading);

        const p = document.createElement('p');
        p.textContent = slide.body;
        content.appendChild(p);

        const href = safeUrl(slide.ctaLink);
        if (slide.ctaLabel && href) {
            const ctaWrap = document.createElement('div');
            ctaWrap.className = 'hero-cta hero-cta--light'; // light label: the slide is a photo
            ctaWrap.innerHTML = `
                <div class="button-wrap">
                    <a href="${escapeHtml(href)}" class="cta-btn"><span>${escapeHtml(slide.ctaLabel)}</span></a>
                    <div class="button-shadow" aria-hidden="true"></div>
                </div>`;
            content.appendChild(ctaWrap);
        }

        div.appendChild(content);

        const bg = document.createElement('div');
        bg.className = 'slide-bg';
        // Only the first photo loads straight away; src/main.js loads the others
        // (data-src/data-srcset) once the page is ready.
        bg.innerHTML = index === 0
            ? `<img ${imageAttrs(slide.imageUrl, SIZES.hero)} alt="${escapeHtml(slide.imageAlt)}" class="slide-bg-img" fetchpriority="high">`
            : `<img ${imageAttrs(slide.imageUrl, SIZES.hero, 'data-')} alt="${escapeHtml(slide.imageAlt)}" class="lazy-load slide-bg-img">`;
        div.appendChild(bg);

        return div;
    }

    function renderHomeHero(slides) {
        const container = document.querySelector('.slider-container');
        if (!container || !slides.length) return;

        container.querySelectorAll('.slide').forEach((el) => el.remove());
        const navArea = container.querySelector('.slider-nav-area');
        slides.forEach((slide, i) => {
            const el = buildSlideEl(slide, i, slides.length);
            if (navArea) container.insertBefore(el, navArea);
            else container.appendChild(el);
        });

        const indicators = container.querySelector('.slide-indicators');
        if (indicators) {
            indicators.innerHTML = slides.map((slide, i) =>
                `<button class="indicator${i === 0 ? ' active' : ''}" data-index="${i}" aria-label="${i + 1}-р слайд: ${escapeHtml(slide.title)}" type="button"></button>`
            ).join('');
        }
    }

    function renderCategories(categories) {
        const container = document.querySelector('.categories-container');
        if (!container) return;
        container.innerHTML = categories.map((cat, i) => `
            <div class="category-card" role="article" aria-labelledby="cat${i}-title">
                <div class="category-icon" role="img" aria-label="${escapeHtml(cat.title)}">
                    <img ${imageAttrs(cat.iconUrl, SIZES.icon)} alt="${escapeHtml(cat.iconAlt)}" loading="lazy" ${IMG_FALLBACK}>
                </div>
                <h3 id="cat${i}-title" class="category-title">${escapeHtml(cat.title)}</h3>
                <p class="category-description">${escapeHtml(cat.description)}</p>
                <!-- Same glass button as the homepage hero (styles in src/style.css) -->
                <div class="hero-cta hero-cta--light">
                    <div class="button-wrap">
                        <a href="#${escapeHtml(cat.linkSectionId)}" class="cta-btn category-link" aria-describedby="cat${i}-title"><span>${escapeHtml(cat.linkText)}</span></a>
                        <div class="button-shadow" aria-hidden="true"></div>
                    </div>
                </div>
            </div>
        `).join('');
    }

    function courseCardHtml(course) {
        const badgeHtml = course.badge && course.badge !== 'none'
            ? `<div class="course-badge${course.badge === 'new' ? ' new' : ''}">${course.badge === 'new' ? 'Шинэ' : 'Түгээмэл'}</div>`
            : '';
        return `
            <div class="course-card" data-categories="all ${course.badge !== 'none' ? escapeHtml(course.badge) : ''}">
                <div class="course-image">
                    <img ${imageAttrs(course.imageUrl, SIZES.card)} alt="${escapeHtml(course.imageAlt)}" loading="lazy" ${IMG_FALLBACK}>
                    ${badgeHtml}
                </div>
                <div class="course-content">
                    <div class="course-meta"><span class="course-category">${escapeHtml(course.categoryLabel)}</span></div>
                    <h3 class="course-title">${escapeHtml(course.title)}</h3>
                    <p class="course-description">${escapeHtml(course.description)}</p>
                    <button type="button" class="course-link" data-course="${escapeHtml(course._id)}" aria-haspopup="dialog">Дэлгэрэнгүй үзэх</button>
                </div>
            </div>`;
    }

    function renderCourseSections(sections, courses) {
        const container = document.getElementById('course-sections-container');
        if (!container) return;

        container.innerHTML = sections.map((section) => {
            const sectionCourses = courses.filter((c) => c.sectionId === section.sectionId);
            return `
                <section id="${escapeHtml(section.sectionId)}" class="courses-section collapsed${section.colorVariant ? ' ' + escapeHtml(section.colorVariant) : ''}" aria-labelledby="${escapeHtml(section.sectionId)}-title">
                    <div class="container">
                        <div class="section-header">
                            <h2 id="${escapeHtml(section.sectionId)}-title" class="section-title">${escapeHtml(section.title)}</h2>
                            <button class="view-all-btn" aria-expanded="false" aria-controls="${escapeHtml(section.sectionId)}-list" type="button">
                                <span class="btn-text">Бүгдийг харах</span>
                                <span class="toggle-icon" aria-hidden="true">+</span>
                            </button>
                        </div>
                        <p class="section-description">${escapeHtml(section.description)}</p>
                        <div id="${escapeHtml(section.sectionId)}-list" class="course-cards-container" role="grid" aria-label="${escapeHtml(section.title)}">
                            ${sectionCourses.map(courseCardHtml).join('')}
                        </div>
                    </div>
                </section>`;
        }).join('');
    }

    function renderProducts(products) {
        const grid = document.querySelector('.products-grid');
        if (!grid) return;

        window.__productGalleries = {};
        products.forEach((p) => {
            window.__productGalleries[`product-${p._id}`] = (p.images || []).map((img) => img.url);
        });

        grid.innerHTML = products.map((p) => {
            const img = p.images && p.images[0];
            return `
                <div class="product-card" data-category="${escapeHtml(p.category)}">
                    <div class="product-image" data-product="product-${p._id}" role="button" tabindex="0" aria-haspopup="dialog" aria-label="${escapeHtml(p.title)}: зургууд үзэх">
                        <img ${imageAttrs(img ? img.url : '', SIZES.card)} alt="${escapeHtml(img ? img.alt : p.title)}" loading="lazy">
                        <div class="gallery-overlay" aria-hidden="true">
                            <div class="gallery-icon">🖼️</div>
                            <div class="gallery-text">Илүү олон зураг үзэх</div>
                        </div>
                    </div>
                    <div class="product-info">
                        <h3 class="product-title">${escapeHtml(p.title)}</h3>
                        <div class="product-price">${formatPrice(p.price)}</div>
                        <div class="product-description">
                            <p>${escapeHtml(p.description)}</p>
                            <div class="product-features">${(p.features || []).map((f) => `<span class="feature">${escapeHtml(f)}</span>`).join('')}</div>
                        </div>
                        <!-- Stock + add-to-cart: filled and kept current by js/shop.js -->
                        <div class="product-buy" data-product-id="${escapeHtml(p._id)}"></div>
                    </div>
                </div>`;
        }).join('');
    }

    function renderAdviceCards(cards) {
        const container = document.querySelector('.advice-cards');
        if (!container) return;

        window.__caseStudies = {};
        cards.forEach((card, i) => {
            window.__caseStudies[`card-${i}`] = { title: card.studyTitle, content: card.studyContent, link: card.studyLink };
        });

        container.innerHTML = cards.map((card, i) => `
            <div class="advice-card">
                <div class="card-icon">
                    <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="${svgPath(card.iconSvgPath)}"></path></svg>
                </div>
                <h3 class="card-title">${escapeHtml(card.title)}</h3>
                <p class="card-content">${escapeHtml(card.content)}</p>
                <button type="button" class="card-link" data-study="card-${i}" aria-haspopup="dialog">${escapeHtml(card.linkText)}</button>
            </div>
        `).join('');
    }

    function renderTdTeaser(products) {
        const grid = document.getElementById('td-teaser-grid');
        if (!grid || !products.length) return;
        grid.innerHTML = products.slice(0, 3).map((p) => {
            const img = p.images && p.images[0];
            return `
                <a href="TD.html" class="teaser-card" role="listitem">
                    <div class="teaser-image">
                        <img ${imageAttrs(img ? img.url : '', SIZES.card)} alt="${escapeHtml(img ? img.alt : p.title)}" loading="lazy">
                    </div>
                    <div class="teaser-info">
                        <h3 class="teaser-title">${escapeHtml(p.title)}</h3>
                        <p class="teaser-price">${formatPrice(p.price)}</p>
                    </div>
                </a>`;
        }).join('');
    }

    function renderSurgaltTeaser(courses) {
        const grid = document.getElementById('surgalt-teaser-grid');
        if (!grid || !courses.length) return;
        grid.innerHTML = courses.slice(0, 3).map((c) => `
            <a href="surgalt.html" class="teaser-card" role="listitem">
                <div class="teaser-image">
                    <img ${imageAttrs(c.imageUrl, SIZES.card)} alt="${escapeHtml(c.imageAlt)}" loading="lazy">
                </div>
                <div class="teaser-info">
                    <span class="teaser-category">${escapeHtml(c.categoryLabel)}</span>
                    <h3 class="teaser-title">${escapeHtml(c.title)}</h3>
                </div>
            </a>`).join('');
    }

    function renderZuwluguuTeaser(cards) {
        const grid = document.getElementById('zuwluguu-teaser-grid');
        if (!grid || !cards.length) return;
        grid.innerHTML = cards.slice(0, 3).map((card) => `
            <a href="zuwluguu.html" class="teaser-card teaser-card-advice" role="listitem">
                <div class="teaser-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="${svgPath(card.iconSvgPath)}"></path></svg>
                </div>
                <h3 class="teaser-title">${escapeHtml(card.title)}</h3>
                <p class="teaser-desc">${escapeHtml(card.content)}</p>
            </a>`).join('');
    }

    async function fetchPageContent(page) {
        try {
            // Give up after 8s so a hung API falls back to the static page
            // (and the home hero's fallback slide) instead of waiting forever.
            const response = await fetch(`/api/content/${page}`, { signal: AbortSignal.timeout(8000) });
            const json = await response.json();
            return json.success ? json : null;
        } catch (error) {
            console.error(`Failed to load CMS content for ${page}:`, error);
            return null;
        }
    }

    // ---------------- Site-wide contact details ----------------
    // Contact cards and footer links ship empty and [hidden]; each one is
    // filled and shown only when the owner has set that detail in the admin
    // panel, so no placeholder address or dead link ever reaches a visitor.
    const CONTACT_FIELDS = {
        email: (s) => s.email && { href: `mailto:${s.email}`, text: s.email },
        phone: (s) => s.phone && { href: `tel:${s.phone.replace(/[^\d+]/g, '')}`, text: s.phone },
        linkedin: (s) => s.linkedinUrl && { href: s.linkedinUrl, text: s.linkedinUrl.replace(/^https:\/\/(www\.)?/i, '').replace(/\/$/, '') },
        github: (s) => s.githubUrl && { href: s.githubUrl, text: s.githubUrl.replace(/^https:\/\/(www\.)?/i, '').replace(/\/$/, '') },
    };

    function renderContactInfo(settings) {
        document.querySelectorAll('[data-contact]').forEach((el) => {
            const field = CONTACT_FIELDS[el.dataset.contact];
            const value = settings && field ? field(settings) : null;
            const href = value && safeUrl(value.href);
            el.hidden = !href;
            if (!href) return;
            el.href = href;
            const textEl = el.querySelector('.contact-link');
            if (textEl) textEl.textContent = value.text;
        });
        document.querySelectorAll('[data-contact-group]').forEach((group) => {
            group.hidden = !group.querySelector('[data-contact]:not([hidden])');
        });
    }

    // ---------------- Home: testimonials + stats ----------------
    // Both sections ship [hidden] and appear only once real entries exist.

    function testimonialCardHtml(t, i) {
        const initial = escapeHtml(Array.from(t.name.trim())[0] || '?');
        const avatar = t.imageUrl
            ? `<img ${imageAttrs(t.imageUrl, SIZES.avatar)} alt="${escapeHtml(t.imageAlt || t.name)}" class="client-image" loading="lazy" ${IMG_FALLBACK}>`
            : `<span class="client-image client-initial" aria-hidden="true">${initial}</span>`;
        return `
            <article class="comment-card" aria-haspopup="dialog" tabindex="0" aria-labelledby="testimonial-${i}-name"${t.date ? ` data-date="${escapeHtml(t.date)}"` : ''}>
                <div class="comment-content">
                    <div class="comment-header">
                        ${avatar}
                        <div class="client-info">
                            <h3 id="testimonial-${i}-name">${escapeHtml(t.name)}</h3>
                            <span>${escapeHtml(t.role)}</span>
                        </div>
                    </div>
                    <p>“${escapeHtml(t.quote)}”</p>
                </div>
            </article>`;
    }

    function renderTestimonials(testimonials) {
        const section = document.getElementById('portfolio');
        const track = section && section.querySelector('.infinite-scroll-container');
        if (!track) return;
        const items = Array.isArray(testimonials) ? testimonials.filter((t) => t.name && t.quote) : [];
        section.hidden = !items.length;
        if (!items.length) return;
        track.innerHTML = items.map(testimonialCardHtml).join('');
        // A single card doesn't scroll, so its pause control would do nothing.
        const toggle = section.querySelector('.marquee-toggle');
        if (toggle) toggle.hidden = items.length < 2;
    }

    function renderStats(stats) {
        const bar = document.querySelector('.stats-bar');
        if (!bar) return;
        const items = Array.isArray(stats) ? stats.filter((s) => s.value && s.label) : [];
        bar.hidden = !items.length;
        bar.innerHTML = items.map((s) => `
            <div class="stat-item" role="listitem">
                <span class="stat-number">${escapeHtml(s.value)}</span>
                <span class="stat-label">${escapeHtml(s.label)}</span>
            </div>`).join('');
    }

    // Shown when the API is unreachable or has no slides, so the first
    // screen is never an empty box with arrows.
    const FALLBACK_HOME_SLIDES = [{
        title: 'Суралц. Зөвлөгөө ав. Өс.',
        body: 'Ур чадвараа ахиулах хичээл, хувь хүнд тохирсон зөвлөгөө, MindOra брэндийн цөөн тооны бараа.',
        ctaLabel: 'Юунаас эхлэхээ сонгох',
        ctaLink: '#services',
        imageUrl: '/assets/images/cow-7200409-copy.jpg',
        imageAlt: 'Нар жаргах үеийн тал нутагт бэлчиж буй үхэр сүрэг, морьтой малчин.',
    }];

    // A showcase whose list came back empty is hidden whole,
    // instead of showing a heading over an empty grid.
    function hideIfEmpty(sectionId, listId) {
        const section = document.getElementById(sectionId);
        const list = document.getElementById(listId);
        if (section && list) section.hidden = !list.children.length;
    }

    function renderHome(data) {
        const hero = data && Array.isArray(data.hero) && data.hero.length ? data.hero : FALLBACK_HOME_SLIDES;
        renderHomeHero(hero);
        if (data) {
            renderTdTeaser(data.products || []);
            renderSurgaltTeaser(data.courses || []);
            renderZuwluguuTeaser(data.adviceCards || []);
            renderTestimonials(data.testimonials);
            renderStats(data.stats);
        }
        hideIfEmpty('showcase-td', 'td-teaser-grid');
        hideIfEmpty('showcase-surgalt', 'surgalt-teaser-grid');
        hideIfEmpty('showcase-zuwluguu', 'zuwluguu-teaser-grid');
    }

    function render(data) {
        if (PAGE === 'home') {
            renderHome(data);
            return;
        }

        renderSimpleHero(data.hero[0]);
        if (PAGE === 'surgalt') {
            renderCategories(data.categories);
            renderCourseSections(data.sections, data.courses);
        } else if (PAGE === 'td') {
            renderProducts(data.products);
        } else if (PAGE === 'zuwluguu') {
            renderAdviceCards(data.adviceCards);
        }
    }

    // Start the request right away; only the rendering waits for the DOM.
    const contentPromise = fetchPageContent(PAGE);

    async function loadContent() {
        const data = await contentPromise;
        renderContactInfo(data && data.settings);
        if (data) render(data);
        else if (PAGE === 'home') renderHome(null);
        document.dispatchEvent(new CustomEvent('content:rendered', { detail: data }));
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', loadContent);
    } else {
        loadContent();
    }
})();
