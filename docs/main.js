function openLinkedAnswer() {
  const item = document.getElementById(location.hash.slice(1));
  if (item instanceof HTMLDetailsElement) item.open = true;
}
window.addEventListener("hashchange", openLinkedAnswer);
openLinkedAnswer();

const masthead = document.querySelector(".masthead");
function updateMasthead() {
  const opacity = Math.max(0, Math.min(1, window.scrollY / masthead.offsetHeight)).toFixed(3);
  if (masthead.style.getPropertyValue("--surface-opacity") !== opacity) {
    masthead.style.setProperty("--surface-opacity", opacity);
  }
}
masthead.toggleAttribute("data-sticky", true);
updateMasthead();
window.addEventListener("scroll", updateMasthead, { passive: true });
window.addEventListener("resize", updateMasthead);
window.addEventListener("pageshow", updateMasthead);

const menu = document.querySelector(".compact-nav");
document.addEventListener("click", event => {
  if (menu.open && (!menu.contains(event.target) || event.target.closest("a"))) menu.open = false;
});
menu.addEventListener("keydown", event => {
  if (event.key === "Escape" && menu.open) {
    menu.open = false;
    menu.querySelector("summary").focus();
  }
});
