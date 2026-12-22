(() => {
    const storageKey = "cydrowin.cookie-preferences";
    const version = 1;
    const retention = 180 * 24 * 60 * 60 * 1000;
    const root = document.documentElement;
    let storageFailed = false;

    function readPreferences() {
        let value;
        try {
            value = window.localStorage.getItem(storageKey);
        } catch {
            storageFailed = true;
            return undefined;
        }
        if (!value) return null;

        try {
            const saved = JSON.parse(value);
            const now = Date.now();
            if (saved && saved.version === version && typeof saved.maps === "boolean"
                && Number.isFinite(saved.savedAt) && saved.savedAt <= now
                && saved.expiresAt === saved.savedAt + retention && saved.expiresAt > now) {
                return saved;
            }
        } catch {
            // Invalid or outdated preferences never enable optional services.
        }
        try {
            window.localStorage.removeItem(storageKey);
        } catch {
            storageFailed = true;
        }
        return null;
    }

    let preferences = readPreferences() || null;
    const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960" aria-hidden="true" focusable="false"><path fill="currentColor" d="M480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-75 29-147t81-128.5q52-56.5 125-91T475-881q21 0 43 2t45 7q-9 45 6 85t45 66.5q30 26.5 71.5 36.5t85.5-5q-26 59 7.5 113t99.5 56q1 11 1.5 20.5t.5 20.5q0 82-31.5 154.5t-85.5 127q-54 54.5-127 86T480-80Zm-60-480q25 0 42.5-17.5T480-620q0-25-17.5-42.5T420-680q-25 0-42.5 17.5T360-620q0 25 17.5 42.5T420-560Zm-80 200q25 0 42.5-17.5T400-420q0-25-17.5-42.5T340-480q-25 0-42.5 17.5T280-420q0 25 17.5 42.5T340-360Zm260 40q17 0 28.5-11.5T640-360q0-17-11.5-28.5T600-400q-17 0-28.5 11.5T560-360q0 17 11.5 28.5T600-320ZM480-160q122 0 216.5-84T800-458q-50-22-78.5-60T683-603q-77-11-132-66t-68-132q-80-2-140.5 29t-101 79.5Q201-644 180.5-587T160-480q0 133 93.5 226.5T480-160Zm0-324Z"/></svg>`;

    const launcher = document.createElement("button");
    launcher.type = "button";
    launcher.className = "cookie-launcher";
    launcher.setAttribute("data-cookie-open", "");
    launcher.setAttribute("aria-label", "Ustawienia plików cookie");
    launcher.setAttribute("aria-haspopup", "dialog");
    launcher.setAttribute("aria-controls", "cookie-settings");
    launcher.title = "Ustawienia plików cookie";
    launcher.innerHTML = icon;
    document.body.appendChild(launcher);

    // The age dialog makes the rest of the page inert, so it needs its own launcher.
    const ageGate = document.getElementById("age-gate");
    if (ageGate) ageGate.appendChild(launcher.cloneNode(true));

    const banner = document.createElement("section");
    banner.className = "cookie-banner";
    banner.hidden = true;
    banner.setAttribute("aria-label", "Informacja o\u00a0plikach cookie");
    banner.innerHTML = `
        <div class="cookie-banner__copy">
            <h2>Twoja prywatność ma znaczenie</h2>
            <p>Zapamiętujemy potwierdzenie wieku, zawartość koszyka i&nbsp;Twój wybór ustawień. Opcjonalna mapa Google może korzystać z&nbsp;plików cookie i&nbsp;zostanie wczytana tylko za Twoją zgodą. Ustawienia zmienisz w&nbsp;każdej chwili przyciskiem z&nbsp;ciasteczkiem.</p>
        </div>
        <div class="cookie-actions">
            <button type="button" class="cookie-button" data-cookie-accept>Akceptuj wszystkie</button>
            <button type="button" class="cookie-button" data-cookie-reject>Tylko niezbędne</button>
            <button type="button" class="cookie-button cookie-button--secondary" data-cookie-open>Ustawienia</button>
        </div>`;
    document.body.appendChild(banner);

    const settings = document.createElement("dialog");
    settings.className = "cookie-settings";
    settings.id = "cookie-settings";
    settings.setAttribute("aria-labelledby", "cookie-settings-title");
    settings.setAttribute("aria-describedby", "cookie-settings-intro");
    settings.innerHTML = `
        <div class="cookie-eyebrow">
            <p class="cookie-eyebrow-text">Cydrowin · Twoja prywatność</p>
            <button type="button" class="cookie-settings__close" aria-label="Zamknij ustawienia plików cookie">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
                    <path d="M5 5l14 14M19 5L5 19"/>
                </svg>
            </button>
        </div>
        <div class="cookie-settings__header">
            <h2 id="cookie-settings-title" tabindex="-1">Pliki cookie i&nbsp;prywatność</h2>
        </div>
        <p class="cookie-settings__intro" id="cookie-settings-intro">Ty decydujesz, czy włączyć dodatkowe funkcje. Z&nbsp;całej strony możesz korzystać także bez zgody na mapę Google.</p>
        <section class="cookie-category" aria-labelledby="cookie-necessary-title">
            <div class="cookie-category__heading">
                <h3 id="cookie-necessary-title">Niezbędne</h3>
                <span class="cookie-category__badge">Zawsze aktywne</span>
            </div>
            <p class="cookie-category__description">Przeglądarka zapamiętuje potwierdzenie pełnoletności na czas wizyty w&nbsp;tej karcie, a&nbsp;ustawienia prywatności przez 180 dni. Wybrane wina i&nbsp;liczbę butelek przechowuje do usunięcia ich z&nbsp;koszyka lub wyczyszczenia danych strony. Te informacje nie służą do reklam ani śledzenia.</p>
        </section>
        <section class="cookie-category" aria-labelledby="cookie-maps-title">
            <div class="cookie-category__heading">
                <h3 id="cookie-maps-title">Mapy Google</h3>
                <label class="cookie-toggle" for="cookie-maps">
                    <input type="checkbox" id="cookie-maps" aria-labelledby="cookie-maps-title" aria-describedby="cookie-maps-description">
                </label>
            </div>
            <p class="cookie-category__description" id="cookie-maps-description">Po włączeniu wyświetlimy mapę dojazdu w&nbsp;sekcji Kontakt. Google otrzyma m.in. Twój adres IP i&nbsp;może korzystać z&nbsp;własnych plików cookie. <a href="https://policies.google.com/privacy?hl=pl" target="_blank" rel="noopener noreferrer">Polityka prywatności Google (otwiera nową kartę)</a>.</p>
        </section>
        <details class="cookie-details">
            <summary>Więcej o&nbsp;zapamiętywaniu ustawień</summary>
            <div class="cookie-details__content">
                <p>W&nbsp;tej wersji strony nie używamy narzędzi analitycznych ani reklamowych. Czcionki i&nbsp;zdjęcia są udostępniane z&nbsp;serwera strony. Wybór ustawień przechowujemy lokalnie w&nbsp;Twojej przeglądarce przez 180 dni; po tym czasie zapytamy ponownie.</p>
                <p>Wyłączenie mapy zatrzyma jej dalsze wczytywanie. Nie usuwa to danych wcześniej przekazanych Google ani plików zapisanych przez tę usługę — możesz usunąć je w&nbsp;ustawieniach przeglądarki.</p>
            </div>
        </details>
        <p class="cookie-storage-warning" hidden>Przeglądarka nie pozwala zapamiętać ustawień. Twój wybór będzie działał na tej stronie; przy kolejnym wejściu możemy zapytać ponownie.</p>
        <div class="cookie-actions">
            <button type="button" class="cookie-button" data-cookie-accept>Akceptuj wszystkie</button>
            <button type="button" class="cookie-button" data-cookie-reject>Tylko niezbędne</button>
            <button type="button" class="cookie-button cookie-button--secondary" data-cookie-save>Zapisz ustawienia</button>
        </div>`;
    document.body.appendChild(settings);

    const status = document.createElement("div");
    status.className = "cookie-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.hidden = true;
    document.body.appendChild(status);
    const mapsToggle = settings.querySelector("#cookie-maps");
    const warning = settings.querySelector(".cookie-storage-warning");
    let previousFocus = null;
    let statusTimeout;
    let statusAnimation = null;

    const details = settings.querySelector(".cookie-details");
    const detailsContent = details.querySelector(".cookie-details__content");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let detailsExpanded = details.open;
    let detailsAnimation = null;

    function finishDetailsAnimation() {
        details.open = detailsExpanded;
        if (detailsAnimation) {
            detailsAnimation.onfinish = null;
            detailsAnimation.cancel();
            detailsAnimation = null;
        }
    }

    details.querySelector("summary").addEventListener("click", (event) => {
        event.preventDefault();
        // Measure the current frame before interrupting an animation on a rapid click.
        const startHeight = details.open ? detailsContent.getBoundingClientRect().height : 0;
        detailsExpanded = !detailsExpanded;
        finishDetailsAnimation();
        if (reducedMotion.matches || typeof detailsContent.animate !== "function") return;

        // Keep native details open while its content is animating in either direction.
        details.open = true;
        detailsAnimation = detailsContent.animate([
            { height: `${startHeight}px` },
            { height: `${detailsExpanded ? detailsContent.scrollHeight : 0}px` }
        ], { duration: 280, easing: "ease-in-out", fill: "forwards" });
        detailsAnimation.onfinish = finishDetailsAnimation;
    });

    // Return to intrinsic height when the available width or motion preference changes.
    window.addEventListener("resize", finishDetailsAnimation);
    reducedMotion.addEventListener("change", finishDetailsAnimation);
    reducedMotion.addEventListener("change", () => {
        if (reducedMotion.matches && statusAnimation) hideStatus();
    });

    function hideStatus() {
        status.hidden = true;
        if (statusAnimation) {
            statusAnimation.onfinish = null;
            statusAnimation.cancel();
            statusAnimation = null;
        }
    }

    function fadeStatus() {
        if (reducedMotion.matches || typeof status.animate !== "function") {
            hideStatus();
            return;
        }
        statusAnimation = status.animate([
            { opacity: 1 },
            { opacity: 0 }
        ], { duration: 350, easing: "ease-out", fill: "forwards" });
        statusAnimation.onfinish = hideStatus;
    }

    function ageConfirmed() {
        return !root.classList.contains("age-check-required");
    }

    function applyPreferences() {
        const mapsAllowed = ageConfirmed() && preferences?.maps === true;
        document.querySelectorAll("iframe[data-cookie-src]").forEach((frame) => {
            const placeholder = frame.parentElement.querySelector(".cookie-map-placeholder");
            if (mapsAllowed) {
                if (!frame.hasAttribute("src")) frame.src = frame.dataset.cookieSrc;
            } else {
                frame.removeAttribute("src");
            }
            frame.hidden = !mapsAllowed;
            if (placeholder) placeholder.hidden = mapsAllowed;
        });
        banner.hidden = !ageConfirmed() || preferences !== null || settings.open;
        warning.hidden = !storageFailed;
    }

    function closeSettings() {
        finishDetailsAnimation();
        if (settings.open) settings.close();
        root.classList.remove("cookie-settings-open");
        applyPreferences();
        if (previousFocus?.isConnected && previousFocus.getClientRects().length) {
            previousFocus.focus({ preventScroll: true });
        } else if (ageConfirmed()) {
            launcher.focus({ preventScroll: true });
        }
    }

    function openSettings(trigger) {
        if (settings.open) return;
        previousFocus = trigger;
        mapsToggle.checked = preferences?.maps === true;
        settings.showModal();
        root.classList.add("cookie-settings-open");
        applyPreferences();
        settings.querySelector("h2").focus({ preventScroll: true });
    }

    function savePreferences(maps) {
        const now = Date.now();
        preferences = { version, maps, savedAt: now, expiresAt: now + retention };
        try {
            window.localStorage.setItem(storageKey, JSON.stringify(preferences));
            storageFailed = false;
        } catch {
            storageFailed = true;
        }
        closeSettings();
        window.clearTimeout(statusTimeout);
        hideStatus();
        status.textContent = storageFailed
            ? "Ustawienia działają na tej stronie. Przeglądarka nie pozwoliła ich zapamiętać na kolejną wizytę."
            : "Zapisano ustawienia prywatności. Możesz je zmienić przyciskiem z\u00a0ciasteczkiem.";
        status.hidden = false;
        statusTimeout = window.setTimeout(fadeStatus, storageFailed ? 6000 : 3000);
    }

    document.addEventListener("click", (event) => {
        const trigger = event.target.closest("[data-cookie-open]");
        if (trigger) openSettings(trigger);
        if (event.target.closest("[data-cookie-accept]")) savePreferences(true);
        if (event.target.closest("[data-cookie-reject]")) savePreferences(false);
        if (event.target.closest("[data-cookie-save]")) savePreferences(mapsToggle.checked);
    });
    settings.querySelector(".cookie-settings__close").addEventListener("click", closeSettings);
    settings.addEventListener("cancel", (event) => {
        event.preventDefault();
        closeSettings();
    });
    settings.addEventListener("keydown", (event) => {
        // Do not let Escape also close the page's mobile navigation behind this modal.
        if (event.key === "Escape") event.stopPropagation();
    });

    document.querySelectorAll(".cookie-map-placeholder [data-cookie-open]").forEach((button) => {
        button.hidden = false;
    });

    function refreshPreferences() {
        const stored = readPreferences();
        if (stored !== undefined) preferences = stored;
        if (settings.open) mapsToggle.checked = preferences?.maps === true;
        applyPreferences();
    }
    window.addEventListener("storage", (event) => {
        if (event.key === storageKey || event.key === null) refreshPreferences();
    });
    window.addEventListener("pageshow", (event) => {
        if (event.persisted) refreshPreferences();
    });
    new MutationObserver(applyPreferences).observe(root, { attributes: true, attributeFilter: ["class"] });
    applyPreferences();
})();
