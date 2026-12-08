(() => {
  const renders = new WeakMap();
  const materials = {
    competition: { depth: .094, base: "#292928", rim: ["#181918", "#50504d", "#373737", "#282929", "#181818"], lip: "#8a8882", flecks: ["#b41815", "#ee231c", "#721a17", "#494848", "#373736"], sheen: .07 },
    "rose-gold": { depth: .064, base: "#680d31", rim: ["#4a0b27", "#b44772", "#8e2351", "#691337", "#470b28"], lip: "#e284a8", sheen: .16 },
    gold: { depth: .064, base: "#83631c", rim: ["#69511d", "#d0ae51", "#a88632", "#866820", "#564118"], lip: "#f0d182", sheen: .19 }
  };

  const radius = .4685;
  const bore = .0535;
  const radians = Math.PI / 180;
  const tau = Math.PI * 2;

  // Rubber particles occupy fixed positions around the side wall, including through a full turn.
  let seed = 1279;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const granules = Array.from({ length: 330 }, () => {
    const angle = noise() * tau;
    return {
      cos: Math.cos(angle), sin: Math.sin(angle), depth: noise() - .5,
      width: .0018 + .007 * noise() ** 2, slope: noise() - .5,
      color: Math.floor(noise() * 5)
    };
  });

  function paint(ctx, image, material, yaw, pitch, roll, size) {
    // Orthographic projection. u and v span the engraved face, w points along the sleeve.
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const u = { x: cy * cr - sy * sp * sr, y: cy * sr + sy * sp * cr, z: -sy * cp };
    const v = { x: -sr * cp, y: cr * cp, z: sp };
    const w = { x: sy * cr + cy * sp * sr, y: sy * sr - cy * sp * cr, z: cy * cp };
    const near = (w.z < 0 ? -1 : 1) * material.depth / 2;
    const outward = Math.atan2(v.z, u.z);
    const start = outward - Math.PI / 2;
    const end = outward + Math.PI / 2;

    function point(angle, r, z) {
      const x = r * Math.cos(angle), y = r * Math.sin(angle);
      return [u.x * x + v.x * y + w.x * z, u.y * x + v.y * y + w.y * z];
    }

    function faceSpace(z, direction = 1) {
      ctx.transform(u.x * direction, u.y * direction, v.x, v.y, w.x * z, w.y * z);
    }

    function arc(r, z, from, to, backwards = false) {
      // Canvas records the transformed curve once. Adjacent walls share its exact boundary.
      ctx.save();
      faceSpace(z);
      ctx.arc(0, 0, r, from, to, backwards);
      ctx.restore();
    }

    function wall(r, far, front, from, to, fill) {
      ctx.beginPath();
      arc(r, far, from, to);
      arc(r, front, to, from, true);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }

    function lighting(r, shades) {
      const first = point(start, r, 0);
      const last = point(end, r, 0);
      const gradient = first[1] <= last[1]
        ? ctx.createLinearGradient(...first, ...last)
        : ctx.createLinearGradient(...last, ...first);
      shades.forEach((value, i) => gradient.addColorStop(i / (shades.length - 1), value));
      return gradient;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.setTransform(size, 0, 0, size, size / 2, size / 2);

    // One opaque silhouette under the face and rim avoids light leaking through their join.
    ctx.beginPath();
    arc(radius, -near, start, end);
    arc(radius, near, end, start + tau);
    ctx.closePath();
    ctx.fillStyle = material.base;
    ctx.fill();

    // At a grazing angle the outer rubber must occlude the more distant sleeve.
    wall(bore, -near, near, end, start + tau, lighting(bore, ["#272828", "#787973", "#3e403f", "#222322"]));
    wall(radius, -near, near, start, end, lighting(radius, material.rim));
    if (material.flecks) {
      ctx.save();
      ctx.clip();
      for (const grain of granules) {
        const facing = u.z * grain.cos + v.z * grain.sin;
        if (facing <= 0) continue;
        const x = radius * (u.x * grain.cos + v.x * grain.sin) + w.x * grain.depth * material.depth;
        const y = radius * (u.y * grain.cos + v.y * grain.sin) + w.y * grain.depth * material.depth;
        const tx = grain.width * (-u.x * grain.sin + v.x * grain.cos);
        const ty = grain.width * (-u.y * grain.sin + v.y * grain.cos);
        const dx = grain.width * w.x + grain.slope * tx, dy = grain.width * w.y + grain.slope * ty;
        ctx.beginPath();
        ctx.moveTo(x - tx - dx, y - ty - dy);
        ctx.lineTo(x + tx * .55 - dx, y + ty * .55 - dy);
        ctx.lineTo(x + tx + dx * .12, y + ty + dy * .12);
        ctx.lineTo(x + dx, y + dy);
        ctx.lineTo(x - tx + dx * .5, y - ty + dy * .5);
        ctx.closePath();
        ctx.fillStyle = material.flecks[grain.color];
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = .55;
    wall(radius, near * .91, near, start, end, material.lip);
    ctx.globalAlpha = .25;
    wall(radius, -near, -near * .93, start, end, material.lip);
    ctx.globalAlpha = 1;

    // The narrowing artwork fades into the rubber at an edge-on angle, preventing text aliasing.
    ctx.save();
    faceSpace(near, w.z < 0 ? -1 : 1);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, tau);
    ctx.arc(0, 0, bore, 0, tau);
    ctx.clip("evenodd");
    ctx.globalAlpha = Math.min(1, Math.abs(w.z) * 25);
    ctx.drawImage(image, -.5, -.5, 1, 1);
    const light = .55 * sy;
    const glint = ctx.createLinearGradient(light - .3, -.12, light + .25, .12);
    glint.addColorStop(0, "transparent");
    glint.addColorStop(.51, "rgba(255,244,219," + material.sheen + ")");
    glint.addColorStop(1, "transparent");
    ctx.fillStyle = glint;
    ctx.fillRect(-.5, -.5, 1, 1);
    ctx.restore();

    // Only the overlap of both sleeve openings lets the background show through.
    ctx.save();
    ctx.beginPath();
    arc(bore, -near, 0, tau);
    ctx.clip();
    ctx.beginPath();
    arc(bore, near, 0, tau);
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "#000";
    ctx.fill();
    ctx.restore();
  }

  function mount(host) {
    if (!host || renders.has(host)) return;
    const image = host.querySelector(":scope > img");
    if (!image) return;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.setAttribute("aria-hidden", "true");
    host.append(canvas);
    image.draggable = false;
    let last = "";
    let width = host.clientWidth;
    let visible = true;

    function render() {
      if (!image.complete || !image.naturalWidth || width < 1) return;
      const style = getComputedStyle(host);
      const angle = key => (parseFloat(style.getPropertyValue("--plate-" + key)) || 0) * radians;
      const yaw = angle("yaw"), pitch = angle("pitch"), roll = angle("roll");
      const size = Math.min(1200, Math.round(width * Math.min(devicePixelRatio || 1, 2)));
      const fileMaterial = image.src.split("/").pop().replace(/^plate-|\.webp$/g, "");
      const type = host.dataset.material || fileMaterial;
      const material = materials[type] || materials.competition;
      const key = [size, yaw, pitch, roll, image.currentSrc || image.src, type].join("|");
      if (key === last) return;
      if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
      ctx.imageSmoothingQuality = "high";
      paint(ctx, image, material, yaw, pitch, roll, size);
      host.classList.add("plate-object--solid");
      host.dataset.plateMaterial = type;
      last = key;
    }

    function onChange() { if (visible) render(); }
    image.addEventListener("load", onChange);
    image.addEventListener("error", () => { last = ""; host.classList.remove("plate-object--solid"); });
    const mutations = new MutationObserver(onChange);
    mutations.observe(host, { attributes: true, attributeFilter: ["style", "data-material"] });
    mutations.observe(image, { attributes: true, attributeFilter: ["src"] });
    if ("ResizeObserver" in window) {
      new ResizeObserver(([entry]) => { width = entry.contentRect.width; onChange(); }).observe(host);
    } else {
      window.addEventListener("resize", () => { width = host.clientWidth; onChange(); });
    }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; onChange(); }).observe(host);
    }
    renders.set(host, () => { width = host.clientWidth; render(); });
    onChange();
  }

  window.VoliaPlates = { mount, render(host) { renders.get(host)?.(); } };
  document.querySelectorAll(".plate-object").forEach(mount);
})();
