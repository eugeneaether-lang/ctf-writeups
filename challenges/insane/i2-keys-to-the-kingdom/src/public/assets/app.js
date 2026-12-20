"use strict";
document.documentElement.classList.add("has-js");
const originalButtonChildren = new WeakMap();

// Keep the register's place when the explicit dossier Back link is used.
const listParams = new URLSearchParams(location.search);
const listDefaults = { q: "", status: "all", sort: "updated", dir: "desc", page: "1" };
const listKey = "klyuchnitsa:register:" + Object.entries(listDefaults)
  .map(([name, fallback]) => encodeURIComponent(listParams.get(name) || fallback)).join("|");
document.querySelectorAll(".company-link").forEach(link => {
  link.addEventListener("click", event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    try { sessionStorage.setItem(listKey, String(scrollY)); } catch { /* Storage can be disabled. */ }
  });
});
if (location.pathname === "/clients") {
  try {
    const saved = sessionStorage.getItem(listKey);
    if (saved !== null) {
      sessionStorage.removeItem(listKey);
      document.fonts.ready.then(() => requestAnimationFrame(() => scrollTo(0, Number(saved) || 0)));
    }
  } catch { /* Navigation remains server-rendered without browser storage. */ }
}

const errorSummary = document.querySelector("[data-error-summary]");
if (errorSummary) errorSummary.focus();

document.querySelectorAll("[data-password-toggle]").forEach(button => {
  button.addEventListener("click", () => {
    const input = document.getElementById(button.getAttribute("aria-controls"));
    const visible = input.type === "password";
    input.type = visible ? "text" : "password";
    button.setAttribute("aria-pressed", String(visible));
    button.setAttribute("aria-label", visible ? "Скрыть пароль" : "Показать пароль");
  });
});

document.querySelectorAll("[data-submit-form]").forEach(form => {
  form.addEventListener("submit", event => {
    if (form.dataset.submitting) {
      event.preventDefault();
      return;
    }
    form.dataset.submitting = "true";
    form.setAttribute("aria-busy", "true");
    const button = event.submitter;
    if (button) {
      originalButtonChildren.set(button, Array.from(button.childNodes));
      button.dataset.submitted = "true";
      button.textContent = button.dataset.busyLabel || "Сохраняем…";
      button.disabled = true;
    }
  });
});

// A page restored from the browser's back/forward cache must remain usable.
window.addEventListener("pageshow", () => {
  document.querySelectorAll("[data-submitting]").forEach(form => {
    delete form.dataset.submitting;
    form.removeAttribute("aria-busy");
    form.querySelectorAll("[data-submitted]").forEach(button => {
      button.replaceChildren(...originalButtonChildren.get(button));
      button.disabled = false;
      delete button.dataset.submitted;
    });
  });
});

document.addEventListener("click", event => {
  document.querySelectorAll(".account-menu[open]").forEach(menu => {
    if (!menu.contains(event.target)) menu.open = false;
  });
});
document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  document.querySelectorAll(".account-menu[open]").forEach(menu => {
    menu.open = false;
    menu.querySelector("summary").focus();
  });
});
