/* Scrolling into and out of the showcase.
 *
 * The page rests in three places: above the showcase, on it, and just below it. Between them, in both directions, it first
 * resists a little, then lets go and slides to the next resting place. The rest of the page scrolls normally, and nothing
 * moves unless the visitor scrolls. Visitors who ask for reduced motion get normal scrolling.
 *
 * Not CSS scroll snap: in tests that moved the page by itself in tall windows, and a mouse wheel could not leave the showcase.
 *
 * friction     share of the scroll that is held back while the page resists
 * pull         how far to scroll, in pixels, before it lets go
 * slideTop     length of the slide at the top of the showcase, in thousandths of a second
 * slideBottom  the same, at the bottom
 * start        phones: how much of the showcase is on the screen when the page starts to resist */
(function () {
  const COMPUTER = { friction: 0.55, pull: 120, slideTop: 550, slideBottom: 1000 };
  const PHONE = { friction: 0.65, pull: 180, slideTop: 600, slideBottom: 850, start: 0.5 };

  function glide(sec, root) {
    const doc = sec.ownerDocument,
      win = doc.defaultView,
      html = doc.documentElement,
      on = [];
    if (win.matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
    const band = sec.querySelector(".showcase-top"),
      phone = () => win.getComputedStyle(band).position === "static"; // the phone version of the showcase, also on tablets
    const set = (k) => (phone() ? PHONE : COMPUTER)[k];
    const TOP = () => parseFloat(win.getComputedStyle(html).getPropertyValue("--bar-height")) || 0, // height of the bar that stays at the top, set in css/nav-footer.css
      DRAG = () => 1 - set("friction"), // how much of the scroll gets through while the page resists
      GIVE = () => set("pull"), // how far to scroll, in pixels, before it lets go
      SLIDE_TOP = () => set("slideTop"),
      SLIDE_BOTTOM = () => set("slideBottom"), // how long the slide takes at the top and the bottom of the showcase, in thousandths of a second
      START = () => PHONE.start, // phones: how much of the showcase is on the screen when the page starts to resist
      TAIL = 325; // touch: how slowly a flick fades
    // the resting places, as scroll positions. If the showcase is taller than the window, its lower part (from `end`) can be read first
    const places = () => {
      const y = win.scrollY,
        v = win.innerHeight,
        p = phone(),
        max = html.scrollHeight - v,
        bottom = y + sec.getBoundingClientRect().bottom;
      const r = sec.getBoundingClientRect(),
        bar = TOP(),
        top = p ? bar + 8 : bar,
        show = y + (p ? root : sec).getBoundingClientRect().top - top;
      return {
        above: Math.max(0, p ? Math.min(show - 40, y + r.top + r.height * START() - v) : show + top - v),
        show,
        end: Math.max(show, bottom - v),
        below: Math.min(max, bottom - bar),
      };
    };
    const goal = (y, down) => {
      if (html.scrollHeight <= win.innerHeight + 50) return null;
      const s = places();
      if (down) return y >= s.above - 1 && y < s.show - 3 ? s.show : y >= s.end - 3 && y < s.below - 3 ? s.below : null;
      return y <= s.below + 1 && y > s.end + 3 ? s.end : y <= s.show + 3 && y > s.above + 3 ? s.above : null;
    };
    let mode = "free",
      down = true,
      pulled = 0,
      pos = 0,
      start = 0,
      to = 0,
      frame = 0,
      timer = 0,
      rest = 0,
      low = 0,
      landed = 0,
      last = win.scrollY,
      keys = false,
      fling = false,
      rate = 0,
      seen = 0,
      finger = null;
    const go = (y) => {
      pos = y;
      win.scrollTo({ top: y, behavior: "instant" });
    };
    // while held, the page moves only as this script says: the tail of a trackpad scroll cannot push it on
    const hold = (v) => {
      html.style.overflow = v ? "hidden" : "";
      html.style.scrollbarGutter = v ? "stable" : "";
    };
    const free = () => {
      win.clearTimeout(rest);
      win.cancelAnimationFrame(frame);
      mode = "free";
      last = win.scrollY;
      hold(false);
    };
    const later = (f, ms) => {
      win.clearTimeout(rest);
      rest = win.setTimeout(f, ms);
    };
    const slide = (name, target, ms, then) => {
      win.clearTimeout(rest);
      win.cancelAnimationFrame(frame);
      mode = name;
      hold(true);
      const from = win.scrollY,
        by = target - from,
        t0 = win.performance.now();
      const step = (t) => {
        const p = Math.max(0, Math.min(1, (t - t0) / ms));
        go(from + by * (1 - Math.pow(1 - p, 3)));
        if (p < 1) frame = win.requestAnimationFrame(step);
        else then(t);
      };
      frame = win.requestAnimationFrame(step);
    };
    const land = () => {
      pulled = 0;
      const from = win.scrollY,
        ms = Math.min(from, to) < places().show - 3 ? SLIDE_TOP() : SLIDE_BOTTOM();
      slide("land", to, ms * Math.max(0.4, Math.min(1, Math.abs(to - from) / 200)), (t) => {
        mode = "tail";
        landed = t;
        later(free, 100);
      });
    };
    // not pulled far enough: at the top of the page and on the showcase, ease back into place. The pull so far still counts
    const back = () => {
      const s = places(),
        home = [0, s.show].find((p) => Math.abs(p - start) <= 3);
      if (home == null || Math.abs(win.scrollY - home) < 1) free();
      else slide("back", home, 240, free);
    };
    const grab = (y, d) => {
      const t = goal(y, d);
      if (t == null) return false;
      if (d !== down) pulled = 0;
      down = d;
      to = t;
      start = y;
      pos = win.scrollY;
      mode = "drag";
      hold(true);
      return true;
    };
    // a pixels of scrolling while the page resists
    const pull = (a) => {
      pulled += a;
      const left = Math.abs(to - pos);
      go(pos + (down ? 1 : -1) * Math.min(a * DRAG(), left));
      if (pulled >= GIVE() || left < 4) land();
    };
    // touch: once the finger is off, the flick goes on by itself, against the same resistance as the tail of a trackpad swipe
    const coast = (v) => {
      win.clearTimeout(rest);
      win.cancelAnimationFrame(frame);
      let at = win.performance.now();
      const step = (t) => {
        const ms = Math.max(0, Math.min(40, t - at));
        at = t;
        const a = v * ms;
        v *= Math.exp(-ms / TAIL);
        if (a) pull(a);
        if (mode !== "drag") return;
        if (v < 0.04) back();
        else frame = win.requestAnimationFrame(step);
      };
      frame = win.requestAnimationFrame(step);
    };
    const wheel = (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY) return;
      const v = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? win.innerHeight : 1),
        a = Math.abs(v),
        d = v > 0,
        was = low;
      low = low ? Math.min(low * 1.02 + 0.2, low * 0.6 + a * 0.4) : a;
      const own = e.cancelable;
      if (mode === "land") {
        if (own) e.preventDefault();
        return;
      }
      // after landing: ignore the fading tail, but let a new push through at once
      if (mode === "tail") {
        if (d === down && a <= was * 1.5 + 6 && win.performance.now() - landed < 1500) {
          if (own) e.preventDefault();
          later(free, 100);
          return;
        }
        free();
      }
      if (mode === "back") {
        win.cancelAnimationFrame(frame);
        mode = "drag";
        pos = win.scrollY;
      }
      if (mode === "drag" && d !== down) {
        pulled = 0;
        free();
      }
      // if the browser has already moved the page for this event, do not move it twice
      if (mode === "free") {
        if (finger || !grab(win.scrollY, d)) return;
        if (!own) {
          later(back, 140);
          return;
        }
      }
      if (own) e.preventDefault();
      pull(a);
      if (mode === "drag") later(back, 140);
    };
    const add = (t, f, passive = true) => {
      win.addEventListener(t, f, { passive });
      on.push([t, f]);
    };
    add("wheel", wheel, false);
    // touch: the page follows the finger with the same resistance; a quick flick is enough to let go
    add("touchstart", (e) => {
      fling = false;
      if (e.touches.length > 1) {
        finger = null;
        if (mode !== "free") free();
        return;
      }
      const t = e.touches[0];
      finger = { x: t.clientX, y: t.clientY, at: t.clientY, time: e.timeStamp, speed: 0, mine: null };
      if (mode !== "free" && mode !== "land") free();
    });
    add(
      "touchmove",
      (e) => {
        if (!finger) return;
        const t = e.touches[0],
          by = finger.at - t.clientY,
          ms = Math.max(1, e.timeStamp - finger.time);
        if (mode === "land") {
          if (e.cancelable) e.preventDefault();
          return;
        }
        if (finger.mine === null) {
          const dx = Math.abs(t.clientX - finger.x),
            dy = Math.abs(t.clientY - finger.y);
          if (dx < 3 && dy < 3) return;
          finger.mine = e.cancelable && dy > dx && grab(win.scrollY, by > 0);
          if (finger.mine) win.dispatchEvent(new win.Event("pointercancel"));
        }
        finger.speed = finger.speed * 0.4 + (by / ms) * 0.6;
        finger.at = t.clientY;
        finger.time = e.timeStamp;
        if (!finger.mine) {
          fling = true;
          if (mode !== "free" || !by || !grab(win.scrollY, by > 0)) return;
          finger.mine = true;
        }
        if (e.cancelable) e.preventDefault();
        if (mode === "drag" && by) {
          if (by > 0 === down) pull(Math.abs(by));
          else {
            pulled = Math.max(0, pulled - Math.abs(by));
            go(down ? Math.max(start, pos - Math.abs(by) * DRAG()) : Math.min(start, pos + Math.abs(by) * DRAG()));
          }
        }
      },
      false,
    );
    ["touchend", "touchcancel"].forEach((k) =>
      add(k, () => {
        const f = finger;
        finger = null;
        if (f && f.mine && mode === "drag") {
          if (Math.abs(f.speed) > 0.1 && f.speed > 0 === down) coast(Math.min(3, Math.abs(f.speed)));
          else back();
        }
      }),
    );
    // a flick that carries the page into the area meets the same resistance. A key only slides
    add("scroll", () => {
      const y = win.scrollY,
        d = y > last;
      if (mode !== "free" || y === last) return;
      const now = win.performance.now(),
        v = Math.abs(y - last) / Math.max(4, now - seen);
      rate = now - seen > 60 ? 0 : rate * 0.5 + v * 0.5;
      seen = now;
      last = y;
      if (finger) return;
      if (fling) {
        const t = goal(y, d);
        if (t != null && grab(y, d)) {
          fling = false;
          start = -99;
          coast(Math.min(3, rate));
          return;
        }
      }
      win.clearTimeout(timer);
      timer = win.setTimeout(() => {
        fling = false;
        if (!keys || mode !== "free") return;
        keys = false;
        const at = win.scrollY,
          s = places();
        if (Math.abs(at - s.show) > 3 && Math.abs(at - s.show) < Math.min(320, win.innerHeight * 0.35) && d === at < s.show) {
          down = d;
          to = s.show;
          land();
        }
      }, 90);
    });
    add("keydown", (e) => {
      keys = ["ArrowDown", "ArrowUp", "PageDown", "PageUp", " "].includes(e.key);
      if (mode !== "free" && mode !== "land") free();
    });
    return () => {
      free();
      win.clearTimeout(timer);
      on.forEach(([t, f]) => win.removeEventListener(t, f));
    };
  }
  window.dssGlide = glide;
})();
