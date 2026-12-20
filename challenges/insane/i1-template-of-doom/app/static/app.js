"use strict";
const form = document.querySelector("[data-preview-form]");
const button = document.querySelector("[data-submit]");
let buttonNodes;
form.addEventListener("submit", event => {
  if (form.dataset.submitting) {
    event.preventDefault();
    return;
  }
  form.dataset.submitting = "true";
  form.setAttribute("aria-busy", "true");
  buttonNodes = Array.from(button.childNodes);
  button.textContent = "Собираем письмо…";
  button.disabled = true;
});
window.addEventListener("pageshow", () => {
  if (!form.dataset.submitting) return;
  delete form.dataset.submitting;
  form.removeAttribute("aria-busy");
  button.replaceChildren(...buttonNodes);
  button.disabled = false;
});
