(() => {
    const storageKey = "cydrowin.age-decision";
    const root = document.documentElement;

    function readDecision() {
        try {
            return window.sessionStorage.getItem(storageKey);
        } catch {
            // A blocked browser store must not prevent confirmation on this page.
            return undefined;
        }
    }

    let decision = readDecision();
    // Runs in the head so a confirmed visitor does not see the gate between pages.
    root.classList.toggle("age-check-required", decision !== "accepted");
    // Hide the static fallback until the dialog is ready for interaction.
    root.classList.add("age-check-pending");

    document.addEventListener("DOMContentLoaded", () => {
        const gate = document.getElementById("age-gate");
        const title = document.getElementById("age-gate-title");
        const description = document.getElementById("age-gate-description");
        const actions = gate.querySelector(".age-gate__actions");
        const exit = gate.querySelector(".age-gate__exit");
        const note = gate.querySelector(".age-gate__note");

        function renderGate() {
            const accepted = decision === "accepted";
            root.classList.toggle("age-check-required", !accepted);

            if (accepted) {
                gate.close();
                return;
            }

            const denied = decision === "denied";
            title.textContent = denied ? "Do zobaczenia w\u00a0przyszłości" : "Czy masz ukończone 18 lat?";
            description.textContent = denied
                ? "Treści na tej stronie są przeznaczone wyłącznie dla osób pełnoletnich. Nie możesz teraz przejść dalej."
                : "Na naszej stronie prezentujemy napoje alkoholowe. Zapraszamy wyłącznie osoby pełnoletnie.";
            actions.hidden = denied;
            exit.hidden = !denied;
            note.hidden = denied;

            if (!gate.matches(":modal")) {
                gate.close();
                gate.showModal();
            }
            title.focus({ preventScroll: true });
        }

        function saveDecision(value) {
            decision = value;
            try {
                window.sessionStorage.setItem(storageKey, value);
            } catch {
                // Keep the choice in memory; another page will ask again.
            }
            renderGate();
        }

        gate.querySelector(".age-gate__unavailable").hidden = true;
        gate.addEventListener("cancel", (event) => event.preventDefault());

        gate.querySelector("[data-age-accept]").addEventListener("click", () => {
            saveDecision("accepted");
            const main = document.querySelector("main");
            if (main) {
                const hadTabIndex = main.hasAttribute("tabindex");
                if (!hadTabIndex) main.setAttribute("tabindex", "-1");
                main.focus({ preventScroll: true });
                if (!hadTabIndex) {
                    main.addEventListener("blur", () => main.removeAttribute("tabindex"), { once: true });
                }
            }
        });

        gate.querySelector("[data-age-deny]").addEventListener("click", () => saveDecision("denied"));
        exit.addEventListener("click", () => window.location.replace("about:blank"));

        // Recheck pages restored by Back/Forward after a decision on another page.
        window.addEventListener("pageshow", (event) => {
            if (!event.persisted) return;
            const saved = readDecision();
            if (saved !== undefined) decision = saved;
            renderGate();
        });

        root.classList.remove("age-check-pending");
        renderGate();
    }, { once: true });
})();
