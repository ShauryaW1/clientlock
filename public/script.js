const navToggle = document.getElementById("navToggle");
const nav = document.getElementById("nav");

navToggle?.addEventListener("click", () => {
  const isOpen = nav.classList.toggle("isOpen");
  navToggle.setAttribute("aria-expanded", String(isOpen));
});

nav?.addEventListener("click", (e) => {
  const target = e.target;
  if (target && target.tagName === "A") {
    nav.classList.remove("isOpen");
    navToggle?.setAttribute("aria-expanded", "false");
  }
});
