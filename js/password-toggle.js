(() => {
  "use strict";
  document.querySelectorAll("[data-password-toggle]").forEach((button) => {
    const input = document.getElementById(button.getAttribute("aria-controls"));
    if (!input) return;
    button.addEventListener("click", () => {
      const visible = input.type === "text";
      input.type = visible ? "password" : "text";
      button.setAttribute("aria-pressed", String(!visible));
      button.setAttribute("aria-label", visible ? "إظهار كلمة المرور" : "إخفاء كلمة المرور");
      const icon = button.querySelector("i");
      if (icon) icon.className = `fa-regular fa-eye${visible ? "" : "-slash"}`;
      input.focus({ preventScroll: true });
    });
  });
})();
