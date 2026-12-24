const METRIKA_ID = 115251973;
const TALLY_FORM_ID = "2jkYLM";
const TALLY_LINK_SELECTOR = 'a[href*="tally.so/r/' + TALLY_FORM_ID + '"]';

export function reachGoal(goal, params) {
  if (typeof window.ym === "function") {
    window.ym(METRIKA_ID, "reachGoal", goal, params);
  }
}

function pageUtmParams() {
  return Object.fromEntries(
    Array.from(new URLSearchParams(location.search)).filter(([key]) => key.startsWith("utm_"))
  );
}

function openTallyPopup(event) {
  const link = event.target.closest(TALLY_LINK_SELECTOR);
  if (!link) {
    return;
  }

  // Page UTM tags plus every query param of the link (source, plan, mode) become Tally hidden fields.
  const hiddenFields = { ...pageUtmParams(), ...Object.fromEntries(new URL(link.href).searchParams) };

  reachGoal("tally_open", hiddenFields);
  if (hiddenFields.plan) {
    reachGoal("plan_" + hiddenFields.plan);
  }

  if (!window.Tally || typeof window.Tally.openPopup !== "function") {
    return;
  }

  event.preventDefault();

  window.Tally.openPopup(TALLY_FORM_ID, {
    layout: "modal",
    width: 700,
    hiddenFields: hiddenFields,
    onSubmit: function () {
      reachGoal("form_submitted", hiddenFields);
    }
  });
}

document.addEventListener("click", openTallyPopup);

function initMobileNav() {
  const header = document.querySelector("header");
  const toggle = header.querySelector(".nav-toggle");
  const nav = document.getElementById("site-nav");

  const isOpen = () => toggle.getAttribute("aria-expanded") === "true";
  const setOpen = (open) => toggle.setAttribute("aria-expanded", String(open));

  toggle.addEventListener("click", () => setOpen(!isOpen()));

  nav.addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      setOpen(false);
    }
  });

  document.addEventListener("click", (event) => {
    if (!header.contains(event.target)) {
      setOpen(false);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isOpen()) {
      setOpen(false);
      toggle.focus();
    }
  });

  // Tabbing past the header must not leave the open menu covering the focused element.
  header.addEventListener("focusout", (event) => {
    if (event.relatedTarget && !header.contains(event.relatedTarget)) {
      setOpen(false);
    }
  });

  // On wide screens the toggle is hidden, so the menu must not stay open behind it.
  window.matchMedia("(max-width: 860px)").addEventListener("change", () => setOpen(false));
}

initMobileNav();
