(() => {
  const hero = document.querySelector(".intro");
  const field = hero.querySelector(".specimen-field");
  const anchor = field.querySelector(".hero-award");
  const flight = anchor.querySelector(".hero-award__flight");
  const plate = flight.querySelector(".plate-object");
  const shadow = anchor.querySelector(".hero-shadow");
  const phone = field.querySelector(".hero-phone");
  const award = phone.querySelector(".hero-capture--earned");
  const summary = phone.querySelector(".hero-capture--log");
  const toggle = hero.querySelector(".scene-toggle");
  const menu = document.querySelector(".masthead");
  const inspector = document.querySelector(".plate-dialog");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const cursor = { x: 0, y: 0 };
  const pose = { x: 0, y: 0, scroll: 0 };

  let visible = false;
  let paused = reduced.matches;
  let mediaReady = false;
  let frame = 0;
  let lastTime = 0;
  let time = 0;
  let progress = 0;
  let geometry;

  const clamp = value => Math.min(1, Math.max(0, value));
  const ease = value => value * value * (3 - 2 * value);

  function readScroll() {
    progress = clamp((window.scrollY - geometry.start) / (geometry.end - geometry.start));
  }

  function measure() {
    const width = field.clientWidth;
    const fieldTop = field.getBoundingClientRect().top + window.scrollY;
    const phoneCenter = phone.offsetTop + phone.clientTop + .522 * phone.clientHeight;
    const start = Math.max(0, fieldTop - (innerHeight - field.clientHeight) * .5);
    // The plate in the actual capture spans 67.7% of the screen width.
    // The transparent artwork occupies 93.7% of its square image.
    geometry = {
      width, start,
      end: Math.max(start + 1, fieldTop + phoneCenter - menu.offsetHeight - innerHeight * .1),
      x: phone.offsetLeft + phone.offsetWidth / 2 - anchor.offsetLeft - anchor.offsetWidth / 2,
      y: phoneCenter - anchor.offsetTop - anchor.offsetHeight / 2,
      scale: .677 * phone.clientWidth / (.937 * anchor.offsetWidth)
    };
    readScroll();
  }

  function paint() {
    const p = pose.scroll;
    // Finish the physical turn before revealing the identical face in the screenshot.
    const arrival = ease(clamp(p / .85));
    const free = 1 - arrival;
    const arc = Math.sin(Math.PI * arrival);
    const sway = Math.sin(time * .62);
    const rise = Math.sin(time * .78);
    const x = arrival * geometry.x + geometry.width * (-.065 * arc + free * (.018 * sway + .017 * pose.x));
    const y = arrival * geometry.y + geometry.width * (-.135 * arc + free * (.012 * rise + .013 * pose.y));
    const scale = 1 + (geometry.scale - 1) * arrival;
    flight.style.transform = "translate3d(" + x.toFixed(2) + "px," + y.toFixed(2) + "px,0) scale(" + scale.toFixed(5) + ")";
    plate.style.setProperty("--plate-yaw", (free * (-28 + 19 * sway + 12 * pose.x) - 48 * arc).toFixed(2) + "deg");
    plate.style.setProperty("--plate-pitch", (free * (9 + 5 * rise - 7 * pose.y) + 10 * arc).toFixed(2) + "deg");
    plate.style.setProperty("--plate-roll", (free * (-12 + 4 * sway) - 17 * arc).toFixed(2) + "deg");
    phone.style.transform = "perspective(900px) rotateY(" + (-free * (11 + 4 * pose.x)).toFixed(2) +
      "deg) rotateZ(" + (free * (5 + sway * .8)).toFixed(2) + "deg)";
    shadow.style.transform = "translateX(" + (arrival * geometry.x).toFixed(2) + "px) scaleX(" + (1 - .5 * arrival).toFixed(3) + ")";
    shadow.style.opacity = free.toFixed(3);
    const shown = mediaReady ? ease(clamp((p - .85) / .11)) : 0;
    award.style.opacity = shown.toFixed(4);
    flight.style.opacity = mediaReady ? (1 - ease(clamp((p - .96) / .04))).toFixed(4) : "1";
    const earned = shown > .5;
    if (earned !== (award.getAttribute("aria-hidden") === "false")) {
      award.setAttribute("aria-hidden", String(!earned));
      summary.setAttribute("aria-hidden", String(earned));
    }
  }

  function tick(now) {
    const dt = lastTime ? Math.min((now - lastTime) / 1000, .05) : 0;
    lastTime = now;
    time += dt;
    const follow = 1 - Math.exp(-13 * dt);
    pose.scroll += (progress - pose.scroll) * follow;
    pose.x += (cursor.x - pose.x) * follow;
    pose.y += (cursor.y - pose.y) * follow;
    paint();
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    const run = visible && !document.hidden && !paused && !inspector.open;
    const label = paused ? "Play plate motion" : "Pause plate motion";
    toggle.toggleAttribute("data-paused", paused);
    toggle.setAttribute("aria-label", label);
    toggle.title = label;
    if (run && !frame) {
      readScroll();
      lastTime = 0;
      window.addEventListener("scroll", readScroll, { passive: true });
      frame = requestAnimationFrame(tick);
    } else if (!run && frame) {
      window.removeEventListener("scroll", readScroll);
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  measure();
  if ("ResizeObserver" in window) new ResizeObserver(measure).observe(field);
  window.addEventListener("resize", measure);
  document.fonts.ready.then(measure);
  award.decode().then(() => { mediaReady = true; }).catch(() => {});
  toggle.hidden = false;
  toggle.addEventListener("click", () => { paused = !paused; sync(); });
  field.addEventListener("pointermove", event => {
    if (!finePointer.matches || !frame || event.pointerType === "touch") return;
    const rect = field.getBoundingClientRect();
    cursor.x = 2 * (event.clientX - rect.left) / rect.width - 1;
    cursor.y = 2 * (event.clientY - rect.top) / rect.height - 1;
  });
  field.addEventListener("pointerleave", () => { cursor.x = cursor.y = 0; });
  reduced.addEventListener("change", () => {
    paused = reduced.matches;
    if (paused) {
      time = pose.x = pose.y = pose.scroll = 0;
      paint();
    }
    sync();
  });
  document.addEventListener("visibilitychange", sync);
  new MutationObserver(sync).observe(inspector, { attributes: true, attributeFilter: ["open"] });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(field);
  } else {
    visible = true;
  }
  sync();
})();
