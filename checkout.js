// Loaded before cart.js only on zamowienie.html. The cart owns the catalogue and storage.
function createCheckout({ ordersUrl, wines, price, openCart, refreshCatalog, clearOrderedCart }) {
    const form = document.getElementById("checkout-form");
    const state = document.getElementById("checkout-state");
    const retry = state.querySelector("button");
    const success = document.getElementById("checkout-success");
    const submit = form.querySelector(".checkout-submit");
    const error = document.getElementById("checkout-error");
    const fields = form.elements;
    const deliveryRates = [...form.querySelectorAll("input[name=delivery]")];
    const sandbox = ordersUrl ? setupSandbox(ordersUrl, success, state) : null;
    let basket;
    let quote;
    let pending = false;
    let lastAttempt;

    retry.addEventListener("click", refreshCatalog);
    document.getElementById("checkout-edit").addEventListener("click", openCart);
    document.getElementById("checkout-example").addEventListener("click", () => {
        const example = {
            firstName: "Jan", lastName: "Testowy", email: "test@example.invalid", phone: "000 000 000",
            address: "Przykładowa 1", postcode: "00-000", city: "Testowo", locker: "TEST01"
        };
        for (const [name, value] of Object.entries(example)) {
            if (fields[name].value.trim()) continue;
            fields[name].value = value;
            fields[name].dispatchEvent(new Event("input", { bubbles: true }));
        }
    });

    function showState(message, canRetry = false) {
        state.querySelector("p").textContent = message;
        state.querySelector("a").hidden = false;
        retry.hidden = !canRetry;
        state.hidden = false;
        form.hidden = true;
    }

    function showError(message) {
        error.hidden = false;
        error.textContent = message;
    }

    function renderItems(items) {
        const list = document.getElementById("checkout-items");
        list.replaceChildren();
        for (const { sku, quantity, price: unit } of items) {
            const wine = wines[sku];
            const row = document.createElement("li");
            row.className = "checkout-item";
            row.innerHTML = '<img alt=""><div><b></b><small></small><small class="unit"></small></div><strong></strong>';
            row.querySelector("img").src = `assets/${wine.slug}.png`;
            row.querySelector("b").textContent = wine.name;
            const volume = basket.offers[sku]?.volume;
            row.querySelector("small").textContent = wine.style + (volume ? " · " + volume + " l" : "");
            row.querySelector(".unit").textContent = `${quantity} × ${unit == null ? "—" : price(unit)}`;
            row.querySelector("strong").textContent = unit == null ? "—" : price(unit * quantity);
            list.append(row);
        }
    }

    function toggleFields(id, enabled) {
        const group = document.getElementById(id);
        group.hidden = !enabled;
        group.querySelectorAll("input").forEach((input) => { input.disabled = !enabled; });
    }

    function recalculate() {
        const delivery = fields.delivery.value;
        const payment = fields.payment.value;
        toggleFields("courier-fields", delivery === "inpost" || delivery === "dhl");
        toggleFields("locker-fields", delivery === "locker");
        if (!basket.config) return;
        const { amount, config, complete, offers, cart } = basket;
        const free = amount >= config.freeShipping;
        const cost = (key) => free ? 0 : config.delivery[key][payment];
        const shippingCost = cost(delivery);
        const total = amount + shippingCost;
        for (const radio of deliveryRates) {
            const label = radio.closest("label");
            label.querySelector("span").textContent = config.delivery[radio.value].label;
            label.querySelector("strong").textContent = complete ? price(cost(radio.value)) : "—";
        }
        document.getElementById("payment-note").textContent = free && complete
            ? `Od ${price(config.freeShipping)} dostawa jest bezpłatna.`
            : "Przy płatności za pobraniem koszt przesyłki może być wyższy.";
        document.getElementById("subtotal").textContent = complete ? price(amount) : "—";
        document.getElementById("shipping-label").textContent = config.delivery[delivery].label;
        document.getElementById("shipping-cost").textContent = complete ? price(shippingCost) : "—";
        document.getElementById("order-total").textContent = complete ? price(total) : "—";
        const items = Object.entries(cart).map(([sku, quantity]) => ({ sku, quantity, price: offers[sku]?.price }));
        quote = complete ? { items, delivery, payment, shippingCost, total } : null;
        submit.disabled = pending || !quote;
        return items;
    }

    function update(snapshot) {
        basket = snapshot;
        if (pending || !success.hidden || sandbox?.returning) return;
        const { cart, catalogState, complete, config, storageFailed } = basket;
        submit.disabled = true;
        quote = null;
        if (!ordersUrl) return showState("Zamówienia testowe są dostępne tylko w lokalnym sklepie WooCommerce.");
        if (storageFailed) return showState("Nie można odczytać koszyka. Zezwól przeglądarce na zapis danych strony.");
        if (!Object.keys(cart).length) return showState("Twój koszyk jest pusty. Wybierz wino w sklepie.");
        if (catalogState === "loading") {
            retry.hidden = true;
            state.querySelector("p").textContent = "Sprawdzamy zawartość koszyka…";
            return;
        }
        if (!config) return showState("Nie udało się pobrać cen i opcji dostawy.", true);

        state.hidden = true;
        form.hidden = false;
        renderItems(recalculate());
        if (!complete) {
            delete error.dataset.fromServer;
            showError("Nie wszystkie wina są dostępne w wybranej ilości. Edytuj koszyk, aby przejść dalej.");
        } else if (error.dataset.fromServer !== "true") {
            error.hidden = true;
        }
    }

    form.addEventListener("change", (event) => {
        if (event.target.type === "radio") recalculate();
    });
    form.addEventListener("input", (event) => {
        event.target.setCustomValidity("");
        if (quote) error.hidden = true;
        delete error.dataset.fromServer;
    });

    function readCustomer() {
        const customer = {};
        for (const input of form.querySelectorAll(".checkout-fields input:enabled")) {
            const value = input.value.trim().replace(/\s+/g, " ");
            if (!value) input.setCustomValidity("Uzupełnij to pole.");
            else if (input === fields.phone && !/^(?:\+48)?[0-9]{9}$/.test(value.replace(/[ -]/g, ""))) {
                input.setCustomValidity("Wpisz 9 cyfr, opcjonalnie z prefiksem +48.");
            }
            customer[input.name] = value;
        }
        return customer;
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (pending || !quote) return;
        const customer = readCustomer();
        if (!form.reportValidity()) return;

        // Keep a retry key for the same payload in memory only. Never persist contact details.
        const order = { ...quote, customer, adult: fields.adult.checked, terms: fields.terms.checked };
        const deliveryLabel = basket.config.delivery[order.delivery].label;
        const payload = JSON.stringify(order);
        if (lastAttempt?.payload !== payload) lastAttempt = { payload, requestId: crypto.randomUUID() };
        pending = true;
        error.hidden = true;
        form.inert = true;
        submit.disabled = true;
        submit.textContent = "Zapisujemy zamówienie…";
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 30000);
        try {
            const response = await fetch(ordersUrl, {
                method: "POST",
                mode: "same-origin",
                credentials: "omit",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...order, requestId: lastAttempt.requestId }),
                signal: controller.signal
            });
            const result = await response.json();
            if (!response.ok) {
                showError(result.message || "Sprawdź dane i spróbuj ponownie.");
                if (response.status === 409) await refreshCatalog();
                return;
            }
            if (!result.number || result.total !== order.total) throw new Error("Missing order confirmation");

            lastAttempt = null;
            success.querySelector("h2 span").textContent = result.number;
            document.getElementById("checkout-receipt").textContent =
                `${deliveryLabel} · ${order.payment === "cod" ? "Przy odbiorze" : "PayU Sandbox"} · ${price(result.total)}`;
            form.reset();
            form.hidden = true;
            success.hidden = false;
            if (order.payment === "online" && result.payment) {
                sandbox.offer(result, document.getElementById("checkout-receipt").textContent);
            }
            clearOrderedCart(order.items);
            success.querySelector("h2").focus();
        } catch {
            showError("Nie otrzymaliśmy potwierdzenia. Spróbuj ponownie z tymi samymi danymi, aby sprawdzić zapis.");
        } finally {
            clearTimeout(timeout);
            form.inert = false;
            pending = false;
            submit.textContent = "Złóż zamówienie testowe";
            if (success.hidden) {
                error.dataset.fromServer = "true";
                update(basket);
                error.focus();
            }
        }
    });

    return { update, completed: () => !success.hidden || sandbox?.returning };
}
