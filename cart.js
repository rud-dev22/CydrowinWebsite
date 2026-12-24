(() => {
    const basket = document.querySelector(".header-basket");
    if (!basket) return;
    const form = document.querySelector(".add-to-cart");
    const number = form?.querySelector(".number");
    const catalogUrl = document.currentScript.dataset.catalog;
    const ordersUrl = document.currentScript.dataset.orders;

    // Only these local IDs can form links or image paths. Prices here are for static pages only.
    const wines = {
        jablko_wytrawne: { name: "Jabłko", style: "Białe wytrawne", price: 4000 },
        aronia: { name: "Aronia", style: "Czerwone wytrawne", price: 4000 },
        borowka_amerykanska: { name: "Borówka amerykańska", style: "Czerwone półwytrawne", price: 5000 },
        czerwona_porzeczka: { name: "Czerwona porzeczka", style: "Różowe słodkie", price: 4000, temporarilyUnavailable: true },
        czarna_porzeczka: { name: "Czarna porzeczka", style: "Czerwone półsłodkie", price: 4500, temporarilyUnavailable: true },
        wisnia_slodka: { name: "Wiśnia", style: "Czerwone słodkie", price: 4300 },
        wisnia_polwytrawna: { name: "Wiśnia", style: "Czerwone półwytrawne", price: 4300 },
        sliwka: { name: "Śliwka", style: "Czerwone słodkie", price: 4300 },
        wieloowocowe: { name: "Wieloowocowe", style: "Czerwone słodkie", price: 4500 },
        jablko_slodkie: { name: "Jabłko", style: "Białe słodkie", price: 4000 }
    };
    const storageKey = "cydrowin.cart.v1";
    const maxQuantity = 999;
    const currency = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN" });
    const price = (grosze) => currency.format(grosze / 100);
    const bottleForms = { one: "butelka", few: "butelki", many: "butelek" };
    const plural = new Intl.PluralRules("pl-PL");
    let storageFailed = false;

    let catalogState = "ready";
    let offers = {};
    let checkoutConfig = null;
    for (const [id, wine] of Object.entries(wines)) {
        wine.slug = id.replaceAll("_", "-");
        if (!catalogUrl) {
            offers[id] = { price: wine.price, available: true, stock: null, volume: "0,75" };
        }
    }
    const checkout = window.createCheckout?.({ ordersUrl, wines, price, openCart, refreshCatalog, clearOrderedCart });

    function parseCatalog(data) {
        if (data?.currency !== "PLN" || !Array.isArray(data.products)) throw new Error("Invalid catalogue");
        const result = {};
        const decimal = (value) => typeof value === "string" && /^\d{1,3}([.,]\d{1,4})?$/.test(value)
            ? value.replace(".", ",") : "";
        for (const item of data.products) {
            const id = item?.sku;
            if (typeof id !== "string" || !Object.hasOwn(wines, id)) continue;
            const { price, available, stock, vintage, alcohol, volume } = item;
            // Ambiguous or malformed entries must never fall back to local prices or stock.
            if (Object.hasOwn(result, id) || typeof available !== "boolean"
                || !(price === null || (Number.isSafeInteger(price) && price >= 0))
                || !(stock === null || (Number.isSafeInteger(stock) && stock >= 0))) {
                result[id] = null;
                continue;
            }
            result[id] = {
                price, available, stock,
                vintage: typeof vintage === "string" && /^\d{4}$/.test(vintage) ? vintage : "",
                alcohol: decimal(alcohol),
                volume: decimal(volume)
            };
        }
        return result;
    }

    function limitFor(id) {
        const offer = offers[id];
        if (wines[id].temporarilyUnavailable || !offer?.available || offer.price === null) return 0;
        return Math.min(maxQuantity, offer.stock ?? maxQuantity);
    }

    function availability(id, quantity = 0) {
        if (wines[id].temporarilyUnavailable) return "chwilowo niedostępne";
        const offer = offers[id];
        if (catalogState === "loading") return "Sprawdzamy…";
        if (catalogState === "error") return "Brak danych. Odśwież stronę.";
        if (!offer) return "Produkt niedostępny";
        if (offer.price === null) return "Cena niedostępna";
        if (!offer.available || offer.stock === 0) return "Brak w magazynie";
        const limit = limitFor(id);
        if (quantity > limit) return `W magazynie ${limit} szt. Zmniejsz liczbę butelek w koszyku.`;
        if (quantity === limit) return `Osiągnięto limit (${limit} szt.)`;
        if (quantity && offer.stock !== null) return `możesz dodać jeszcze ${limit - quantity} szt.`;
        return offer.stock === null ? "w magazynie" : `w magazynie (${offer.stock} szt.)`;
    }

    function updateAvailability() {
        if (!form) return;
        const id = form.dataset.product;
        const quantity = cart[id] || 0;
        const remaining = Math.max(0, limitFor(id) - quantity);
        const status = document.querySelector("[data-availability]");
        status.textContent = availability(id, quantity);
        status.classList.toggle("unavailable", !remaining);
        number.max = remaining;
        for (const control of form.elements) control.disabled = !remaining;
    }

    function readCart() {
        let value;
        try {
            value = localStorage.getItem(storageKey);
        } catch {
            storageFailed = true;
            return {};
        }
        try {
            const saved = JSON.parse(value);
            if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
            return Object.fromEntries(Object.entries(saved).filter(([id, quantity]) =>
                Object.hasOwn(wines, id) && Number.isInteger(quantity) && quantity > 0 && quantity <= maxQuantity
            ));
        } catch {
            return {};
        }
    }

    let cart = readCart();
    const badge = document.createElement("span");
    badge.className = "cart-count";
    badge.setAttribute("aria-hidden", "true");
    basket.append(badge);

    const dialog = document.createElement("dialog");
    dialog.id = "cart-dialog";
    dialog.className = "cart";
    dialog.setAttribute("aria-labelledby", "cart-title");
    dialog.innerHTML = `
        <div class="cart-heading">
            <h2 id="cart-title" tabindex="-1" autofocus>Twój koszyk</h2>
            <button type="button" class="cart-close" aria-label="Zamknij koszyk">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
                    <path d="M5 5l14 14M19 5L5 19"/>
                </svg>
            </button>
        </div>
        <div class="cart-body">
            <ul class="cart-list" aria-label="Wina w koszyku"></ul>
            <div class="cart-empty">
                <div class="cart-empty-icon" aria-hidden="true"></div>
                <p>Koszyk jest pusty</p>
                <span>Wybierz wino i dodaj je do koszyka.</span>
            </div>
        </div>
        <div class="cart-summary">
            <p class="cart-warning" role="status" hidden>Nie udało się zapisać koszyka. Twój wybór jest dostępny tylko na tej stronie.</p>
            <div class="cart-filled">
                <div class="cart-total" role="status" aria-atomic="true">
                    <span>Razem <span class="cart-quantity"></span></span>
                    <strong></strong>
                </div>
                <p class="cart-notice"></p>
                <a class="cart-order" href="zamowienie.html" hidden>Przejdź do zamówienia</a>
            </div>
            <a class="cart-shop" href="sklep.html#wina"></a>
        </div>`;
    document.body.append(dialog);
    const list = dialog.querySelector(".cart-list");
    const empty = dialog.querySelector(".cart-empty");
    const shopLink = dialog.querySelector(".cart-shop");
    const orderLink = dialog.querySelector(".cart-order");
    const notice = dialog.querySelector(".cart-notice");
    const closeButton = dialog.querySelector(".cart-close");
    const total = dialog.querySelector(".cart-total strong");
    const warning = dialog.querySelector(".cart-warning");
    dialog.querySelector(".cart-empty-icon").append(basket.querySelector("svg").cloneNode(true));

    function updateSummary(items = cart) {
        let count = 0;
        let amount = 0;
        let complete = true;
        for (const [id, quantity] of Object.entries(items)) {
            count += quantity;
            if (quantity > limitFor(id)) complete = false;
            else amount += offers[id].price * quantity;
        }
        const bottles = `${count} ${bottleForms[plural.select(count)]}`;
        badge.hidden = count === 0;
        badge.textContent = count;
        basket.setAttribute("aria-label", count ? `Koszyk, ${bottles}` : "Koszyk, pusty");
        empty.hidden = count > 0;
        list.hidden = count === 0;
        dialog.querySelector(".cart-filled").hidden = count === 0;
        dialog.querySelector(".cart-quantity").textContent = `(${bottles})`;
        total.textContent = complete ? price(amount) : "—";
        shopLink.textContent = !count ? "Przejdź do sklepu" : storageFailed ? "Wróć do strony" : "Kontynuuj zakupy";
        warning.hidden = !storageFailed || !count;
        const canOrder = !!checkoutConfig && complete && !storageFailed && count > 0;
        orderLink.hidden = !canOrder;
        if (checkout) orderLink.textContent = checkout.completed() ? "Przejdź do zamówienia" : "Wróć do zamówienia";
        notice.hidden = storageFailed;
        notice.textContent = canOrder ? "Tryb testowy. Koszt dostawy sprawdzisz w zamówieniu."
            : catalogState === "loading" ? "Sprawdzamy dostępność win…"
            : catalogState === "error" ? "Nie udało się sprawdzić cen. Odśwież stronę."
            : !complete ? "Popraw zawartość koszyka, aby przejść dalej."
            : "Zamówienia online nie są jeszcze dostępne.";
        if (checkout && items === cart) {
            checkout.update({ cart, offers, amount, complete, catalogState, config: checkoutConfig, storageFailed });
        }
        number?.setCustomValidity("");
        updateAvailability();
    }

    function saveCart() {
        try {
            if (Object.keys(cart).length) localStorage.setItem(storageKey, JSON.stringify(cart));
            else localStorage.removeItem(storageKey);
            storageFailed = false;
        } catch {
            storageFailed = true;
        }
        updateSummary();
    }

    function clearOrderedCart(items) {
        // Never erase a different basket saved in another tab during the request.
        cart = readCart();
        if (!storageFailed && items.length === Object.keys(cart).length &&
            items.every(({ sku, quantity }) => cart[sku] === quantity)) {
            cart = {};
            saveCart();
        } else {
            updateSummary();
        }
        closeCart();
    }

    function renderItems() {
        list.replaceChildren();
        for (const [id, quantity] of Object.entries(cart)) {
            const wine = wines[id];
            const label = `${wine.name}, ${wine.style.toLowerCase()}`;
            const row = document.createElement("li");
            row.className = "cart-item";
            row.dataset.product = id;
            row.innerHTML = `
                <div class="cart-info">
                    <a href="${wine.slug}.html" class="cart-name" aria-label="${label}">
                        <span class="cart-photo"><img src="assets/${wine.slug}.png" alt=""></span>
                        ${wine.name}
                    </a>
                    <p class="cart-style"></p>
                    <p class="cart-unit"></p>
                    <p class="cart-stock" role="status" hidden></p>
                </div>
                <button type="button" class="cart-remove" data-action="remove" aria-label="Usuń z koszyka – ${label}" title="Usuń z koszyka">
                    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                        stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M3 6h18M9 6V3h6v3M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14M10 10v7m4-7v7"/>
                    </svg>
                </button>
                <div class="cart-line">
                    <div class="cart-stepper">
                        <button type="button" data-action="minus" aria-label="Zmniejsz liczbę butelek – ${label}">−</button>
                        <input type="number" inputmode="numeric" min="1" max="${maxQuantity}" step="1" required
                            aria-label="Liczba butelek – ${label}">
                        <button type="button" data-action="plus" aria-label="Zwiększ liczbę butelek – ${label}">+</button>
                    </div>
                    <strong></strong>
                </div>`;
            list.append(row);
            updateRow(row, quantity);
        }
    }

    function updateRow(row, quantity, editing = false) {
        const id = row.dataset.product;
        const offer = offers[id];
        const limit = limitFor(id);
        const input = row.querySelector("input");
        // Even when stock drops below the saved quantity, allow reductions and removal.
        input.max = Math.max(limit, cart[id]);
        if (!editing) input.value = quantity;
        row.querySelector('[data-action="minus"]').disabled = quantity === 1;
        row.querySelector('[data-action="plus"]').disabled = quantity >= limit;
        row.querySelector(".cart-style").textContent = wines[id].style + (offer?.volume ? ` · ${offer.volume}\u00a0l` : "");
        row.querySelector(".cart-unit").textContent = offer?.price != null ? `${price(offer.price)} / szt.` : "";
        const status = row.querySelector(".cart-stock");
        status.hidden = quantity < limit || (!catalogUrl && limit > 0);
        status.textContent = status.hidden ? "" : availability(id, quantity);
        row.querySelector("strong").textContent = quantity <= limit ? price(offer.price * quantity) : "—";
    }

    function changeQuantity(row, quantity) {
        const id = row.dataset.product;
        if (quantity < 1 || quantity > Math.max(limitFor(id), cart[id])) return;
        cart[id] = quantity;
        updateRow(row, quantity);
        saveCart();
    }

    list.addEventListener("click", (event) => {
        const button = event.target.closest("button");
        if (!button) return;
        const row = button.closest(".cart-item");
        const id = row.dataset.product;
        if (button.dataset.action === "remove") {
            const neighbor = row.nextElementSibling || row.previousElementSibling;
            delete cart[id];
            row.remove();
            saveCart();
            (neighbor?.querySelector(".cart-remove") || shopLink).focus();
        } else {
            changeQuantity(row, cart[id] + (button.dataset.action === "plus" ? 1 : -1));
            if (button.disabled) row.querySelector("input").focus({ preventScroll: true });
        }
    });

    list.addEventListener("input", (event) => {
        const input = event.target;
        const row = input.closest(".cart-item");
        const id = row.dataset.product;
        // Preview the total as the user types, but only save a complete, valid edit.
        const quantity = input.validity.valid ? input.valueAsNumber : cart[id];
        updateRow(row, quantity, true);
        updateSummary({ ...cart, [id]: quantity });
    });
    list.addEventListener("focusout", (event) => {
        const input = event.target;
        if (!input.matches("input")) return;
        const row = input.closest(".cart-item");
        const quantity = cart[row.dataset.product];
        if (input.validity.valid && input.valueAsNumber !== quantity) changeQuantity(row, input.valueAsNumber);
        else input.value = quantity;
    });
    list.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && event.target.matches("input")) event.target.blur();
    });

    function openCart() {
        renderItems();
        dialog.showModal();
        dialog.scrollTop = 0;
        dialog.querySelector(".cart-body").scrollTop = 0;
    }

    async function closeCart(destination) {
        if (!dialog.open || dialog.classList.contains("is-closing")) return;
        dialog.classList.add("is-closing");
        // Keep the modal and its backdrop visible until the slide finishes or is cancelled.
        const slide = dialog.getAnimations().find((animation) => animation.transitionProperty === "transform");
        if (slide) await slide.finished.catch(() => {});
        dialog.close();
        dialog.classList.remove("is-closing");
        if (destination) window.location.assign(destination);
    }

    basket.addEventListener("click", openCart);
    closeButton.addEventListener("click", () => closeCart());
    dialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        closeCart();
    });
    dialog.addEventListener("click", (event) => {
        if (event.target === dialog && event.clientX < dialog.getBoundingClientRect().left) closeCart();

        const link = event.target.closest("a");
        if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey
            || event.shiftKey || event.altKey || link.target || link.hasAttribute("download")) return;
        event.preventDefault();
        const stayHere = (link === shopLink && !warning.hidden)
            || (link === orderLink && checkout && !checkout.completed());
        closeCart(stayHere ? null : link.href);
    });

    function cardPrice(offer) {
        if (offer?.price == null) return "—";
        return offer.price % 100 ? price(offer.price) : `${(offer.price / 100).toLocaleString("pl-PL")} zł`;
    }

    function renderParameter(selector, value) {
        const field = document.querySelector(selector);
        field.textContent = value || "—";
        const row = field.closest(".product-parameter");
        if (row) row.hidden = !value;
    }

    function renderCatalog() {
        for (const [id, wine] of Object.entries(wines)) {
            document.querySelectorAll(`a[href="${wine.slug}.html"] .product-price`).forEach((el) => {
                el.classList.toggle("unavailable", !limitFor(id));
                el.textContent = limitFor(id) ? cardPrice(offers[id]) : availability(id);
            });
        }
        if (form) {
            const offer = offers[form.dataset.product];
            document.querySelector(".product-parameters .price span").textContent = cardPrice(offer);
            if (catalogUrl) {
                renderParameter("[data-volume]", offer?.volume && `${offer.volume} l`);
                renderParameter("[data-alcohol]", offer?.alcohol && `${offer.alcohol}%`);
                renderParameter("[data-vintage]", offer?.vintage);
            }
        }
        updateSummary();
        if (dialog.open) {
            for (const row of list.children) updateRow(row, cart[row.dataset.product]);
        }
        if (catalogUrl) document.documentElement.dataset.catalogState = catalogState;
    }

    async function refreshCatalog() {
        if (!catalogUrl || catalogState === "loading") return;
        // Discard the previous quote without discarding the customer's selection.
        catalogState = "loading";
        offers = {};
        checkoutConfig = null;
        renderCatalog();
        const request = new AbortController();
        const timeout = setTimeout(() => request.abort(), 10000);
        try {
            const response = await fetch(catalogUrl, { mode: "same-origin", cache: "no-store", signal: request.signal });
            if (!response.ok) throw new Error("Catalogue unavailable");
            const data = await response.json();
            offers = parseCatalog(data);
            if (ordersUrl && Number.isSafeInteger(data.checkout?.freeShipping) && data.checkout.freeShipping > 0 &&
                ["pickup", "inpost", "dhl", "locker"].every((key) => {
                    const rate = data.checkout.delivery?.[key];
                    return typeof rate?.label === "string" && [rate.online, rate.cod].every(
                        (cost) => Number.isSafeInteger(cost) && cost >= 0);
                })) {
                checkoutConfig = data.checkout;
            }
            catalogState = "ready";
        } catch {
            catalogState = "error";
        } finally {
            clearTimeout(timeout);
        }
        renderCatalog();
    }

    if (form && number) {
        const id = form.dataset.product;
        number.max = maxQuantity;
        function step(delta) {
            number.setCustomValidity("");
            const next = number.validity.valid || number.validity.rangeOverflow ? number.valueAsNumber + delta : 1;
            number.value = Math.max(1, Math.min(next, Number(number.max)));
        }
        form.querySelector(".decrement").addEventListener("click", () => step(-1));
        form.querySelector(".increment").addEventListener("click", () => step(1));
        number.addEventListener("input", () => number.setCustomValidity(""));
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            if (number.disabled || !number.validity.valid) return;
            const quantity = (cart[id] || 0) + number.valueAsNumber;
            if (quantity > limitFor(id)) {
                number.setCustomValidity(`W koszyku może być najwyżej ${limitFor(id)} butelek tego wina.`);
                number.reportValidity();
                return;
            }
            // Show the wine just added at the top even if the cart already contained it.
            delete cart[id];
            cart = { [id]: quantity, ...cart };
            saveCart();
            number.value = 1;
            openCart();
        });
    }

    function refreshCart() {
        if (storageFailed) return;
        cart = readCart();
        updateSummary();
        if (dialog.open) renderItems();
    }
    window.addEventListener("storage", (event) => {
        if (event.key === storageKey || event.key === null) refreshCart();
    });
    window.addEventListener("pageshow", (event) => {
        if (event.persisted) {
            refreshCart();
            refreshCatalog();
        }
    });
    if (catalogUrl) {
        document.addEventListener("visibilitychange", () => {
            if (!document.hidden) refreshCatalog();
        });
        refreshCatalog();
    } else {
        renderCatalog();
    }
})();
