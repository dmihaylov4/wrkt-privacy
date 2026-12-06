(() => {
  const nav = document.getElementById("nav");
  if (!nav) return;
  const updateNav = () => nav.classList.toggle("is-scrolled", window.scrollY > 8);
  updateNav();
  window.addEventListener("scroll", updateNav, { passive: true });
})();
