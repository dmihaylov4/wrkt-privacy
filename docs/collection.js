(() => {
  const shelf = document.querySelector(".plate-shelf");
  const dialog = shelf?.querySelector(".plate-dialog");
  const object = dialog?.querySelector(".plate-dialog__objectbox .plate-object");
  if (!object || typeof dialog.showModal !== "function") return;

  const box = object.parentElement;
  const art = dialog.querySelector(".plate-dialog__art");
  const picks = dialog.querySelector(".plate-dialog__picks");
  const title = dialog.querySelector("#plate-dialog-name");
  const weight = dialog.querySelector("[data-dialog-weight]");
  const description = dialog.querySelector("#plate-dialog-description");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const hover = window.matchMedia("(hover: hover) and (pointer: fine)");
  const links = Array.from(shelf.querySelectorAll(".plate-specimen"));
  const plates = links.map(link => ({
    material: link.dataset.material,
    image: link.querySelector("img").getAttribute("src"),
    alt: link.querySelector("img").alt,
    name: link.querySelector(".plate-specimen__name").textContent,
    weight: link.querySelector(".plate-specimen__weight").textContent,
    description: link.dataset.description
  }));
  const settleShelf = new Map();

  const atRest = { x: 0, y: 0, scale: 1, yaw: -12, pitch: -5, roll: -4, cover: 1 };
  let pose = { ...atRest };
  let selected = -1;
  let requested = -1;
  let revision = 0;
  let held = null;
  let phase = "closed";
  let frame = 0;
  let moving = 0;
  let pointer = null;

  function readAngle(style, key) {
    return parseFloat(style.getPropertyValue("--plate-" + key)) || 0;
  }

  function draw() {
    if (!held) return;
    held.host.style.setProperty("--plate-yaw", pose.yaw + "deg");
    held.host.style.setProperty("--plate-pitch", pose.pitch + "deg");
    held.host.style.setProperty("--plate-roll", pose.roll + "deg");
  }

  function stopTurning() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  // velocity is in degrees per millisecond, so flicks settle at the same rate on
  // a 60 Hz phone and a 120 Hz display.
  function coast(velocity) {
    stopTurning();
    if (reduce.matches || Math.abs(velocity) < .02) return;
    let previous = performance.now();
    function advance(now) {
      const elapsed = Math.min(now - previous, 40);
      previous = now;
      pose.yaw += velocity * elapsed;
      velocity *= Math.exp(-elapsed / 195);
      draw();
      if (Math.abs(velocity) > .015) frame = requestAnimationFrame(advance);
      else frame = 0;
    }
    frame = requestAnimationFrame(advance);
  }

  // Keyboard and assistive activation produce a click without a pointer or a
  // click count. A subsequent touch or mouse action keeps its own motion.
  const nonPointerClick = event => event.detail === 0 && !event.pointerType;

  function turn(direction, instant) {
    if (phase === "closing" || phase === "closed") return;
    if (phase !== "ready") {
      if (!instant) return;
      cancelAnimationFrame(moving);
      ++revision;
      requested = selected;
      pose = { ...atRest, yaw: pose.yaw };
      paintPose();
      landed();
    }
    stopTurning();
    if (instant || reduce.matches) {
      pose.yaw += direction * 45;
      draw();
    } else {
      coast(direction * .25);
    }
  }

  art.addEventListener("pointerdown", event => {
    if (pointer || !event.isPrimary || event.button !== 0 || phase !== "ready") return;
    stopTurning();
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, velocity: 0 };
    art.setPointerCapture(event.pointerId);
    art.setAttribute("data-dragging", "");
  });

  art.addEventListener("pointermove", event => {
    if (pointer?.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    const angle = dx * 280 / Math.max(180, box.clientWidth);
    const elapsed = Math.max(5, event.timeStamp - pointer.time);
    pose.yaw += angle;
    pose.pitch = Math.max(-35, Math.min(35, pose.pitch - dy * .22));
    pointer.velocity = .4 * pointer.velocity + .6 * Math.max(-1.35, Math.min(1.35, angle / elapsed));
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.time = event.timeStamp;
    draw();
  });

  function release(event) {
    if (pointer?.id !== event.pointerId) return;
    const velocity = event.type === "pointerup" && event.timeStamp - pointer.time < 100 ? pointer.velocity : 0;
    pointer = null;
    art.removeAttribute("data-dragging");
    if (art.hasPointerCapture(event.pointerId)) art.releasePointerCapture(event.pointerId);
    coast(velocity);
  }

  art.addEventListener("pointerup", release);
  art.addEventListener("pointercancel", release);
  art.addEventListener("lostpointercapture", release);

  function preload(plate) {
    if (!plate.ready) {
      const texture = new Image();
      const loaded = new Promise(resolve => {
        texture.onload = () => resolve(true);
        texture.onerror = () => resolve(false);
      });
      texture.src = plate.image;
      const decoded = texture.decode ? texture.decode().then(() => true, () => false) : loaded;
      plate.ready = decoded.then(success => {
        if (!success) plate.ready = null;
        return success;
      });
    }
    return plate.ready;
  }

  function applyPlate(index) {
    const plate = plates[index];
    selected = index;
    if (held.face.getAttribute("src") !== plate.image) held.face.src = plate.image;
    held.host.dataset.material = plate.material;
    held.face.alt = plate.alt;
    title.textContent = plate.name;
    weight.textContent = plate.weight;
    description.textContent = plate.description;
    Array.from(picks.children).forEach((button, position) => {
      button.setAttribute("aria-pressed", String(position === index));
    });
  }

  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);
  const nearest = (angle, reference) => angle + 360 * Math.round((reference - angle) / 360);

  function paintPose() {
    box.style.transform = "translate3d(" + pose.x + "px," + pose.y + "px,0) scale(" + pose.scale + ")";
    dialog.style.setProperty("--inspection-cover", pose.cover.toFixed(3));
    draw();
  }

  function animateTo(goal, duration, finish, swap) {
    cancelAnimationFrame(moving);
    if (!duration || reduce.matches) {
      if (swap && selected !== swap.index) applyPlate(swap.index);
      pose = { ...goal };
      paintPose();
      moving = 0;
      finish();
      return;
    }
    const start = { ...pose };
    const lift = Math.min(42, Math.hypot(goal.x - start.x, goal.y - start.y) * .075);
    const begin = performance.now();

    function tick(now) {
      const elapsed = reduce.matches ? 1 : Math.min(1, (now - begin) / duration);
      const t = smooth(Math.max(0, elapsed));
      const arc = Math.sin(Math.PI * t);
      pose.x = mix(start.x, goal.x, t);
      pose.y = mix(start.y, goal.y, t) - arc * lift;
      pose.scale = mix(start.scale, goal.scale, t);
      pose.pitch = mix(start.pitch, goal.pitch, t);
      pose.roll = mix(start.roll, goal.roll, t);
      pose.cover = mix(start.cover, goal.cover, t);
      if (swap) {
        // Swap the already-decoded texture while looking straight along the rim.
        if (t >= .5 && selected !== swap.index) applyPlate(swap.index);
        pose.yaw = t < .5
          ? mix(start.yaw, swap.edge, smooth(t * 2))
          : mix(swap.edge, goal.yaw, smooth((t - .5) * 2));
      } else {
        pose.yaw = mix(start.yaw, goal.yaw, t);
      }
      paintPose();
      if (elapsed < 1) moving = requestAnimationFrame(tick);
      else {
        moving = 0;
        finish();
      }
    }
    moving = requestAnimationFrame(tick);
  }

  function slotPose() {
    const slot = held.placeholder.getBoundingClientRect();
    const boxRect = box.getBoundingClientRect();
    const centerX = boxRect.left + boxRect.width / 2 - pose.x;
    const centerY = boxRect.top + boxRect.height / 2 - pose.y;
    return {
      x: slot.left + slot.width / 2 - centerX,
      y: slot.top + slot.height / 2 - centerY,
      scale: slot.width / Math.max(1, boxRect.width / pose.scale),
      ...held.angles,
      cover: 0
    };
  }

  function landed() {
    phase = "ready";
    box.style.removeProperty("transform");
    if (requested !== selected) choose(requested);
  }

  async function choose(index, instant = false) {
    requested = index;
    if ((phase === "opening" && !instant) || phase === "closing") return;
    stopTurning();
    cancelAnimationFrame(moving);
    phase = "choosing";
    const version = ++revision;
    const ready = await preload(plates[index]);
    if (version !== revision || !held) return;
    if (!ready) {
      requested = selected;
      index = selected;
    }
    if (index === selected) {
      animateTo({ ...atRest, yaw: nearest(atRest.yaw, pose.yaw) }, instant ? 0 : 220, landed);
      return;
    }
    const direction = index > selected ? 1 : -1;
    const side = (pose.yaw - 90) / 180;
    const edge = 90 + 180 * (direction > 0 ? Math.ceil(side) : Math.floor(side));
    animateTo({ ...atRest, yaw: edge + direction * 80 }, instant ? 0 : 420, landed, { edge, index });
  }

  plates.forEach((plate, index) => {
    const button = document.createElement("button");
    button.type = "button";
    const thumbnail = document.createElement("img");
    thumbnail.src = plate.image;
    thumbnail.alt = "";
    thumbnail.loading = "lazy";
    thumbnail.width = thumbnail.height = 28;
    button.append(thumbnail, plate.name);
    button.addEventListener("click", event => {
      const instant = nonPointerClick(event);
      if (phase !== "closing" && (requested !== index || (instant && phase !== "ready"))) choose(index, instant);
    });
    picks.append(button);
  });

  async function open(link, index, instant) {
    if (phase !== "closed") return;
    const version = ++revision;
    const host = link.querySelector(".plate-object");
    const face = host.querySelector("img");
    if (!face.complete || !face.naturalWidth) await preload(plates[index]);
    if (version !== revision || phase !== "closed") return;

    const style = getComputedStyle(host);
    const angles = { yaw: readAngle(style, "yaw"), pitch: readAngle(style, "pitch"), roll: readAngle(style, "roll") };
    const placeholder = document.createElement("span");
    placeholder.className = "plate-object";
    placeholder.setAttribute("aria-hidden", "true");
    placeholder.style.visibility = "hidden";
    held = { link, index, host, face, placeholder, angles, style: host.style.cssText, alt: face.alt };
    // Hand the rendered object itself to the dialog. Its painted face, rim, and
    // image resource all stay together. The empty slot preserves the shelf layout.
    host.replaceWith(placeholder);
    box.replaceChildren(host);
    phase = "opening";
    requested = index;
    applyPlate(index);
    dialog.showModal();
    dialog.scrollTop = 0;
    pose = { ...atRest };
    box.style.removeProperty("transform");
    pose = slotPose();
    paintPose();
    window.VoliaPlates?.render?.(host);
    const destination = { ...atRest, yaw: nearest(atRest.yaw, pose.yaw) };
    animateTo(destination, instant ? 0 : 470, landed);
    plates.forEach(preload);
  }

  function bind(link, index) {
    if (index < 0 || !link.querySelector(".plate-object > img")) return;
    link.setAttribute("aria-haspopup", "dialog");
    link.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      open(link, index, nonPointerClick(event));
    });
  }

  links.forEach(bind);
  document.querySelectorAll("[data-inspect-plate]").forEach(link => {
    bind(link, plates.findIndex(plate => plate.material === link.dataset.inspectPlate));
  });

  // Follow the pointer just far enough for the rim to catch the light.
  // The host keeps this exact orientation when it leaves the shelf.
  links.forEach(link => {
    const host = link.querySelector(".plate-object");
    if (!host) return;
    const style = getComputedStyle(host);
    const restYaw = readAngle(style, "yaw");
    const restPitch = readAngle(style, "pitch");
    let yaw = restYaw;
    let pitch = restPitch;
    let targetYaw = yaw;
    let targetPitch = pitch;
    let pending = 0;
    let last = 0;
    function settle(now) {
      pending = 0;
      if (held?.host === host) return;
      const step = reduce.matches ? 1 : 1 - Math.exp(-Math.min(50, now - last) / 85);
      last = now;
      yaw = mix(yaw, targetYaw, step);
      pitch = mix(pitch, targetPitch, step);
      host.style.setProperty("--plate-yaw", yaw.toFixed(2) + "deg");
      host.style.setProperty("--plate-pitch", pitch.toFixed(2) + "deg");
      if (Math.abs(yaw - targetYaw) + Math.abs(pitch - targetPitch) > .05) {
        pending = requestAnimationFrame(settle);
      }
    }
    function aim(x, y) {
      targetYaw = restYaw + x * 14;
      targetPitch = restPitch - y * 8;
      if (pending || held?.host === host) return;
      last = performance.now() - 16;
      pending = requestAnimationFrame(settle);
    }
    link.addEventListener("pointermove", event => {
      if (!hover.matches || event.pointerType === "touch" || reduce.matches || dialog.open) return;
      const area = link.getBoundingClientRect();
      aim((event.clientX - area.left) / area.width * 2 - 1, (event.clientY - area.top) / area.height * 2 - 1);
    });
    const reset = () => aim(0, 0);
    link.addEventListener("pointerleave", reset);
    settleShelf.set(link, reset);
  });

  function putBack() {
    if (!held) return;
    const { link, host, face, placeholder, style, alt, index } = held;
    cancelAnimationFrame(moving);
    stopTurning();
    if (selected !== index) applyPlate(index);
    host.style.cssText = style;
    face.alt = alt;
    placeholder.replaceWith(host);
    box.replaceChildren(object);
    window.VoliaPlates?.render?.(host);
    box.style.removeProperty("transform");
    if (dialog.open) dialog.close();
    dialog.style.removeProperty("--inspection-cover");
    dialog.removeAttribute("data-closing");
    phase = "closed";
    held = null;
    link.focus({ preventScroll: true });
    settleShelf.get(link)?.();
  }

  function close(instant) {
    if (!held || (phase === "closing" && !instant)) return;
    ++revision;
    phase = "closing";
    stopTurning();
    if (pointer && art.hasPointerCapture(pointer.id)) art.releasePointerCapture(pointer.id);
    pointer = null;
    art.removeAttribute("data-dragging");
    if (instant || reduce.matches) {
      putBack();
      return;
    }
    dialog.setAttribute("data-closing", "");
    const goal = slotPose();
    const edge = 90 + 180 * Math.round((pose.yaw - 90) / 180);
    const swap = selected === held.index ? null : { edge, index: held.index };
    goal.yaw = nearest(goal.yaw, swap ? edge : pose.yaw);
    const duration = Math.max(100, 370 * Math.sqrt(pose.cover));
    animateTo(goal, duration, putBack, swap);
  }

  dialog.querySelector(".plate-dialog__close").addEventListener("click", event => close(nonPointerClick(event)));
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    close(true);
  });
  dialog.addEventListener("close", () => {
    if (!dialog.open && held) putBack();
  });

  dialog.querySelectorAll("[data-turn]").forEach(button => {
    button.addEventListener("click", event => turn(Number(button.dataset.turn), nonPointerClick(event)));
  });

  dialog.addEventListener("keydown", event => {
    if (phase === "closing" || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const direction = event.key === "ArrowRight" ? 1 : -1;
    if (picks.contains(event.target)) {
      const focused = Array.from(picks.children).indexOf(event.target);
      const next = (focused + direction + plates.length) % plates.length;
      choose(next, true);
      picks.children[next].focus();
    } else {
      turn(direction, true);
    }
  });

  reduce.addEventListener("change", () => {
    if (reduce.matches) stopTurning();
  });
})();
