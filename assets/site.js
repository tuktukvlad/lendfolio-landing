const METRIKA_ID = 115251973;
const TALLY_FORM_ID = "2jkYLM";
const TALLY_LINK_SELECTOR = 'a[href*="tally.so/r/' + TALLY_FORM_ID + '"]';

export function reachGoal(goal, params) {
  if (typeof window.ym === "function") {
    window.ym(METRIKA_ID, "reachGoal", goal, params);
  }
}

function openTallyPopup(event) {
  const link = event.target.closest(TALLY_LINK_SELECTOR);
  if (!link) {
    return;
  }

  // Every query param of the link (source, plan, mode) is forwarded to Tally as a hidden field.
  const hiddenFields = Object.fromEntries(new URL(link.href).searchParams);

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
