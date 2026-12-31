/* The Project Showcase.
 *
 *   dssShowcase(element, data, options)
 *     data     what DIR.load() returns: projects, series and highlights
 *     options  { projects: folder of the square thumbnails, highlights: folder of the screenshots }
 *
 * arrange()  decides which place each project takes, from showcase-layout.js and highlights.csv
 * draw()     draws the showcase and makes it work
 *
 * Do not change: the ids and classes "showcase", "showcase-top" and "showcase-back", and the CSS switch at 1000px.
 * The phone version, also used on tablets, starts when .showcase-top becomes position: static. */
(function () {
  const PLACES = ["large 1", "large 2", "large 3", "large 4", "small 1", "small 2", "small 3"];
  const VIEWS = ["series", "type", "subject"];
  const YEAR_GAP = [12, 1.25, 28]; // gap between the years in the Year view: at least 12px, 1.25% of the window, at most 28px

  const groupsOf = (p, view) => (view === "series" ? (p.series ? [p.series] : []) : view === "type" ? p.types : p.subjects);

  // ---- which place each project takes ----

  // size of one project with the space it needs around it, as in tools/showcase_layout.py. A highlight also has its title below it
  const BOX = {
    wide: { "large-highlight": [322, 268, 22], "small-highlight": [252, 225, 22], medium: [128, 128, 0], small: [98, 98, 0] },
    phone: { "large-highlight": [172, 150, 23], "small-highlight": [172, 150, 23], medium: [70, 70, 0], small: [56, 56, 0] },
  };
  const LETTER = { wide: 22, phone: 17 }; // text size of the group titles
  const CONTROLS = {
    wide: [
      [-857, -450, -310, -158],
      [280, -450, 857, -352],
    ],
    phone: [],
  }; // left, top, right, bottom of the cards in front
  const box = (device, size, q) => {
    const b = BOX[device][size];
    return { x: q[0], y: q[1] + b[2], w: b[0], h: b[1] };
  };
  const titleBox = (device, name, q) => ({ x: q[0], y: q[1], w: name.length * LETTER[device] * 0.64 + LETTER[device] * 2 + 30, h: LETTER[device] * 1.5 + 22 });

  // the free place nearest to a point. On a phone everything stays inside the height of the showcase
  function nearestGap(device, want, size, taken) {
    const make = typeof size === "string" ? (q) => box(device, size, q) : size,
      step = device === "phone" ? 6 : 12,
      reach = 2400;
    const blocks = taken.concat(CONTROLS[device].map((c) => ({ x: (c[0] + c[2]) / 2, y: (c[1] + c[3]) / 2, w: c[2] - c[0], h: c[3] - c[1] })));
    for (let r = 0; r <= reach; r += step) {
      let best = null;
      // the outline of a square, one step larger each time
      for (let t = -r; t <= r; t += step)
        for (const [dx, dy] of [
          [t, -r],
          [t, r],
          [-r, t],
          [r, t],
        ]) {
          const q = [Math.round(want[0] + dx), Math.round(want[1] + dy)],
            b = make(q);
          if (device === "phone" && Math.abs(b.y) + b.h / 2 > 184) continue;
          if (blocks.some((o) => Math.abs(b.x - o.x) < (b.w + o.w) / 2 - 8 && Math.abs(b.y - o.y) < (b.h + o.h) / 2 - 8)) continue;
          const d = Math.hypot(dx, dy);
          if (!best || d < best.d) best = { d, q };
        }
      if (best) return best.q;
    }
    return want;
  }
  const middle = (list) => [0, 1].map((n) => list.reduce((a, q) => a + q[n], 0) / list.length);

  function arrange(data, layout) {
    const { projects, highlights } = data,
      slots = {},
      places = {},
      byKey = {};
    projects.forEach((p) => {
      byKey[p.key] = p;
    });
    layout.slots.forEach((s) => {
      if (s.place) places[s.place] = s;
      slots[s.project] = s;
    });

    // 1. the seven highlights
    const at = new Map(),
      label = {},
      shot = {},
      who = {};
    highlights.forEach((r) => {
      const place = r.place.toLowerCase().replace(/\s+/g, " "),
        p = byKey[DIR.key(r.site_url)];
      if (!PLACES.includes(place)) return DIR.warn('highlights.csv: there is no place called "' + r.place + '"');
      if (!r.site_url) return DIR.warn("highlights.csv: " + place + " has no site_url, so it stays empty.");
      if (!p) return DIR.warn("highlights.csv: " + r.site_url + " is not in project_info.csv, so " + place + " stays empty.");
      if (at.has(p) || who[place]) return DIR.warn("highlights.csv: " + place + " or its project is used twice. Only the first is kept.");
      at.set(p, places[place]);
      who[place] = p;
      label[p.key] = r.label;
      shot[p.key] = r.screenshot;
    });

    // 2. the others keep their own place. A project that is no longer a highlight takes the old place of the one that replaced it
    const homeless = [];
    projects.forEach((p) => {
      if (at.has(p)) return;
      let s = slots[p.key];
      if (s && s.place) {
        const next = who[s.place];
        s = next && slots[next.key];
        if (s && s.place) s = null;
      }
      if (s) at.set(p, s);
      else homeless.push(p);
    });

    // 3. where everything is, in each view
    const spot = new Map(),
      hubs = { wide: {}, phone: {} };
    projects.forEach((p) => {
      const s = at.get(p),
        size = s ? s.size : p.year <= 2019 ? "small" : "medium";
      spot.set(p, { size, order: s ? s.order : 1000, wide: s ? { ...s.wide } : {}, phone: s ? { ...s.phone } : {} });
    });
    for (const device of ["wide", "phone"])
      for (const view of VIEWS) {
        const known = layout.groups[device][view],
          used = [...new Set(projects.flatMap((p) => groupsOf(p, view)))],
          q = {};
        used.forEach((g) => {
          if (known[g]) q[g] = known[g];
        });
        const taken = projects
          .filter((p) => at.has(p))
          .map((p) => box(device, spot.get(p).size, spot.get(p)[device][view]))
          .concat(Object.keys(q).map((g) => titleBox(device, g, q[g])));
        // a new group title goes next to the projects that already have a place
        used
          .filter((g) => !q[g])
          .forEach((g) => {
            const near = projects.filter((p) => at.has(p) && groupsOf(p, view).includes(g)).map((p) => spot.get(p)[device][view]);
            q[g] = nearestGap(device, near.length ? middle(near) : [0, 0], (v) => titleBox(device, g, v), taken);
            taken.push(titleBox(device, g, q[g]));
          });
        // a new project goes next to its groups. One without a group goes next to the others without a group
        homeless.forEach((p) => {
          const g = groupsOf(p, view),
            alone = projects.filter((o) => at.has(o) && !groupsOf(o, view).length).map((o) => spot.get(o)[device][view]),
            right = alone.filter((v) => v[0] > 0);
          const want = g.length ? middle(g.map((v) => q[v])) : right.length ? middle(right) : [0, 0];
          const v = nearestGap(device, want, spot.get(p).size, taken);
          spot.get(p)[device][view] = v;
          taken.push(box(device, spot.get(p).size, v));
        });
        hubs[device][view] = used.map((g) => ({ k: g, x: q[g][0], y: q[g][1], c: projects.filter((p) => groupsOf(p, view).includes(g)).length }));
      }

    // 4. as draw() expects it
    const list = projects,
      place = (device) => Object.fromEntries(VIEWS.map((v) => [v, { p: list.map((p) => spot.get(p)[device][v]), h: hubs[device][v] }]));
    const pos = place("wide"),
      phone = place("phone"),
      known = VIEWS.map((v) => Object.keys(layout.groups.wide[v]));
    const lists = Object.fromEntries(
      VIEWS.map((v, n) => [
        v,
        hubs.wide[v]
          .slice()
          .sort((a, b) => b.c - a.c || ((known[n].indexOf(a.k) + 99) % 99) - ((known[n].indexOf(b.k) + 99) % 99))
          .map((h) => h.k),
      ]),
    );
    const every = VIEWS.flatMap((v) => pos[v].p),
      first = list.findIndex((p) => p.key === layout.first);
    return {
      pos,
      phone,
      lists,
      portals: data.series,
      gap: YEAR_GAP,
      h: 900,
      start: "series",
      order: list.map((_, i) => i).sort((a, b) => spot.get(list[a]).order - spot.get(list[b]).order),
      first: first >= 0 ? first : 0,
      reach: [0, 1].map((n) => Math.max(...every.map((q) => Math.abs(q[n])))),
      P: list.map((p) => {
        const size = spot.get(p).size,
          big = size.endsWith("-highlight");
        return {
          t: p.title,
          z: p.chinese,
          yr: p.year,
          d: p.launched,
          y: p.types,
          s: p.subjects,
          g: p.series,
          u: p.url,
          l: p.summary,
          b: big ? label[p.key] : "",
          big,
          lead: size === "large-highlight",
          small: size === "small",
          shot: big ? shot[p.key] : "",
          thumbs: p.thumbnail,
        };
      }),
    };
  }

  // shows the first picture in the list that exists
  const show = (el, urls) => {
    const url = urls.find(Boolean);
    if (!url) return;
    const img = new Image();
    img.onload = () => {
      el.style.backgroundImage = 'url("' + url + '")';
    };
    img.onerror = () => show(el, urls.slice(urls.indexOf(url) + 1));
    img.src = url;
  };

  // ---- drawing ----

  function draw(root, o) {
    const P = o.P,
      N = P.length,
      doc = root.ownerDocument,
      win = doc.defaultView;
    const still = win.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mk = (tag, css, text) => {
      const e = doc.createElement(tag);
      e.style.cssText = css || "";
      if (text != null) e.textContent = text;
      return e;
    };
    const BLUE = "var(--primary--accent-dark)",
      INK = "var(--primary--text)",
      MUTE = "var(--text-muted)",
      NAMES = { series: "Series", type: "Type", subject: "Subject", year: "Year" };
    const big = (p) => p.big,
      far = (p) => p.small;
    // by: grouping. tag: chosen group (gathered). htag: hovered group. kind: which tags the year view shows
    const S = { by: o.start || "series", kind: "series", hov: -1, pin: -1, tag: o.tag || null, htag: null, last: o.first };
    const cam = { x: 0, y: 0, tx: 0, ty: 0 },
      par = { x: 0, y: 0, tx: 0, ty: 0 };
    const keysOf = (p, v) => (v === "series" ? (p.g ? [p.g] : []) : v === "type" ? p.y : v === "subject" ? p.s : [String(p.yr)]);
    const all = P.map((p) => ["series", "type", "subject", "year"].flatMap((v) => keysOf(p, v)));
    const inG = (i, t) => all[i].includes(t),
      count = (t) => all.filter((a) => a.includes(t)).length;
    const years = [...new Set(P.map((p) => p.yr))].sort((a, b) => a - b).map(String);
    const list = () => (S.by !== "year" ? o.lists[S.by] : S.tag && !years.includes(S.tag) ? o.lists[S.kind] : years);
    let W = 0,
      H = 0,
      HH = 0,
      k = 1,
      slim = false,
      raf = 0,
      hubs = [],
      chips = [],
      dead = false,
      time = null,
      pack = null,
      prev = 0,
      ctop = 96,
      cw = 392;
    const plain = "border:0;background:none;padding:0;font:inherit;color:inherit;cursor:pointer;";
    root.textContent = "";
    root.style.position = "relative";
    const top = mk("div", ""),
      stage = mk("div", "position:relative;overflow:clip;touch-action:pan-y;user-select:none"),
      foot = mk("div", "");
    const svg = (z) => {
      const NS = "http://www.w3.org/2000/svg",
        s = doc.createElementNS(NS, "svg"),
        p = doc.createElementNS(NS, "path");
      s.setAttribute("aria-hidden", "true");
      s.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:" + z;
      p.setAttribute("fill", "none");
      s.append(p);
      stage.append(s);
      return p;
    };
    const base = svg(0),
      lit = svg(1);
    base.setAttribute("stroke", "var(--border-strong)");
    base.setAttribute("stroke-width", "1");
    lit.setAttribute("stroke", BLUE);
    lit.setAttribute("stroke-width", "2");
    root.append(top, stage, foot);
    const size = (p) =>
      S.by === "year"
        ? big(p)
          ? [time.big, time.big]
          : [time.u, time.u]
        : slim
          ? big(p)
            ? [160, 100]
            : far(p)
              ? [44, 44]
              : [58, 58]
          : big(p)
            ? p.lead
              ? [290, 181]
              : [220, 138]
            : far(p)
              ? [62, 62]
              : [92, 92];
    const nodes = P.map((p, i) => {
      const e = mk(
        "button",
        "position:absolute;left:0;top:0;padding:0;border:0;background:none;cursor:pointer;transform-origin:50% 50%;will-change:transform;font:inherit;color:" +
          INK,
      );
      e.type = "button";
      e.setAttribute("aria-label", p.t + (p.b ? ", " + p.b : ""));
      const pic = mk(
        "span",
        "display:block;width:100%;height:100%;background:var(--neutral--white) 50% " +
          (p.shot ? 0 : "50%") +
          "/cover no-repeat;box-shadow:0 0 0 1px rgba(34,71,99,.16)",
      );
      e.append(pic);
      // a highlight has two pictures: its screenshot, and its square thumbnail for the year view
      const sq = p.shot
        ? mk("span", "position:absolute;inset:0;background:var(--neutral--white) 50% 50%/cover no-repeat;opacity:0;transition:opacity .25s")
        : null;
      if (sq) e.append(sq);
      const b = p.b
        ? mk(
            "span",
            "position:absolute;left:0;top:-14px;transform-origin:0 50%;padding:1px 9px 0;font-size:1rem;line-height:1.45;font-weight:700;background:" +
              (p.b === "Award" ? BLUE : "var(--highlight)") +
              ";color:" +
              (p.b === "Award" ? "var(--neutral--white)" : INK),
            p.b,
          )
        : null;
      if (b) e.append(b);
      const c = mk(
        "span",
        "position:absolute;left:0;top:0;pointer-events:none;box-sizing:border-box;padding:6px 6px 0 0;background:var(--page-background);font-size:1rem;line-height:1.2;font-weight:600;display:none;overflow:hidden;-webkit-box-orient:vertical",
        p.t,
      );
      c.setAttribute("aria-hidden", "true");
      stage.append(e, c);
      const over = (v) => {
        if (v.pointerType !== "touch" && !drag && !S.mute && S.hov !== i) {
          S.hov = i;
          S.last = i;
          S.htag = null;
          look();
        }
      };
      e.addEventListener("pointerenter", over);
      e.addEventListener("pointermove", over);
      e.addEventListener("pointerleave", (v) => {
        if (v.pointerType !== "touch" && S.hov === i) {
          S.hov = -1;
          fade();
          look();
        }
      });
      e.addEventListener("focus", () => {
        S.hov = i;
        S.last = i;
        if (e.matches(":focus-visible") && !S.tag) {
          const q = layout().p[i];
          cam.tx = q[0];
          cam.ty = q[1];
          clamp();
        }
        look();
      });
      e.addEventListener("blur", () => {
        if (S.hov === i) {
          S.hov = -1;
          fade();
          look();
        }
      });
      e.addEventListener("click", (v) => {
        if (moved) return;
        if (S.tag && !inG(i, S.tag)) return showAll();
        S.last = i;
        S.hold = 0;
        if (S.pin === i) unpin(v);
        else {
          if (S.pin < 0) S.back = [cam.tx, cam.ty];
          S.pin = i;
          S.pinRight = !slim && card.style.left === "auto" && S.by !== "year";
          focusOn(i, v);
        }
        if (slim && S.pin < 0) S.hov = -1;
        look();
      });
      return { e, b, c, sq, pic, x: 0, y: 0, s: 1, o: 0, r: 0, tr: 0, m: 0, tm: 0, w: 0, h: 0, new: 1 };
    });
    const card = mk("div", ""),
      bar = mk("div", ""),
      tagc = mk("div", ""),
      tagRow = mk("div", "");
    card.setAttribute("aria-live", "polite");
    // the detail card shows only for a project pointed at, a chosen project or a chosen group. After the pointer leaves a project there is a short grace period, so the card can still be reached
    const seen = () => (S.hov >= 0 ? S.hov : S.hold && S.pin < 0 ? S.last : -1);
    const fade = () => {
      win.clearTimeout(S.wait);
      S.hold = 1;
      S.wait = win.setTimeout(() => {
        if (!dead && S.hold) {
          S.hold = 0;
          look();
        }
      }, 400);
    };
    const tleave = () => {
      win.clearTimeout(S.wait2);
      S.wait2 = win.setTimeout(
        () => {
          if (!dead && S.htag) {
            S.htag = null;
            look();
          }
        },
        S.htag && o.portals && o.portals[S.htag] && S.htag !== S.tag ? 400 : 0,
      );
    };
    card.addEventListener("pointerenter", () => {
      win.clearTimeout(S.wait);
      win.clearTimeout(S.wait2);
      if (S.pin >= 0) {
        S.hov = -1;
        look();
      }
    });
    card.addEventListener("pointerleave", () => {
      if (S.hold) fade();
      if (S.htag) tleave();
    });
    const layout = () => (S.by === "year" ? time : (slim ? o.phone : o.pos)[S.by]);
    const home = () => {
      cam.tx = S.by === "year" ? time.max : slim ? o.phone[S.by].p[o.first][0] : 0;
      cam.ty = 0;
      if (slim) clamp();
    };
    // on a phone, looking around stops 20px past the first and the last project
    const ends = () => {
      const L = layout(),
        x = L.p
          .flatMap((q, i) => [q[0] - nodes[i].w / 2, q[0] + nodes[i].w / 2])
          .concat(
            L.h.flatMap((h) => {
              const w = (h.k.length + 3) * 4.6 + 10;
              return [h.x - w, h.x + w];
            }),
          );
      return [Math.min(...x) - 20 + W / 2, Math.max(...x) + 20 - W / 2, 0];
    };
    const clamp = () => {
      const L = layout(),
        a = S.by === "year" ? [time.min, time.max, 0] : slim ? ends() : [-o.reach[0], o.reach[0], o.reach[1]];
      cam.tx = Math.max(a[0], Math.min(a[1], cam.tx));
      cam.ty = Math.max(-a[2], Math.min(a[2], cam.ty));
    };
    const depth = (p) => (S.by === "year" ? 1 : big(p) ? 1.3 : far(p) ? 0.6 : 1);
    // year view: one stack of squares per year, highlights larger, sized so every year fits the width
    // showcase height: 95svh less the sticky top bar; the year view only takes the height its chart needs
    // on a phone the detail card covers the bottom LAP pixels of the chart, so its title is seen without scrolling
    const LAP = 64;
    const NAV = () => parseFloat(win.getComputedStyle(doc.documentElement).getPropertyValue("--bar-height")) || 0,
      setH = () => {
        H = S.by === "year" ? time.H : HH;
        stage.style.height = H + "px";
      };
    const makeTime = () => {
      let Hy = slim ? HH : Math.max(812, HH);
      const pad = slim ? 20 : Math.max(20, W * 0.04, W / 2 - 1223.6),
        g0 = slim ? 8 : 12,
        bx = slim ? 1.3 : 1.55,
        bl = slim ? 20 : 24,
        tall = Math.max(...years.map((y) => o.order.filter((i) => String(P[i].yr) === y && !big(P[i])).length));
      let line = Hy - (slim ? 100 : 84);
      const tw = Math.min(540, W - pad * 2 - 416),
        free = W - pad * 2 - 440 - tw,
        lid = tw >= 540 ? 304 : tw >= 440 ? 345 : 385,
        room = line - (slim ? 24 : lid),
        cols = (u) =>
          years.map((y) => {
            const it = o.order.filter((i) => String(P[i].yr) === y),
              B = it.filter((i) => big(P[i])),
              A = it.filter((i) => !big(P[i])),
              b = Math.round(u * bx),
              nb = B.length > 3 ? 2 : 1;
            return { y, A, B, b, nb, w: B.length ? nb * b + (nb - 1) * g0 : u };
          });
      let u = slim ? 42 : Math.min(118, Math.floor((room + g0) / tall) - g0);
      const high = (u) => {
        const t = cols(u).map((c) => Math.ceil(c.B.length / c.nb) * (c.b + bl) + c.A.length * (u + g0));
        return Math.max(...t.map((v, i) => v + (i > t.length - 3 && free >= 230 ? 92 : lid)));
      };
      const vg = Math.max(o.gap[0], Math.min(o.gap[2], (W * o.gap[1]) / 100)),
        wide = (g) => cols(u).reduce((a, c) => a + c.w + g, -g);
      while (slim && u > 32 && Math.max(...cols(u).map((c) => Math.ceil(c.B.length / c.nb) * (c.b + bl) + c.A.length * (u + g0))) > line - 6) u--;
      while (!slim && u > 40 && (wide(Math.min(6, vg)) > W - pad * 2 || wide(vg) > 1900 || high(u) > line)) u--;
      if (!slim) {
        line = high(u);
        Hy = line + 84;
      }
      const C = cols(u),
        sum = C.reduce((a, c) => a + c.w, 0),
        gap = slim ? vg : Math.min(vg, (W - pad * 2 - sum) / (C.length - 1)),
        tot = sum + gap * (C.length - 1),
        p = [],
        h = [];
      let x = -tot / 2;
      C.forEach((c) => {
        const cx = x + c.w / 2,
          base = line - Hy / 2;
        let y = base;
        c.B.forEach((i, j) => {
          const row = Math.floor(j / c.nb),
            n = Math.min(c.nb, c.B.length - row * c.nb);
          p[i] = [cx + ((j % c.nb) - (n - 1) / 2) * (c.b + g0), base - row * (c.b + bl) - c.b / 2, 1];
        });
        if (c.B.length) y -= Math.ceil(c.B.length / c.nb) * (c.b + bl);
        c.A.forEach((i) => {
          p[i] = [cx, y - u / 2, 1];
          y -= u + g0;
        });
        h.push({ k: c.y, c: c.A.length + c.B.length, x: cx, y: base + 30 });
        x += c.w + gap;
      });
      const m = Math.max(0, tot / 2 - W / 2 + pad);
      time = { tight: u + gap < 80, H: Hy, p, h, min: -m, max: m, line, u, big: Math.round(u * bx) };
    };
    // chosen group: rows of equal height above and below its title, clear of the two cards; the rest makes room
    const makePack = () => {
      pack = null;
      if (!S.tag || S.by === "year") return;
      const hub = layout().h.find((q) => q.k === S.tag),
        pos = layout().p,
        G = o.order.filter((i) => inG(i, S.tag)),
        n = G.length,
        cx = W / 2,
        cy = H / 2,
        pad = slim ? 14 : Math.max(20, W * 0.04, W / 2 - 1223.6),
        cap = n > (slim ? 6 : 16) ? 0 : slim ? 36 : 42,
        gx = slim ? 10 : 22,
        gy = cap ? (slim ? 6 : 12) : slim ? 10 : 18,
        tt = slim ? 26 : 38;
      const box = (e) => {
          const a = e.getBoundingClientRect(),
            b = stage.getBoundingClientRect();
          return { l: a.left - b.left - 26, r: a.right - b.left + 26, t: a.top - b.top - 26, b: a.bottom - b.top + 26 };
        },
        no = slim
          ? []
          : [
              box(bar),
              ((c) => {
                if (S.by !== "year") c.b = Math.max(c.b, c.t + 300);
                return c;
              })(box(card)),
              { l: W - 480, r: W, t: 0, b: 96 },
            ];
      const ar = (i) => nodes[i].w / nodes[i].h;
      let best = null;
      for (let R = 1; R <= 4; R++) {
        for (let h = slim ? 100 : Math.round(124 * Math.max(0.9, k)); h >= 34; h -= 4) {
          const rows = [];
          for (let q = 0; q < R; q++)
            [-1, 1].forEach((d) => {
              const y = cy + d * (tt + q * (h + cap + gy)) + (d < 0 ? -h - cap : 14);
              if (y < (slim ? 10 + LAP / 2 : 24) || y + h + cap > H - (slim ? 10 + LAP / 2 : 14)) return;
              let l = pad,
                r = W - pad;
              no.forEach((b) => {
                if (y < b.b && y + h + cap > b.t) {
                  if ((b.l + b.r) / 2 < cx) l = Math.max(l, b.r);
                  else r = Math.min(r, b.l);
                }
              });
              rows.push({ y, l, r, max: Math.min(r - l, slim ? W : 800 * Math.max(0.9, k)), w: 0, it: [], d });
            });
          if (rows.length < R * 2) continue;
          const each = Math.ceil(n / rows.length);
          const srt = G.slice().sort((a, b) => ar(b) - ar(a));
          let ok = true;
          srt.forEach((i) => {
            const w = ar(i) * h,
              want = pos[i][1] < hub.y ? -1 : 1,
              c = rows
                .filter((q) => q.it.length < each && q.w + w + (q.it.length ? gx : 0) <= q.max)
                .sort((a, b) => a.it.length - b.it.length || (a.d === want ? 0 : 1) - (b.d === want ? 0 : 1) || Math.abs(a.y - cy) - Math.abs(b.y - cy))[0];
            if (!c) {
              ok = false;
              return;
            }
            c.w += w + (c.it.length ? gx : 0);
            c.it.push(i);
          });
          if (ok) {
            if (!best || h > best.h + 6) best = { h, rows };
            break;
          }
        }
      }
      if (!best) return;
      const { h, rows } = best;
      pack = { at: {}, cap, h, hub, a: 0, b: 0 };
      rows.forEach((q) => {
        q.it.sort((a, b) => pos[a][0] - pos[b][0]);
        let x = Math.max(q.l, Math.min(q.r - q.w, cx - q.w / 2));
        q.it.forEach((i) => {
          const w = ar(i) * h;
          pack.at[i] = [x + w / 2 - cx, q.y + h / 2 - cy, h / nodes[i].h];
          pack.a = Math.max(pack.a, Math.abs(x - cx), Math.abs(x + w - cx));
          pack.b = Math.max(pack.b, Math.abs(q.y - cy), Math.abs(q.y + h + cap - cy));
          x += w + gx;
        });
      });
      pack.a += 24;
      pack.b += 20;
    };
    // moves the other projects outward so none sits under the chosen group
    const room = (x, y, w, h) => {
      const cx = W / 2 + (pack.hub.x - cam.x) * k,
        cy = H / 2 + (pack.hub.y - cam.y) * k,
        a = pack.a + w / 2,
        b = pack.b + h / 2,
        dx = x - cx || 1,
        dy = y - cy || 1,
        m = Math.max(Math.abs(dx) / a, Math.abs(dy) / b),
        M = 1.5;
      if (m >= M) return [x, y];
      const f = (1 + (m / M) * (M - 1)) / m;
      return [cx + dx * f, cy + dy * f];
    };
    const aim = () => {
      if (!S.tag) return home();
      const q = layout().h.find((v) => v.k === S.tag);
      if (q) {
        cam.tx = q.x;
        cam.ty = S.by === "year" ? 0 : q.y + (slim ? LAP / 2 : 0);
        if (S.by === "year") clamp();
      }
    };
    // selecting a project brings it to the middle, clear of the cards; letting go returns to where the visitor was.
    // A gathered group and the year chart are already laid out clear of the cards, so they stay still
    const focusOn = (i, v) => {
      if (S.tag || (S.by === "year" && !slim)) return;
      const q = layout().p[i];
      cam.tx = q[0];
      cam.ty = S.by === "year" ? 0 : q[1];
      clamp();
      if (slim && S.by !== "year") cam.ty = Math.max(0, q[1] + nodes[i].h * (big(P[i]) ? 0.53 : 0.65) + (big(P[i]) ? 50 : 34) - (H / 2 - LAP));
      if (!slim) {
        const pad = Math.max(20, W * 0.04, W / 2 - 1223.6),
          need = Math.max(0, pad + 392 + 40 + nodes[i].w * k * 0.55 - W / 2);
        cam.tx += (S.pinRight ? need : -need) / k;
      }
      S.hov = -1;
      S.mute = v && v.pointerType !== "touch" && v.detail ? [v.clientX, v.clientY] : null;
      kick();
    };
    const unpin = (v) => {
      S.pin = -1;
      if (S.back && !S.tag) {
        [cam.tx, cam.ty] = S.back;
        S.hov = -1;
        S.mute = v && v.pointerType !== "touch" && v.detail ? [v.clientX, v.clientY] : null;
        kick();
      }
      S.back = null;
    };
    const showAll = () => {
      S.back = null;
      S.hold = 0;
      S.tag = S.htag = null;
      S.pin = S.hov = -1;
      home();
      makePack();
      makeBar();
      look();
    };
    const choose = (t) => {
      if (S.tag === t) return showAll();
      S.tag = t;
      S.back = null;
      S.hold = 0;
      S.pin = S.hov = -1;
      S.htag = null;
      makeBar();
      look();
      aim();
      makePack();
      kick();
    };
    const stepTo = (d) => {
      const l = list(),
        i = l.indexOf(S.tag);
      const t = i < 0 ? (S.by === "year" ? l[l.length - 1] : l[d > 0 ? 0 : l.length - 1]) : l[(i + d + l.length) % l.length];
      S.tag = null;
      choose(t);
    };
    const makeHubs = () => {
      hubs.forEach((h) => h.e.remove());
      hubs = layout().h.map((h) => {
        const tight = S.by === "year" && time.tight,
          e = mk(
            "button",
            plain +
              "position:absolute;left:0;top:0;z-index:6;padding:" +
              (tight ? "2px 1px 0" : "4px 10px 2px") +
              ";min-height:44px;white-space:nowrap;background:var(--page-background);color:" +
              BLUE +
              ";font-weight:800;line-height:1.2;font-size:" +
              (slim || tight ? "1.0625rem" : "1.44rem"),
          );
        e.type = "button";
        e.append(h.k + " ", mk("span", "font-weight:500;color:" + MUTE + (tight ? ";display:block" : ""), h.c));
        e.setAttribute("aria-label", h.k + ", " + h.c + " projects");
        e.addEventListener("pointerenter", (v) => {
          if (v.pointerType !== "touch" && !drag && !S.mute) {
            win.clearTimeout(S.wait2);
            S.htag = h.k;
            look();
          }
        });
        e.addEventListener("pointerleave", tleave);
        e.addEventListener("click", () => {
          if (!moved) choose(h.k);
        });
        stage.append(e);
        return { e, h, x: 0, y: 0 };
      });
    };
    const btn = (t, on, f) => {
      const b = mk(
        "button",
        plain +
          "min-height:44px;font-weight:" +
          (on ? 800 : 500) +
          ";color:" +
          (on ? BLUE : INK) +
          ";text-decoration:" +
          (on ? "underline" : "none") +
          ";text-decoration-thickness:3px;text-underline-offset:7px",
        t,
      );
      b.type = "button";
      if (on !== null) b.setAttribute("aria-pressed", on);
      b.addEventListener("click", f);
      return b;
    };
    const makeBar = () => {
      const act = root.getRootNode().activeElement,
        keep = act && act.dataset ? act.dataset.k : null;
      bar.textContent = "";
      const st = mk("div", "display:flex;align-items:center;gap:0 8px;height:58px"),
        l = list(),
        i = l.indexOf(S.tag);
      st.setAttribute("role", "group");
      st.setAttribute("aria-label", "Step through groups");
      const arrow = (t, a, d) => {
        const b = mk(
          "button",
          plain +
            "box-sizing:border-box;flex:none;width:44px;height:44px;border-radius:50%;border:2px solid " +
            BLUE +
            ";color:" +
            BLUE +
            ";background:var(--neutral--white);font-size:1.44rem;line-height:1;font-weight:700",
          t,
        );
        b.type = "button";
        b.dataset.k = a;
        b.setAttribute("aria-label", a);
        b.addEventListener("click", () => stepTo(d));
        return b;
      };
      const mid = mk("div", "flex:1;min-width:0;text-align:center;line-height:1.2");
      mid.setAttribute("aria-live", "polite");
      if (i < 0)
        mid.append(
          mk("div", "font-weight:700;font-size:1.2rem", "Step through " + (S.by === "series" ? "series" : NAMES[S.by].toLowerCase() + "s")),
          mk(
            "div",
            "font-size:1rem;color:" + MUTE,
            S.by === "year" ? (slim ? "or swipe sideways" : "oldest to newest") : slim ? "or swipe to look around" : "or drag to look around",
          ),
        );
      else mid.append(mk("div", "font-weight:800;font-size:" + (slim ? "1.0625rem" : "1.2rem") + ";white-space:nowrap;color:" + BLUE, S.tag));
      st.append(arrow("\u2190", "Previous group", -1), mid, arrow("\u2192", "Next group", 1));
      const rs = btn("Back to overview", null, showAll);
      rs.dataset.k = "all";
      rs.style.fontWeight = 700;
      rs.style.color = rs.style.textDecoration = rs.style.textDecorationThickness = rs.style.textUnderlineOffset = "";
      rs.className = "showcase-back";
      rs.style.whiteSpace = "nowrap";
      rs.style.minHeight = "28px";
      rs.style.padding = "0 8px";
      if (i >= 0) {
        const n = mk("div", "font-size:1rem;color:" + MUTE, i + 1 + " of " + l.length + " \u00b7");
        n.append(rs);
        mid.append(n);
      }
      const a = mk("div", "display:flex;flex-wrap:wrap;gap:0 12px;justify-content:space-between;align-items:center");
      a.setAttribute("role", "group");
      a.setAttribute("aria-label", "Group projects by");
      a.append(mk("span", "color:" + MUTE, "Group by"));
      Object.keys(NAMES).forEach((v) => {
        const b = btn(NAMES[v], S.by === v, () => {
          S.by = v;
          S.back = null;
          S.hold = 0;
          S.tag = S.htag = null;
          S.pin = S.hov = -1;
          setH();
          home();
          makePack();
          sizes();
          makeHubs();
          makeChips();
          makeBar();
          place();
          look();
        });
        b.dataset.k = v;
        a.append(b);
      });
      bar.append(a, st);
      (slim ? bar : tagc).append(tagRow);
      if (keep) {
        const f = [...bar.querySelectorAll("button")].find((b) => b.dataset.k === (keep === "all" ? "Next group" : keep));
        if (f) f.focus({ preventScroll: true });
      }
    };
    const makeChips = () => {
      tagRow.textContent = "";
      chips = [];
      tagRow.style.display = S.by === "year" && !slim ? "flex" : "none";
      tagc.style.display = S.by === "year" ? "" : "none";
      if (S.by !== "year") return;
      const g = mk("div", "display:flex;gap:0 12px;justify-content:space-between;align-items:center;width:100%");
      g.setAttribute("role", "group");
      g.setAttribute("aria-label", "Tags to show");
      g.append(mk("span", "color:" + MUTE, "Tag by"));
      ["series", "type", "subject"].forEach((v) =>
        g.append(
          btn(NAMES[v], S.kind === v, () => {
            S.kind = v;
            S.tag = S.htag = null;
            makePack();
            makeChips();
            makeBar();
            look();
          }),
        ),
      );
      tagRow.append(g);
      o.lists[S.kind].forEach((t) => {
        const e = mk(
          "button",
          plain +
            "flex:none;min-height:32px;padding:1px 11px 0;border-radius:99px;background:var(--surface-tint);color:" +
            INK +
            ";font-size:1rem;font-weight:600;white-space:nowrap",
          t,
        );
        e.type = "button";
        e.addEventListener("pointerenter", (v) => {
          if (v.pointerType !== "touch") {
            win.clearTimeout(S.wait2);
            S.htag = t;
            look();
          }
        });
        e.addEventListener("pointerleave", tleave);
        e.addEventListener("focus", () => {
          if (e.matches(":focus-visible")) {
            S.htag = t;
            look();
          }
        });
        e.addEventListener("blur", () => {
          S.htag = null;
          look();
        });
        e.addEventListener("click", () => choose(t));
        tagRow.append(e);
        chips.push({ e, t });
      });
    };
    const goal = () => {
      const hv = seen(),
        t = hv < 0 ? S.htag || S.tag : S.tag,
        a = hv >= 0 ? hv : t ? -1 : S.pin,
        ka = a >= 0 ? keysOf(P[a], S.by === "year" ? S.kind : S.by) : [],
        yr = S.by === "year",
        z = yr ? 1 : k,
        L = layout(),
        cur = S.pin;
      nodes.forEach((n, i) => {
        const p = P[i],
          g = pack && pack.at[i],
          d = depth(p);
        let x,
          y,
          s,
          op = 1,
          cap;
        const q = L.p[i];
        x = W / 2 + (q[0] - cam.x) * z - (yr ? 0 : par.x * d);
        y = H / 2 + (q[1] - cam.y) * z - (yr ? 0 : par.y * d);
        s = yr ? 1 : z;
        cap = big(p) && !yr ? 1 : 0;
        if (g) {
          x = W / 2 + (pack.hub.x - cam.x) * k + g[0];
          y = H / 2 + (pack.hub.y - cam.y) * k + g[1];
          s = g[2];
          cap = pack.cap ? 1 : 0;
          if (hv === i) s *= pack.cap ? 1.06 : 1.2;
          else if (S.pin === i) s *= pack.cap ? 1.06 : 1.12;
        } else {
          if (pack) [x, y] = room(x, y, n.w * s, n.h * s + (cap ? 34 : 0));
          const on = t ? inG(i, t) || a === i : a < 0 || a === i || all[i].some((q2) => ka.includes(q2));
          if (!on && S.pin !== i) op = 0.2;
          if (hv === i) s = yr ? 1.15 : Math.max(s, big(p) ? s * 1.06 : Math.min(150 / n.w, s * 2));
          else if (S.pin === i) s *= yr ? 1.15 : big(p) ? 1.06 : 1.3;
        }
        n.tx = x;
        n.ty = y;
        n.ts = s;
        n.to = op;
        n.cap = cap;
        n.sel = cur === i || hv === i;
        n.tr = n.sel ? 1 : 0;
        if (n.sel) {
          n.tm = S.pin === i ? 0 : 1;
          if (n.r < 0.02) n.m = n.tm;
        }
        const zi = a === i ? 30 : S.pin === i ? 29 : g ? 21 : big(p) ? 5 : far(p) ? 2 : 3;
        if (n.z !== zi) {
          n.z = zi;
          n.e.style.zIndex = n.c.style.zIndex = zi;
        }
        const hit = op > 0.1;
        if (n.hit !== hit) {
          n.hit = hit;
          n.e.style.pointerEvents = hit ? "" : "none";
          n.e.style.visibility = hit ? "" : n.e.style.visibility;
          n.e.tabIndex = hit ? 0 : -1;
        }
      });
      return { a, t, ka };
    };
    const step = (now) => {
      raf = 0;
      if (dead) return;
      const dt = Math.min(50, now - prev || 16);
      prev = now;
      const e = still ? 1 : 1 - Math.exp(-dt / 105);
      let busy = false;
      const mv = (c, a, b, eps) => {
        const d = c[b] - c[a];
        if (Math.abs(d) < eps) c[a] = c[b];
        else {
          c[a] += d * e;
          busy = true;
        }
      };
      mv(cam, "x", "tx", 0.3);
      mv(cam, "y", "ty", 0.3);
      mv(par, "x", "tx", 0.2);
      mv(par, "y", "ty", 0.2);
      const { a, t, ka } = goal(),
        yr = S.by === "year",
        z = yr ? 1 : k;
      nodes.forEach((n) => {
        if (n.new) {
          n.x = n.tx;
          n.y = n.ty;
          n.s = n.ts;
          n.o = n.to;
          n.new = 0;
        }
        mv(n, "x", "tx", 0.2);
        mv(n, "y", "ty", 0.2);
        mv(n, "s", "ts", 0.003);
        mv(n, "o", "to", 0.01);
        mv(n, "r", "tr", 0.01);
        mv(n, "m", "tm", 0.01);
        n.e.style.transform = "translate(" + (n.x - n.w / 2) + "px," + (n.y - n.h / 2) + "px) scale(" + n.s + ")";
        n.e.style.opacity = n.o;
        n.e.style.visibility = n.o < 0.02 ? "hidden" : "";
        if (n.sq) n.sq.style.opacity = yr ? 1 : 0;
        if (n.b) n.b.style.transform = "scale(" + Math.min(1.7, 1 / n.s) + ")";
        // border: blue = selected, lime with a thin dark edge = pointed at; width and colour ease between the two
        const rw = (v) => ((v * n.r) / n.s).toFixed(2) + "px ",
          mx = (u, v) => Math.round(u + (v - u) * n.m),
          ring =
            n.r > 0.01
              ? "0 0 0 " +
                rw(2) +
                "var(--page-background),0 0 0 " +
                rw(6) +
                "rgb(" +
                mx(13, 231) +
                "," +
                mx(85, 245) +
                "," +
                mx(150, 66) +
                "),0 0 0 " +
                rw(6 + 1.5 * n.m) +
                INK
              : "";
        if (n.ring !== ring) {
          n.ring = ring;
          n.e.style.boxShadow = ring;
        }
        const c = n.cap && n.o > 0.02;
        if (c) {
          n.c.style.width = Math.max(n.w * n.s, 56) + "px";
          n.c.style.transform = "translate(" + (n.x - (n.w * n.s) / 2) + "px," + (n.y + (n.h * n.s) / 2 + (1 + 7 * n.r)) + "px)";
          n.c.style.opacity = n.o;
          if (pack && n.z >= 20) {
            n.c.style.webkitLineClamp = 2;
            n.c.style.fontSize = "15px";
          } else {
            n.c.style.webkitLineClamp = 3;
            n.c.style.fontSize = "16px";
          }
        }
        if (n.cs !== c) {
          n.cs = c;
          n.c.style.display = c ? "-webkit-box" : "none";
        }
      });
      let A = "",
        B = "";
      const at = {},
        f = (v) => v.toFixed(1);
      hubs.forEach((h) => {
        h.x = W / 2 + (h.h.x - cam.x) * z - (yr || pack ? 0 : par.x);
        h.y = H / 2 + (h.h.y - cam.y) * z - (yr || pack ? 0 : par.y);
        const me = pack && h.h.k === S.tag;
        if (pack && !me) [h.x, h.y] = room(h.x, h.y, 150, 44);
        const on = t ? (yr && !years.includes(t)) || h.h.k === t : a < 0 || yr || ka.includes(h.h.k);
        h.e.style.opacity = on ? 1 : S.tag ? 0.45 : 0.25;
        h.e.style.zIndex = me ? 22 : 6;
        h.e.style.transform = "translate(" + h.x + "px," + h.y + "px) translate(-50%,-50%) scale(" + (me && !slim ? 1.25 : 1) + ")";
        at[h.h.k] = h;
      });
      if (yr) {
        A =
          "M" +
          f(W / 2 + time.p.reduce((u, q) => Math.min(u, q[0]), 0) - cam.x - 60) +
          " " +
          (time.line + 1) +
          "H" +
          f(W / 2 + time.p.reduce((u, q) => Math.max(u, q[0]), 0) - cam.x + 90);
        const ty = t && !years.includes(t) ? t : !t && a >= 0 ? ka[0] : null;
        if (ty) {
          const M = nodes
            .map((n, i) => [n, i])
            .filter((q) => inG(q[1], ty))
            .map((q) => q[0])
            .sort((u, v) => u.x - v.x || u.y - v.y);
          M.forEach((n, i) => {
            if (!i) B += "M" + f(n.x) + " " + f(n.y);
            else {
              const q = M[i - 1],
                m = (n.x - q.x) / 2;
              B += "C" + f(q.x + m) + " " + f(q.y) + " " + f(n.x - m) + " " + f(n.y) + " " + f(n.x) + " " + f(n.y);
            }
          });
        }
        chips.forEach((c) => {
          const on = S.tag === c.t || c.t === t || (a >= 0 && all[a].includes(c.t));
          c.e.style.background = on ? BLUE : "var(--surface-tint)";
          c.e.style.color = on ? "var(--neutral--white)" : INK;
          c.e.setAttribute("aria-pressed", S.tag === c.t);
        });
      } else
        P.forEach((p, i) => {
          const n = nodes[i];
          if (n.o < 0.05) return;
          keysOf(p, S.by).forEach((q) => {
            const h = at[q],
              d = "M" + f(n.x) + " " + f(n.y) + "L" + f(h.x) + " " + f(h.y);
            if (S.tag ? q === S.tag : t ? q === t : i === a) B += d;
            else A += d;
          });
        });
      base.style.opacity = yr || (a < 0 && !t) ? 1 : 0.35;
      lit.setAttribute("stroke-width", yr ? 3 : pack ? 1.5 : 2);
      base.setAttribute("d", A);
      lit.setAttribute("d", B);
      if (busy) kick();
    };
    const kick = () => {
      if (!raf && !dead) {
        prev = 0;
        raf = win.requestAnimationFrame((n) => {
          prev = n - 16;
          step(n);
        });
      }
    };
    const look = () => {
      if (S.htag || S.pin >= 0) S.hold = 0;
      const hv = seen(),
        t = hv < 0 ? S.htag || (S.pin < 0 ? S.tag : null) : null,
        p = P[hv >= 0 ? hv : S.pin >= 0 ? S.pin : S.last],
        vis = !!t || hv >= 0 || S.pin >= 0;
      card.style.display = slim && !vis ? "none" : "";
      card.style.visibility = vis ? "visible" : "hidden";
      card.style.opacity = vis ? 1 : 0;
      card.style.pointerEvents = vis ? "" : "none";
      card.style.transform = vis || still ? "none" : "translateY(8px)";
      card.style.transition = still ? "none" : "opacity .2s,transform .2s,visibility .2s";
      if (vis) card.textContent = "";
      const link = (x, u) => {
        const l = mk("a", "margin-top:var(--space-sm)", x);
        l.className = "button";
        l.insertAdjacentHTML(
          "beforeend",
          '<svg class="icon-external" viewBox="0 0 12 12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" d="M2.6 9.4 9.4 2.6M3 2.6h6.4V9"></path></svg>',
        );
        l.href = u;
        return l;
      };
      if (!vis);
      else if (t)
        card.append(
          mk("p", "margin:0;font-size:1.44rem;line-height:1.15;font-weight:800;color:" + BLUE, t),
          mk(
            "p",
            "margin:6px 0 0;font-size:1.0625rem",
            count(t) +
              (count(t) === 1 ? " project. " : " projects. ") +
              (S.tag === t
                ? (slim ? "Tap" : "Point to") + " a project for details, or " + (slim ? "tap" : "click") + " an empty space to go back."
                : (slim ? "Tap" : "Click") + (S.by === "year" ? " to keep them highlighted." : " to bring them together.")),
          ),
          ...(o.portals && o.portals[t] ? [link("Visit series", o.portals[t])] : []),
        );
      else {
        card.append(mk("p", "margin:0;font-size:1.44rem;line-height:1.15;font-weight:800;color:" + BLUE, p.t));
        if (p.z) {
          const c = mk("p", "margin:3px 0 0;font-size:1rem;line-height:1.35", p.z);
          c.lang = "zh-Hant";
          card.append(c);
        }
        card.append(
          mk("p", "margin:8px 0 0;font-size:1.0625rem;line-height:1.35", p.l),
          mk("p", "margin:8px 0 0;font-size:1rem;line-height:1.4;color:" + MUTE, [p.d, p.g, p.y.concat(p.s).join(", ")].filter(Boolean).join(" \u00b7 ")),
          link("Visit project", p.u),
        );
      }
      // the card sits under the Step through control, near the top so it is seen without scrolling. It moves under the See all button when it would cover the project it describes
      if (vis && !slim) {
        const yr = S.by === "year",
          pad = Math.max(20, W * 0.04, W / 2 - 1223.6),
          i = hv >= 0 ? hv : yr ? S.pin : -1;
        card.style.width = "392px";
        let right = !yr && !S.tag && S.pin >= 0 && S.pinRight;
        if (i >= 0 && (yr || i !== S.pin)) {
          const n = nodes[i],
            g = pack && pack.at[i],
            q = layout().p[i],
            z = yr ? 1 : k,
            s = yr ? 1.15 : Math.max(k, big(P[i]) ? k * 1.06 : Math.min(150 / n.w, k * 2)),
            x = g ? n.x : W / 2 + (q[0] - cam.tx) * z,
            y = g ? n.y : H / 2 + (q[1] - cam.ty) * z,
            a = (g ? n.w * n.s : n.w * s) / 2 + 10,
            b = (g ? n.h * n.s : n.h * s) / 2 + 10;
          right = x - a < pad + 392 && y + b > 256 && y - b < 256 + card.offsetHeight;
        }
        card.style.width = (right ? cw : 392) + "px";
        card.style.left = right ? "auto" : pad + "px";
        card.style.right = right ? pad + "px" : "auto";
        card.style.top = (right ? ctop : 256) + "px";
      }
      nodes.forEach((n, i) => n.e.setAttribute("aria-pressed", S.pin === i));
      hubs.forEach((h) => h.e.setAttribute("aria-pressed", S.tag === h.h.k));
      kick();
    };
    let drag = null,
      moved = false;
    stage.addEventListener("pointerdown", (e) => {
      moved = false;
      if (e.button || card.contains(e.target) || bar.contains(e.target) || tagc.contains(e.target)) return;
      drag = { x: e.clientX, y: e.clientY, cx: cam.tx, cy: cam.ty, id: e.pointerId };
    });
    stage.addEventListener("click", (e) => {
      if (moved || e.target !== stage) return;
      if (S.tag) showAll();
      else if (S.pin >= 0) {
        unpin(e);
        S.hold = 0;
        look();
      }
    });
    root.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && S.tag) showAll();
    });
    const move = (e) => {
      if (S.mute && Math.hypot(e.clientX - S.mute[0], e.clientY - S.mute[1]) > 4) S.mute = null;
      if (drag && e.pointerId === drag.id) {
        const dx = e.clientX - drag.x,
          dy = e.clientY - drag.y;
        if (!moved && Math.hypot(dx, dy) > 6) {
          moved = true;
          S.back = null;
          S.hov = -1;
          S.hold = 0;
          S.htag = null;
          look();
          stage.style.cursor = "grabbing";
        }
        if (moved) {
          const z = S.by === "year" ? 1 : k;
          cam.tx = drag.cx - dx / z;
          cam.ty = drag.cy - dy / z;
          if (!S.tag || S.by === "year") clamp();
          kick();
        }
        return;
      }
      if (e.pointerType === "mouse" && !still && !slim && S.by !== "year") {
        const r = stage.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
        par.tx = ((e.clientX - r.left) / r.width - 0.5) * 32;
        par.ty = ((e.clientY - r.top) / r.height - 0.5) * 20;
        kick();
      }
    };
    const up = () => {
      drag = null;
      stage.style.cursor = "grab";
      win.setTimeout(() => {
        moved = false;
      }, 0);
    };
    win.addEventListener("pointermove", move);
    win.addEventListener("pointerup", up);
    win.addEventListener("pointercancel", up);
    const sizes = () =>
      nodes.forEach((n, i) => {
        [n.w, n.h] = size(P[i]);
        n.e.style.width = n.w + "px";
        n.e.style.height = n.h + "px";
      });
    const PADS = "max(20px,4vw,50vw - 1223.6px)",
      CARD = "box-sizing:border-box;border-radius:var(--radius-md);border:1px solid var(--primary--border);box-shadow:var(--shadow-card);";
    const place = () => {
      if (slim) return;
      const yr = S.by === "year",
        pad = Math.max(20, W * 0.04, W / 2 - 1223.6),
        bw = 392,
        tw = Math.min(540, W - pad * 2 - bw - 24),
        sp = W - pad * 2 - bw - tw - 48;
      ctop = yr && sp < 300 ? 320 : 96;
      tagc.style.left = pad + bw + 24 + "px";
      tagc.style.width = tw + "px";
      tagc.style.display = yr ? "" : "none";
      card.style.cssText = CARD + "position:absolute;z-index:33;background:var(--surface-tint);padding:22px 26px 24px;left:" + pad + "px;top:256px;width:392px";
      cw = yr ? (sp < 300 ? 330 : Math.min(420, sp)) : 392;
    };
    // phone layout: follow the page's own CSS switch (1000px), so that the heading and the showcase always change together
    const band = root.closest(".showcase").querySelector(".showcase-top"),
      small = () => win.getComputedStyle(band).position === "static";
    const fit = () => {
      const w = root.clientWidth,
        v = win.innerHeight,
        sm = small();
      if (!w) return;
      const n = sm
        ? Math.max(388, Math.min(470, (v >= 400 && v <= 1100 ? v : 664) - 247))
        : Math.max(600, Math.round((v >= (o.alone || 500) && v <= 2200 ? v : o.h) * 0.95 - NAV()));
      if (w === W && sm === slim && (n === HH || slim)) return;
      /* on a phone the browser bar changes the height while scrolling: keep the layout still */ W = w;
      HH = H = n;
      const was = slim;
      slim = sm;
      k = slim ? 1 : Math.max(0.72, Math.min(1.4, W / 1440, H / 900));
      stage.style.cursor = "grab";
      makeTime();
      setH();
      sizes();
      if (was !== slim)
        nodes.forEach((q) => {
          q.new = 1;
        });
      tagRow.style.cssText =
        "display:none;flex-wrap:wrap;gap:6px;align-items:center;font-size:1.0625rem;padding-top:6px;border-top:1px solid var(--primary--border)";
      if (slim) {
        top.append(bar);
        foot.append(card);
        bar.style.cssText =
          CARD + "display:grid;gap:8px;margin:16px max(20px,4vw) 0;padding:12px 16px 14px;background:var(--page-background);font-size:1.0625rem";
        card.style.cssText =
          CARD + "position:relative;z-index:33;margin:-" + LAP + "px max(20px,4vw) 32px;padding:16px 20px 22px;background:var(--surface-tint)";
      } else {
        stage.append(card, bar, tagc);
        tagRow.style.cssText = "flex-wrap:wrap;gap:6px;align-items:center;font-size:1.0625rem";
        tagc.style.cssText = CARD + "position:absolute;z-index:33;top:96px;padding:14px 22px 18px;background:var(--page-background)";
        bar.style.cssText =
          CARD +
          "position:absolute;z-index:33;left:" +
          PADS +
          ";top:96px;width:392px;display:grid;gap:8px;padding:14px 22px 18px;background:var(--page-background);font-size:1.0625rem";
        place();
      }
      home();
      makeHubs();
      makeChips();
      makeBar();
      look();
      aim();
      makePack();
      cam.x = cam.tx;
      cam.y = cam.ty;
      nodes.forEach((q) => {
        q.new = 1;
      });
    };
    // pictures load when the showcase is about to come into view
    const pictures = () =>
      nodes.forEach((n, i) => {
        const p = P[i];
        if (n.sq) {
          show(n.sq, p.thumbs);
          show(n.pic, [p.shot].concat(p.thumbs));
        } else show(n.pic, p.thumbs);
      });
    if ("IntersectionObserver" in win) {
      const io = new win.IntersectionObserver(
        (q) => {
          if (q.some((v) => v.isIntersecting)) {
            io.disconnect();
            pictures();
          }
        },
        { rootMargin: "900px 0px" },
      );
      io.observe(root);
    } else pictures();
    const ro = new win.ResizeObserver(fit);
    ro.observe(root);
    win.addEventListener("resize", fit);
    fit();
    return () => {
      dead = true;
      ro.disconnect();
      win.cancelAnimationFrame(raf);
      win.removeEventListener("resize", fit);
      win.removeEventListener("pointermove", move);
      win.removeEventListener("pointerup", up);
      win.removeEventListener("pointercancel", up);
      root.textContent = "";
    };
  }

  window.dssShowcase = (root, data, options) => {
    if (!data.projects.length) return null;
    const o = arrange(data, window.SHOWCASE_LAYOUT),
      at = (folder, name) => folder + encodeURIComponent(name);
    o.P.forEach((p) => {
      if (p.shot) p.shot = at(options.highlights, p.shot);
      // small copy first (same name, .webp), then the file itself, so a new thumbnail works before a small copy is made
      p.thumbs = p.thumbs ? [at(options.projects, p.thumbs.replace(/\.\w+$/, "") + ".webp"), at(options.projects, p.thumbs)] : [];
    });
    return draw(root, o);
  };
})();
