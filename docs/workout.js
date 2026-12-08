(() => {
  const section = document.querySelector(".workout");
  if (!section) return;

  const steps = Array.from(section.querySelectorAll(".workout__step"));
  const links = Array.from(section.querySelectorAll(".workout__switcher a"));
  const phone = section.querySelector(".workout__phone");
  const desktop = window.matchMedia("(min-width: 761px) and (min-height: 521px)");
  const screens = steps.map((step) => {
    const source = step.querySelector(".workout__shot");
    const screen = source.cloneNode(false);
    screen.className = "workout__screen";
    screen.alt = "";
    phone.append(screen);
    return screen;
  });

  let selected = -1;
  let painted = -1;
  function showScreen(index) {
    if (selected !== index || painted === index) return;
    screens.forEach((screen, position) => {
      screen.toggleAttribute("data-under", position === painted);
      screen.toggleAttribute("data-active", position === index);
    });
    painted = index;
  }

  function select(index) {
    if (selected === index || index < 0) return;
    selected = index;
    steps.forEach((step, position) => {
      const active = position === index;
      step.toggleAttribute("data-active", active);
      if (active) {
        links[position].setAttribute("aria-current", "true");
      } else {
        links[position].removeAttribute("aria-current");
      }
    });
    // Keep an opaque screen behind the incoming capture until its pixels are ready.
    if (painted < 0 || !desktop.matches) showScreen(index);
    else screens[index].decode().then(() => showScreen(index)).catch(() => {});
  }

  function followHash() {
    const index = steps.findIndex((step) => "#" + step.id === window.location.hash);
    if (index >= 0) select(index);
    else if (window.location.hash === "#features" || selected < 0) select(0);
  }

  let frame = 0;
  function followScroll() {
    frame = 0;
    if (!desktop.matches) return;
    const readingLine = window.innerHeight * 0.48;
    let index = 0;
    for (let position = 1; position < steps.length; position++) {
      if (steps[position].getBoundingClientRect().top > readingLine) break;
      index = position;
    }
    select(index);
  }

  function scheduleScroll() {
    if (desktop.matches && !frame) frame = requestAnimationFrame(followScroll);
  }

  links.forEach((link, index) => {
    link.addEventListener("click", (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      select(index);
      if (window.location.hash !== link.hash) history.pushState(null, "", link.hash);
    });
  });

  followHash();
  section.setAttribute("data-enhanced", "");
  window.addEventListener("hashchange", followHash);
  window.addEventListener("scroll", scheduleScroll, { passive: true });
  window.addEventListener("resize", scheduleScroll);
  window.addEventListener("pageshow", scheduleScroll);
  scheduleScroll();
})();
