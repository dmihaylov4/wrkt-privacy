(() => {
  const nav = document.getElementById("nav");
  if (nav) {
    const updateNav = () => nav.classList.toggle("is-scrolled", window.scrollY > 8);
    updateNav();
    window.addEventListener("scroll", updateNav, { passive: true });
  }

  function wireSwitcher(btnAttr, screenAttr, onChange) {
    const buttons = document.querySelectorAll(`[${btnAttr}]`);
    const screens = document.querySelectorAll(`[${screenAttr}]`);
    if (!buttons.length || !screens.length) return;

    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute(btnAttr);
        buttons.forEach((b) => b.setAttribute("aria-selected", String(b === btn)));
        screens.forEach((img) => {
          img.classList.toggle("is-active", img.getAttribute(screenAttr) === key);
        });
        if (onChange) onChange(key);
      });
    });
  }

  wireSwitcher("data-screen-btn", "data-hero-screen");

  const roomCaptions = {
    "night-deck": "Night Deck — Unlocked at 5 strength workouts",
    "golden-rooftop": "Golden Rooftop — Milestone rack room",
    "snowline-cabin": "Snowline Cabin — Milestone rack room",
  };
  const captionEl = document.getElementById("room-caption");

  wireSwitcher("data-room-btn", "data-room-screen", (key) => {
    if (captionEl && roomCaptions[key]) {
      captionEl.textContent = roomCaptions[key];
    }
  });
})();
