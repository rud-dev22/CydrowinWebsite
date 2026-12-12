// Only the order-specific ticket and receipt stay in this tab across the PayU redirect.
function setupSandbox(ordersUrl, receipt, state) {
    const url = new URL(ordersUrl, location.href);
    url.searchParams.set("rest_route", "/cydrowin/v1/payu");
    const key = "cydrowin.sandbox.v1";
    const panel = document.getElementById("sandbox");
    const start = document.getElementById("sandbox-start");
    const check = document.getElementById("sandbox-check");
    const status = document.getElementById("sandbox-status");
    const help = document.getElementById("sandbox-help");
    const descriptions = {
        NOT_STARTED: "Możesz teraz przetestować płatność. Do PayU przekażemy kwotę i losowy identyfikator, bez danych z formularza.",
        NEW: "Płatność testowa czeka na dokończenie.",
        PENDING: "PayU przetwarza płatność. Sprawdź jej status za chwilę.",
        WAITING_FOR_CONFIRMATION: "PayU czeka na potwierdzenie odbioru płatności.",
        CANCELED: "Płatność testowa została anulowana. Możesz spróbować ponownie.",
        COMPLETED: "PayU potwierdziło płatność testową."
    };
    let order;
    let busy = false;
    let recheck;

    function render(paymentStatus) {
        status.textContent = descriptions[paymentStatus];
        start.hidden = !["NOT_STARTED", "NEW", "PENDING", "CANCELED"].includes(paymentStatus);
        help.hidden = start.hidden;
        start.textContent = ["NEW", "PENDING"].includes(paymentStatus) ? "Dokończ w PayU Sandbox"
            : paymentStatus === "CANCELED" ? "Ponów płatność testową" : "Przejdź do PayU Sandbox";
        check.hidden = !["NEW", "PENDING", "WAITING_FOR_CONFIRMATION"].includes(paymentStatus);
    }

    async function request(action, retryPending = true) {
        if (busy) return;
        clearTimeout(recheck);
        busy = true;
        start.disabled = check.disabled = true;
        status.textContent = action === "start" ? "Łączymy z PayU Sandbox…" : "Sprawdzamy status w PayU…";
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 30000);
        try {
            const response = await fetch(url, {
                method: "POST",
                mode: "same-origin",
                credentials: "omit",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...order.ticket, action }),
                signal: controller.signal
            });
            const result = await response.json();
            if (!response.ok || result.number !== order.number || result.total !== order.total
                || !Object.hasOwn(descriptions, result.status)) {
                throw new Error("Unconfirmed payment");
            }
            render(result.status);
            // The simulator may return to the shop just before PayU posts the final result.
            if (action === "status" && result.status === "PENDING" && retryPending) {
                start.hidden = help.hidden = true;
                recheck = setTimeout(() => request("status", false), 3500);
            }
            if (action === "start" && ["NEW", "PENDING"].includes(result.status)) {
                const redirect = new URL(result.redirect);
                if (!["https://merch-prod.snd.payu.com", "https://secure.snd.payu.com"].includes(redirect.origin)
                    || redirect.pathname !== "/pay/") throw new Error("Unexpected payment URL");
                location.assign(redirect.href);
            }
        } catch {
            start.hidden = help.hidden = true;
            check.hidden = false;
            status.textContent = "Nie udało się potwierdzić statusu. Zamówienie jest zapisane. Sprawdź ponownie za chwilę.";
        } finally {
            clearTimeout(timeout);
            start.disabled = check.disabled = false;
            busy = false;
        }
    }

    start.addEventListener("click", () => request("start"));
    check.addEventListener("click", () => request("status"));
    window.addEventListener("pageshow", (event) => {
        if (event.persisted && order) request("status");
    });

    // A return URL is never proof of payment. Restore the ticket and ask the local server.
    if (new URLSearchParams(location.search).has("payu")) {
        try {
            const saved = JSON.parse(sessionStorage.getItem(key));
            if (!saved?.ticket?.token || !Number.isSafeInteger(saved.ticket.id)) throw new Error("No ticket");
            order = saved;
            receipt.querySelector("h2 span").textContent = order.number;
            document.getElementById("checkout-receipt").textContent = order.summary;
            state.hidden = true;
            receipt.hidden = panel.hidden = false;
            start.hidden = help.hidden = true;
            request("status");
        } catch {
            state.querySelector("p").textContent = "Brak danych powrotu z PayU w tej karcie. Sprawdź zamówienie w panelu WooCommerce.";
            state.querySelector("a").hidden = false;
        }
    }

    return {
        returning: new URLSearchParams(location.search).has("payu"),
        offer(result, summary) {
            order = { ticket: result.payment, number: result.number, total: result.total, summary };
            panel.hidden = false;
            try {
                sessionStorage.setItem(key, JSON.stringify(order));
                history.replaceState(null, "", "?payu=test");
                render("NOT_STARTED");
            } catch {
                start.hidden = help.hidden = true;
                status.textContent = "Test PayU wymaga dostępu do pamięci sesji w przeglądarce.";
            }
        }
    };
}
