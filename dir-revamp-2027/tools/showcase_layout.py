#!/usr/bin/env python3
"""Works out where each project sits in the showcase, and writes dss-landing/showcase-layout.js.

Optional housekeeping. The page places new projects by itself, in the nearest free gap. Run this after about five to ten
additions, to tidy up. It is not part of updating the project list.

    pip install numpy
    python3 tools/showcase_layout.py            tries 400 arrangements for each view. This takes a while
    python3 tools/showcase_layout.py --try 40   quicker, less tidy
    python3 tools/showcase_layout.py --out x.js writes to another file, to compare first

It reads data/project_info.csv, data/highlights.csv and the present showcase-layout.js. On computers, the seven highlight
places stay exactly where they are: they were placed by hand. Everything else moves. Look at the page before you keep the
result, on a computer and on a phone, in the Series, Type and Subject views. The Year view needs no layout.

How it works: every project is pulled towards its groups, pushed away from its neighbours, and kept clear of the heading and
the two cards. Overlaps cost most, then long lines. The cheapest arrangement is kept."""
import argparse, csv, json, os, re
from datetime import date
from multiprocessing import Pool

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VIEWS = ("series", "type", "subject")
# the same numbers and names as in js/dir-data.js
TYPES = {1: "Full-text", 2: "3D Object", 3: "GIS / Mapping", 4: "Corpus", 5: "Bibliography", 6: "Data Visualisation", 7: "Interview", 8: "Crowdsourcing", 9: "Timeline", 10: "Image / Video Curation"}
SUBJECTS = {1: "Religion", 2: "History", 3: "Politics", 4: "Journalism & Communication", 5: "Language & Literature", 6: "Arts & Craft", 7: "Music", 8: "Film & Documentary", 9: "Sociology", 10: "Geography & Environment"}

# width and height of the area to fill, for each view. On a phone several widths are tried and the cheapest is kept
AREA = {"wide": {"series": [(2900, 1600)], "type": [(3300, 1900)], "subject": [(3300, 1900)]},
        "phone": {"series": [(1700, 364), (1900, 364), (2100, 364)], "type": [(2000, 364), (2300, 364)], "subject": [(1800, 364), (2100, 364)]}}
# sizes in pixels, with the title below a highlight. down: how far the title moves the middle of a highlight
STYLE = {"wide": {"large": (290, 243), "small": (220, 200), "medium": 92, "old": 62, "pad": 36, "font": 22, "down": 22},
         "phone": {"large": (160, 146), "small": (160, 146), "medium": 58, "old": 44, "pad": 12, "font": 17, "down": 23}}
CONTROLS = {"wide": [(-857, -450, -310, -158), (280, -450, 857, -352)], "phone": []}  # left, top, right, bottom of the cards in front


def key(url):
    return re.sub(r"/(home|index\.php)$", "", re.sub(r"^https?://", "", url.strip().lower()).rstrip("/"))


def rows(name):
    with open(os.path.join(ROOT, "data", name), encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def read_layout(path):
    text = open(path, encoding="utf-8").read()
    text = text[text.index("window.SHOWCASE_LAYOUT"):]
    text = re.sub(r"([{,]\s*)([A-Za-z]\w*)\s*:", r'\1"\2":', text[text.index("{"):text.rindex("}") + 1])
    return json.loads(re.sub(r",(\s*[}\]])", r"\1", text))


def projects():
    place = {key(r["site_url"]): r["place"].strip().lower() for r in rows("highlights.csv") if r["site_url"].strip()}
    out = []
    for r in rows("project_info.csv"):
        if not r["site_url"].strip() or r["project_group_color"].strip():
            continue
        year = re.search(r"\d{4}", r["launch_date"])
        names = lambda text, table: [table[int(v)] for v in text.split(";") if v.strip() and int(v) in table]
        out.append({"key": key(r["site_url"]), "year": int(year[0]) if year else date.today().year, "place": place.get(key(r["site_url"]), ""),
                    "series": [r["series"]] if r["series"] else [], "type": names(r["project_label_01"], TYPES), "subject": names(r["project_label_02"], SUBJECTS)})
    return out


def arrange(job):
    device, view, (W, H), seed, P, fixed = job
    st = STYLE[device]; pad, fs = st["pad"], st["font"]; wide = device == "wide"; rng = np.random.default_rng(seed)
    hubs = sorted({g for p in P for g in p[view]}, key=lambda g: (-sum(g in p[view] for p in P), g)); n, m = len(P), len(hubs)
    big = np.array([bool(p["place"]) for p in P]); old = np.array([p["year"] <= 2019 for p in P])
    size = [st[p["place"].split()[0]] if p["place"] else (st["old"],) * 2 if p["year"] <= 2019 else (st["medium"],) * 2 for p in P]
    sw, sh = np.array(size, float).T
    held = np.array([i for i, p in enumerate(P) if wide and p["place"] in fixed], int)
    at = np.array([[fixed[P[i]["place"]][0], fixed[P[i]["place"]][1] + st["down"]] for i in held], float).reshape(-1, 2)
    w = np.r_[sw + pad * np.where(big, .9 if wide else 1.3, 1), [len(g) * fs * .64 + fs * 2 + 30 for g in hubs]]
    h = np.r_[sh + pad * np.where(big, .7 if wide else 1.3, 1), [fs * 1.5 + 22] * m]
    E = np.array([(i, n + hubs.index(g)) for i, p in enumerate(P) for g in p[view]], int).reshape(-1, 2)
    deg, own = np.bincount(E[:, 1], minlength=n + m), np.bincount(E[:, 0], minlength=n + m)
    x = np.c_[rng.uniform(-W / 2, W / 2, n + m), rng.uniform(-H / 2, H / 2, n + m)] * .8
    for i, j in E[::-1]:
        x[i] = x[j] + rng.normal(0, 60, 2)
    near = np.zeros((n + m, n + m))  # on computers a small old project may sit partly behind a highlight
    if wide:
        near[:n, :n] = np.where((big[:, None] & old[None]) | (old[:, None] & big[None]), pad + 18, 0)
    alone = np.where(own[:n] == 0)[0]; T = 700
    for t in range(T):
        heat = 1 - t / T; f = np.zeros_like(x)
        d = x[E[:, 1]] - x[E[:, 0]]; L = np.linalg.norm(d, axis=1) + 1e-6; rest = pad + st["medium"] + pad * np.sqrt(deg[E[:, 1]])
        q = (d / L[:, None]) * ((L - rest) * .09 / np.sqrt(own[E[:, 0]]))[:, None]
        np.add.at(f, E[:, 0], q); np.add.at(f, E[:, 1], -q / np.sqrt(deg[E[:, 1]])[:, None] * 1.4)
        dd = x[n:][:, None] - x[n:][None]; r = np.linalg.norm(dd / np.array([1.5, 1.]), axis=2) + 1; np.fill_diagonal(r, 1e9)
        f[n:] += (dd / r[..., None] * (np.maximum(0, min(520, W / (m ** .5) * .62) - r) * .05)[..., None]).sum(1)
        f -= x * np.array([.0016, .004]); f[:n][big] -= x[:n][big] * np.array([.012 if wide else 0, .012])
        f[alone, 0] += np.sign(x[alone, 0] + 1e-3) * np.where(big[alone], 0, 2.2)  # projects without a group drift outwards
        settle = t > T - 160
        if not settle:
            x += f * (heat * .9 + .1)
        for _ in range(8 if settle else 2):  # push overlapping boxes apart
            dx, dy = x[:, None, 0] - x[None, :, 0], x[:, None, 1] - x[None, :, 1]
            ox, oy = (w[:, None] + w[None]) / 2 - np.abs(dx) - near, (h[:, None] + h[None]) / 2 - np.abs(dy) - near
            hit = (ox > 0) & (oy > 0); np.fill_diagonal(hit, False); up = np.triu(np.ones_like(dx), 1) - np.tril(np.ones_like(dx), -1)
            sx, sy = np.where(dx == 0, up, np.sign(dx)), np.where(dy == 0, up, np.sign(dy)); side = ox < oy
            x[:, 0] += ((hit & side) * ox * sx).sum(1) * .34; x[:, 1] += ((hit & ~side) * oy * sy).sum(1) * .34
            x[:, 0] = np.clip(x[:, 0], -W / 2 + w / 2, W / 2 - w / 2); x[:, 1] = np.clip(x[:, 1], -H / 2 + h / 2, H / 2 - h / 2)
            x[held] = at
            for l, tt, rr, b in CONTROLS[device]:
                cx, cy = (l + rr) / 2, (tt + b) / 2; ax = (rr - l) / 2 + w / 2 - np.abs(x[:, 0] - cx); ay = (b - tt) / 2 + h / 2 - np.abs(x[:, 1] - cy)
                c = (ax > 0) & (ay > 0); gx, gy = c & (ax < ay), c & ~(ax < ay)
                x[gx, 0] += ax[gx] * np.sign(x[gx, 0] - cx + 1e-6); x[gy, 1] += ay[gy] * np.sign(x[gy, 1] - cy + 1e-6)
    x[held] = at
    dx, dy = np.abs(x[:, None, 0] - x[None, :, 0]), np.abs(x[:, None, 1] - x[None, :, 1])
    over = int(np.triu(((w[:, None] + w[None]) / 2 - near - 8 - dx > 0) & ((h[:, None] + h[None]) / 2 - near - 8 - dy > 0), 1).sum())
    over += 6 * int((((w[n:, None] + w[None]) / 2 - 14 - dx[n:] > 0) & ((h[n:, None] + h[None]) / 2 - 14 - dy[n:] > 0)).sum() - m)
    for l, tt, rr, b in CONTROLS[device]:
        over += int(((np.abs(x[:, 0] - (l + rr) / 2) < (rr - l) / 2 + w / 2 - pad) & (np.abs(x[:, 1] - (tt + b) / 2) < (b - tt) / 2 + h / 2 - pad)).sum())
    cost = over * 3000 + np.linalg.norm(x[E[:, 1]] - x[E[:, 0]], axis=1).sum()
    if wide:  # group titles should be in view when the showcase opens
        cost += sum(260 * deg[n + j] for j in range(m) if abs(x[n + j, 0]) > 760 or not -300 <= x[n + j, 1] <= 395)
    x[:n][big, 1] -= st["down"]
    q = x.round().astype(int).tolist()
    return cost, over, q[:n], dict(zip(hubs, q[n:]))


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    path = os.path.join(ROOT, "dss-landing", "showcase-layout.js")
    a.add_argument("--try", dest="tries", type=int, default=400); a.add_argument("--out", default=path); a = a.parse_args()
    now = read_layout(path); P = projects()
    fixed = {s["place"]: s["wide"]["series"] for s in now["slots"] if s.get("place")}
    if {p["place"] for p in P if p["place"]} != set(fixed):
        raise SystemExit("highlights.csv must fill all seven places, each with a project that is in project_info.csv. Nothing was written.")
    jobs = [(d, v, area, s, P, fixed) for d in AREA for v in VIEWS for area in AREA[d][v] for s in range(a.tries)]; best = {}
    with Pool() as pool:
        for job, r in zip(jobs, pool.imap(arrange, jobs, chunksize=2)):
            if job[:2] not in best or r[0] < best[job[:2]][0]:
                best[job[:2]] = r
    for (d, v), r in best.items():
        print(f"{d:6}{v:8} overlaps: {r[1]}")
    j = lambda o: json.dumps(o, ensure_ascii=False); order = {s["project"]: s["order"] for s in now["slots"]}; last = max(order.values())
    slots = []
    for i, p in enumerate(P):
        s = {"project": p["key"], **({"place": p["place"]} if p["place"] else {}), "size": p["place"].split()[0] + "-highlight" if p["place"] else "small" if p["year"] <= 2019 else "medium",
             "order": order.get(p["key"], last + 1 + i)}
        slots.append({**s, **{d: {v: best[d, v][2][i] for v in VIEWS} for d in AREA}})
    first = now["first"] if any(p["key"] == now["first"] for p in P) else next(p["key"] for p in P if p["place"] == "large 4")
    text = open(path, encoding="utf-8").read(); head = text[:text.index("window.SHOWCASE_LAYOUT")]
    groups = ",\n".join(f"    {d}: {{\n" + ",\n".join(f"      {v}: {j(best[d, v][3])}" for v in VIEWS) + "\n    }" for d in AREA)
    with open(a.out, "w", encoding="utf-8") as f:
        f.write(head + "window.SHOWCASE_LAYOUT = {\n  first: " + j(first) + ",\n  groups: {\n" + groups + "\n  },\n  slots: [\n" + ",\n".join("    " + j(s) for s in slots) + "\n  ]\n};\n")
    print("Written:", a.out)


if __name__ == "__main__":
    main()
