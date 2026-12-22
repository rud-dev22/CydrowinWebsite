// Mobile navigation. Keep links visible until the toggle is ready to use.
const navigationHeader = document.querySelector(".header-inner");
const navigationToggle = document.querySelector(".nav-toggle");
const mainNavigation = document.getElementById("main-nav");
const mobileNavigationQuery = window.matchMedia("(max-width: 1000px)");

if (navigationHeader && navigationToggle && mainNavigation) {
    function setNavigationOpen(isOpen, restoreFocus = false) {
        navigationToggle.setAttribute("aria-expanded", String(isOpen));
        navigationToggle.setAttribute("aria-label", isOpen ? "Zamknij menu" : "Otwórz menu");
        mainNavigation.classList.toggle("is-open", isOpen);

        if (restoreFocus) navigationToggle.focus();
        mainNavigation.inert = mobileNavigationQuery.matches && !isOpen;
    }

    navigationToggle.addEventListener("click", () => {
        navigationHeader.classList.add("nav-animated");
        setNavigationOpen(navigationToggle.getAttribute("aria-expanded") !== "true");
    });

    mainNavigation.addEventListener("click", async (event) => {
        const link = event.target.closest("a");
        if (!mobileNavigationQuery.matches || !link || event.defaultPrevented
            || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
            || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;

        const destination = new URL(link.href);
        const isSectionLink = destination.hash
            && destination.href.split("#")[0] === window.location.href.split("#")[0];

        if (isSectionLink) event.preventDefault();
        setNavigationOpen(false, mainNavigation.contains(document.activeElement));

        if (isSectionLink) {
            // Scroll only after the header has finished shrinking, so the section aligns correctly.
            await Promise.allSettled(mainNavigation.getAnimations().map((animation) => animation.finished));
            window.location.assign(destination.href);
        }
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && navigationToggle.getAttribute("aria-expanded") === "true") {
            setNavigationOpen(false, true);
        }
    });

    document.addEventListener("click", (event) => {
        if (!navigationHeader.contains(event.target)) setNavigationOpen(false);
    });

    navigationHeader.addEventListener("focusout", (event) => {
        if (!navigationHeader.contains(event.relatedTarget)) setNavigationOpen(false);
    });

    addMediaQueryListener(mobileNavigationQuery, () => {
        const focusWillBeHidden = mobileNavigationQuery.matches
            && mainNavigation.contains(document.activeElement);
        setNavigationOpen(false, focusWillBeHidden);
    });

    navigationHeader.classList.add("nav-ready");
    setNavigationOpen(false);
}

const parallaxDisabledQuery = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
);
const compactParallaxQuery = window.matchMedia(
    "(hover: none), (pointer: coarse), (max-width: 900px)"
);

function shouldUseParallax() {
    return !parallaxDisabledQuery.matches;
}

function addMediaQueryListener(mediaQuery, listener) {
    if (typeof mediaQuery.addEventListener === "function") {
        mediaQuery.addEventListener("change", listener);
    } else if (typeof mediaQuery.addListener === "function") {
        mediaQuery.addListener(listener);
    }
}

function createRafScheduler(callback) {
    let frameId = null;

    return function scheduleCallback() {
        if (frameId !== null) return;

        frameId = window.requestAnimationFrame(() => {
            frameId = null;
            callback();
        });
    };
}

// hero

const pageHeroParallaxStrength = 0.120123456789;
const pageHeroParallaxLimit = 70;
const pageHeroCompactParallaxStrength = 0.08;
const pageHeroCompactParallaxLimit = 46;
const pageHeroes = [".hero", ".heroShop"]
    .map((selector) => {
        const element = document.querySelector(selector);
        const title = element ? element.querySelector("h1") : null;

        return element && title
            ? {
                element,
                title,
                measure: document.createElement("span")
            }
            : null;
    })
    .filter(Boolean);

pageHeroes.forEach(({ measure }) => {
    measure.setAttribute("aria-hidden", "true");
    Object.assign(measure.style, {
        position: "fixed",
        left: "-9999px",
        top: "0",
        visibility: "hidden",
        whiteSpace: "nowrap",
        pointerEvents: "none"
    });
    document.body.appendChild(measure);
});

function updatePageHeroParallax() {
    if (!shouldUseParallax()) {
        pageHeroes.forEach(({ element }) => {
            element.style.removeProperty("--hero-parallax-y");
        });
        return;
    }

    pageHeroes.forEach(({ element }) => {
        const strength = compactParallaxQuery.matches
            ? pageHeroCompactParallaxStrength
            : pageHeroParallaxStrength;
        const limit = compactParallaxQuery.matches
            ? pageHeroCompactParallaxLimit
            : pageHeroParallaxLimit;
        const rect = element.getBoundingClientRect();
        const offset = rect.top * strength;
        const clampedOffset = Math.max(-limit, Math.min(limit, offset));

        element.style.setProperty("--hero-parallax-y", `${clampedOffset.toFixed(2)}px`);
    });
}

function updatePageHeroTitleSize() {
    pageHeroes.forEach(({ element, title, measure }) => {
        element.style.removeProperty("--hero-title-size");

        const heroRect = element.getBoundingClientRect();
        const titleStyle = window.getComputedStyle(title);
        // Article headings wrap naturally; only fit the single-line page titles.
        if (titleStyle.whiteSpace !== "nowrap") return;

        const rootFontSize = parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16;
        const maxSize = parseFloat(titleStyle.fontSize);
        const minSize = Math.max(12, rootFontSize);
        const sidePadding = parseFloat(titleStyle.paddingLeft) + parseFloat(titleStyle.paddingRight);
        const verticalPadding = parseFloat(titleStyle.paddingTop) + parseFloat(titleStyle.paddingBottom);
        const visibleWidth = Math.min(heroRect.width, document.documentElement.clientWidth);
        const availableWidth = Math.max(0, visibleWidth - sidePadding);
        const titleBottom = parseFloat(titleStyle.bottom);
        const availableHeight = Math.max(
            1,
            element.clientHeight
            - verticalPadding
            - (Number.isFinite(titleBottom) ? titleBottom + rootFontSize : rootFontSize * 2)
        );

        measure.textContent = title.textContent;
        measure.style.font = titleStyle.font;
        measure.style.letterSpacing = titleStyle.letterSpacing;

        const textWidth = Math.max(1, measure.getBoundingClientRect().width);
        const titleHeight = Math.max(1, title.scrollHeight);
        const scale = Math.min(1, availableWidth / textWidth, availableHeight / titleHeight);
        const fittedSize = Math.max(minSize, maxSize * scale);

        element.style.setProperty("--hero-title-size", `${fittedSize.toFixed(2)}px`);
    });
}

function updatePageHeroes() {
    updatePageHeroParallax();
    updatePageHeroTitleSize();
}

const schedulePageHeroes = createRafScheduler(updatePageHeroes);

window.addEventListener("load", updatePageHeroes);
window.addEventListener("resize", schedulePageHeroes);

if (document.fonts) {
    document.fonts.ready.then(updatePageHeroes);
}

// about

const about = document.querySelector(".about");
const aboutParallaxStrength = 0.120123456789;
const aboutParallaxLimit = 70;
const aboutCompactParallaxStrength = 0.08;
const aboutCompactParallaxLimit = 46;

function updateAboutParallax() {
    if (!about) return;

    if (!shouldUseParallax()) {
        about.style.removeProperty("--about-parallax-y");
        return;
    }

    const strength = compactParallaxQuery.matches
        ? aboutCompactParallaxStrength
        : aboutParallaxStrength;
    const limit = compactParallaxQuery.matches
        ? aboutCompactParallaxLimit
        : aboutParallaxLimit;
    const rect = about.getBoundingClientRect();
    const offset = rect.top * strength;
    const clampedOffset = Math.max(-limit, Math.min(limit, offset));

    about.style.setProperty("--about-parallax-y", `${clampedOffset.toFixed(2)}px`);
}

// product page

const productPageMain = document.querySelector(".product-page main");
const productParallaxStrength = 0.240123456789;
const productParallaxLimit = 480;
const productCompactParallaxStrength = 0.12;
const productCompactParallaxLimit = 140;

function updateProductParallax() {
    if (!productPageMain) return;

    if (!shouldUseParallax()) {
        productPageMain.style.removeProperty("--product-parallax-y");
        return;
    }

    const strength = compactParallaxQuery.matches
        ? productCompactParallaxStrength
        : productParallaxStrength;
    const limit = compactParallaxQuery.matches
        ? productCompactParallaxLimit
        : productParallaxLimit;
    const offset = Math.min(limit, window.scrollY * strength);
    productPageMain.style.setProperty("--product-parallax-y", `${offset.toFixed(2)}px`);
}

function updateParallaxEffects() {
    updatePageHeroParallax();
    updateAboutParallax();
    updateProductParallax();
}

const scheduleParallaxEffects = createRafScheduler(updateParallaxEffects);

function scheduleParallaxEffectsWhenEnabled() {
    if (shouldUseParallax()) {
        scheduleParallaxEffects();
    }
}

window.addEventListener("load", updateParallaxEffects);
window.addEventListener("resize", scheduleParallaxEffectsWhenEnabled);
window.addEventListener("scroll", scheduleParallaxEffectsWhenEnabled, { passive: true });
addMediaQueryListener(parallaxDisabledQuery, updateParallaxEffects);
addMediaQueryListener(compactParallaxQuery, updateParallaxEffects);

// gallery

const revealElements = document.querySelectorAll(".reveal-up");
let revealObserver = null;

function revealElement(element) {
    element.classList.add("visible");

    if (revealObserver) {
        revealObserver.unobserve(element);
    }
}

function revealPassedElements() {
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;

    revealElements.forEach((element) => {
        if (element.classList.contains("visible")) return;

        const rect = element.getBoundingClientRect();

        if (rect.top <= viewportHeight * 0.9 || rect.bottom < 0) {
            revealElement(element);
        }
    });
}

if ("IntersectionObserver" in window) {
    revealObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                revealElement(entry.target);
            }
        });
    }, {
        threshold: 0.2
    });

    revealElements.forEach((element) => revealObserver.observe(element));
} else {
    revealElements.forEach(revealElement);
}

const scheduleRevealPassedElements = createRafScheduler(revealPassedElements);

window.addEventListener("load", revealPassedElements);

if (!("IntersectionObserver" in window)) {
    window.addEventListener("scroll", scheduleRevealPassedElements, { passive: true });
}

// food recommendations

const foodLists = Array.from(document.querySelectorAll(".food-list"));
const foodRevealDelay = 300;
const foodRevealDuration = 420;
const foodRevealFinalItemExtraDelay = Math.max(0, foodRevealDuration - foodRevealDelay);
const foodRevealRowTolerance = 8;
const foodRevealStates = foodLists
    .map((list) => ({
        list,
        items: Array.from(list.querySelectorAll(".food")),
        isRevealing: false
    }))
    .filter(({ items }) => items.length > 0);
let foodRevealFrame = null;
let foodRevealObserver = null;
let foodRevealReady = false;

function revealFoodItems(elements, shouldAnimate = false, finalItemExtraDelay = 0) {
    elements.forEach((element, index) => {
        const revealDelay = (index * foodRevealDelay)
            + (index === elements.length - 1 ? finalItemExtraDelay : 0);

        element.style.setProperty("--food-reveal-delay", `${revealDelay}ms`);
        element.classList.add("food-visible");

        if (foodRevealObserver) {
            foodRevealObserver.unobserve(element);
        }

        if (!shouldAnimate) {
            element.style.removeProperty("--food-reveal-delay");
        }
    });
}

function getNextFoodRevealRow(state) {
    const firstHiddenIndex = state.items.findIndex((element) => !element.classList.contains("food-visible"));

    if (firstHiddenIndex === -1) return [];

    const firstHiddenItem = state.items[firstHiddenIndex];
    const rowTop = firstHiddenItem.offsetTop;
    const row = [];

    for (let index = firstHiddenIndex; index < state.items.length; index += 1) {
        const element = state.items[index];

        if (Math.abs(element.offsetTop - rowTop) > foodRevealRowTolerance) {
            break;
        }

        row.push(element);
    }

    return row;
}

function getFoodRevealRowPosition(row) {
    if (!row.length) return "complete";

    const rects = row.map((element) => element.getBoundingClientRect());
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
    const top = Math.min(...rects.map((rect) => rect.top));
    const right = Math.max(...rects.map((rect) => rect.right));
    const bottom = Math.max(...rects.map((rect) => rect.bottom));
    const left = Math.min(...rects.map((rect) => rect.left));

    if (bottom <= 0) return "past";

    return right > 0
        && left < viewportWidth
        && top < viewportHeight
        ? "visible"
        : "future";
}

function revealFoodRow(state, row) {
    state.isRevealing = true;
    const isFinalRow = row[row.length - 1] === state.items[state.items.length - 1];
    const finalItemExtraDelay = isFinalRow ? foodRevealFinalItemExtraDelay : 0;

    revealFoodItems(row, true, finalItemExtraDelay);

    const rowRevealTime = ((row.length - 1) * foodRevealDelay)
        + finalItemExtraDelay
        + foodRevealDuration;

    window.setTimeout(() => {
        state.isRevealing = false;
        attemptFoodReveal(state);
    }, rowRevealTime);
}

function attemptFoodReveal(state) {
    if (state.isRevealing) return;

    const nextRow = getNextFoodRevealRow(state);
    const rowPosition = getFoodRevealRowPosition(nextRow);

    if (rowPosition === "complete") return;

    if (rowPosition === "past") {
        revealFoodItems(nextRow, false);
        attemptFoodReveal(state);
        return;
    }

    if (rowPosition !== "visible") return;

    revealFoodRow(state, nextRow);
}

function flushFoodRevealAttempts() {
    foodRevealFrame = null;
    foodRevealStates.forEach(attemptFoodReveal);
}

function scheduleFoodRevealAttempt() {
    if (!foodRevealReady) return;
    if (foodRevealFrame !== null) return;

    foodRevealFrame = window.requestAnimationFrame(flushFoodRevealAttempts);
}

if (foodRevealStates.length) {
    foodRevealStates.forEach(({ list }) => {
        list.classList.add("food-list--revealing");
    });

    const prefersReducedFoodMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedFoodMotion) {
        foodRevealStates.forEach(({ items }) => revealFoodItems(items, false));
    } else {
        if ("IntersectionObserver" in window) {
            foodRevealObserver = new IntersectionObserver((entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    scheduleFoodRevealAttempt();
                }
            }, {
                threshold: 0.01
            });

            foodRevealStates.forEach(({ items }) => {
                items.forEach((element) => foodRevealObserver.observe(element));
            });
        } else {
            window.addEventListener("scroll", scheduleFoodRevealAttempt, { passive: true });
        }

        window.addEventListener("resize", scheduleFoodRevealAttempt);

        window.requestAnimationFrame(() => {
            foodRevealStates.forEach(({ list }) => {
                list.classList.add("food-list--reveal-ready");
            });

            foodRevealReady = true;
            scheduleFoodRevealAttempt();
        });
    }
}

// Contact form
const contactForm = document.getElementById("contact-form");
if (contactForm) {
    const fields = contactForm.querySelectorAll("input, textarea");
    const submit = contactForm.querySelector('button[type="submit"]');
    const label = submit.querySelector("strong");
    const error = document.getElementById("contact-error");
    const confirmation = document.getElementById("contact-confirmation");

    contactForm.addEventListener("input", (event) => {
        event.target.setCustomValidity("");
        error.hidden = true;
    });

    contactForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (submit.disabled) return;

        const data = {};
        for (const field of fields) {
            data[field.name] = field.value.trim();
            if (!data[field.name]) field.setCustomValidity("Uzupełnij to pole.");
        }
        if (!contactForm.reportValidity()) return;

        error.hidden = true;
        submit.disabled = true;
        label.textContent = "Wysyłanie…";
        for (const field of fields) field.readOnly = true;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 30000);
        let sent = false;
        let failure = "Nie udało się potwierdzić wysyłki. Spróbuj ponownie za chwilę.";
        try {
            const response = await fetch(contactForm.action, {
                method: "POST",
                mode: "same-origin",
                credentials: "omit",
                redirect: "error",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data),
                signal: controller.signal
            });
            if (response.status === 422) {
                failure = "Sprawdź dane w formularzu, w tym adres e-mail.";
            } else if (response.status === 200) {
                const result = await response.json();
                sent = result?.sent === true;
            }
        } catch {
            // A network error or invalid response leaves the message available for retry.
        } finally {
            clearTimeout(timeout);
            for (const field of fields) field.readOnly = false;
            submit.disabled = false;
            label.textContent = "Wyślij wiadomość";
        }

        if (!sent) {
            error.querySelector("span").textContent = failure;
            error.hidden = false;
            return;
        }
        contactForm.reset();
        submit.focus({ preventScroll: true });
        confirmation.showModal();
    });
}
