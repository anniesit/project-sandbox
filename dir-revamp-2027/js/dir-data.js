/* Reads the CSV files in /data for the DIR pages.
 *
 *   DIR.load("../data/").then(function (data) { data.projects, data.series, data.highlights, data.news })
 *
 * On the live site, one shared PHP file should do this job for all pages, with the same rules:
 *   - a row with no site_url appears only on the grant pages, so it is skipped here
 *   - a row with a project_group_color is a series page, not a project
 *   - where a project has a title in one language only, that title is used
 * Mistakes in the files are written to the browser console. The rest of the page still works. */
(function () {
  "use strict";

  var TYPES = {
    1: "Full-text",
    2: "3D Object",
    3: "GIS / Mapping",
    4: "Corpus",
    5: "Bibliography",
    6: "Data Visualisation",
    7: "Interview",
    8: "Crowdsourcing",
    9: "Timeline",
    10: "Image / Video Curation",
  };
  var SUBJECTS = {
    1: "Religion",
    2: "History",
    3: "Politics",
    4: "Journalism & Communication",
    5: "Language & Literature",
    6: "Arts & Craft",
    7: "Music",
    8: "Film & Documentary",
    9: "Sociology",
    10: "Geography & Environment",
  };
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function warn(message) {
    console.warn("DIR data: " + message);
  }

  /* CSV text -> one object per row, named by the heading row. Blank rows are left out. */
  function parse(text, file) {
    if (text.indexOf("\uFFFD") >= 0) warn(file + ' is not saved as UTF-8, so Chinese text is damaged. In Excel, save it as "CSV UTF-8".');
    var rows = [],
      row = [],
      cell = "",
      quoted = false;
    text = text.replace(/^\uFEFF/, "");
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else if (c === '"') quoted = true;
      else if (c === ",") {
        row.push(cell);
        cell = "";
      } else if (c === "\n") {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
      } else if (c !== "\r") cell += c;
    }
    if (cell || row.length) {
      row.push(cell);
      rows.push(row);
    }
    var head = (rows.shift() || []).map(function (h) {
      return h.trim();
    });
    return rows
      .filter(function (r) {
        return r.some(function (v) {
          return v.trim();
        });
      })
      .map(function (r) {
        var o = {};
        head.forEach(function (h, n) {
          o[h] = (r[n] || "").trim();
        });
        return o;
      });
  }

  /* 2026-10-23 is the format to type. Excel may turn it into 10/23/2026 or 23/10/2026: both are read, month first when unclear. */
  function date(text, where) {
    if (!text) return null;
    var m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/),
      y,
      mo,
      d;
    if (m) {
      y = +m[1];
      mo = +m[2];
      d = +m[3];
    } else if ((m = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))) {
      y = +m[3];
      mo = +m[1];
      d = +m[2];
      if (mo > 12) {
        mo = +m[2];
        d = +m[1];
      } else if (d <= 12 && d !== mo)
        warn(
          where +
            ": the date " +
            text +
            " is unclear. Read as month/day. Type it as " +
            y +
            "-" +
            String(mo).padStart(2, "0") +
            "-" +
            String(d).padStart(2, "0") +
            ".",
        );
    }
    if (!m || mo < 1 || mo > 12 || d < 1 || d > 31) {
      warn(where + ": cannot read the date " + text);
      return null;
    }
    return { year: y, iso: y + "-" + String(mo).padStart(2, "0") + "-" + String(d).padStart(2, "0"), short: MONTHS[mo - 1] + " " + y };
  }

  /* The same address can be written in several ways. This is the form used to compare them. */
  function key(url) {
    return url
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/\/+$/, "")
      .replace(/\/(home|index\.php)$/, "");
  }

  function names(list, table, where) {
    return list
      .split(";")
      .map(function (v) {
        return v.trim();
      })
      .filter(Boolean)
      .map(function (v) {
        if (!table[v]) warn(where + ": there is no label number " + v);
        return table[v];
      })
      .filter(Boolean);
  }

  /* used when a project has no summary: the description without its tags, cut at a word */
  function shorten(text) {
    text = text
      .replace(/<[^>]*>/g, "")
      .replace(/\s+/g, " ")
      .trim();
    return text.length <= 110 ? text : text.slice(0, 110).replace(/[\s,.;:]+\S*$/, "") + "…";
  }

  function readProjects(rows) {
    var out = { projects: [], series: {} },
      seen = {};
    rows.forEach(function (r) {
      if (!r.site_url) return;
      var where = "project_info.csv, no. " + r["no."];
      if (r.project_group_color) {
        if (r.series) out.series[r.series] = r.site_url;
        return;
      }
      var k = key(r.site_url),
        launched = date(r.launch_date, where);
      if (seen[k]) {
        warn(where + ": the same site_url as no. " + seen[k] + ". Skipped.");
        return;
      }
      seen[k] = r["no."];
      if (!launched) warn(where + ": no launch_date, so it is shown under this year.");
      out.projects.push({
        key: k,
        url: r.site_url,
        title: r.short_title || r.project_name_english || r.project_name_chinese,
        chinese: r.project_name_english || r.short_title ? r.project_name_chinese : "",
        summary: r.summary || shorten(r.description || ""),
        year: launched ? launched.year : new Date().getFullYear(),
        launched: launched ? launched.short : "",
        series: r.series || "",
        types: names(r.project_label_01 || "", TYPES, where),
        subjects: names(r.project_label_02 || "", SUBJECTS, where),
        thumbnail: r.thumbnail_image,
      });
    });
    return out;
  }

  /* the newest three items for one page */
  function readNews(rows, page) {
    var now = new Date(),
      today = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
    return rows
      .map(function (r, n) {
        var where = "news.csv, row " + (n + 2),
          d = date(r.date, where),
          until = date(r.show_until, where);
        if (!d || !r.title || !r.url) {
          warn(where + ": date, title and url are all needed. Skipped.");
          return null;
        }
        return { date: d.iso, until: until && until.iso, label: r.label, title: r.title, url: r.url, pages: (r.pages || "").toLowerCase().split(/[\s,;]+/) };
      })
      .filter(function (r) {
        return r && r.pages.indexOf(page) >= 0 && (!r.until || r.until >= today);
      })
      .sort(function (a, b) {
        return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
      })
      .slice(0, 3);
  }

  function get(folder, file) {
    // "no-cache" asks the server each time whether the file has changed, so an update shows straight away
    return fetch(folder + file, { cache: "no-cache" })
      .then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.text();
      })
      .then(function (t) {
        return parse(t, file);
      })
      .catch(function (e) {
        warn("could not load " + file + " (" + e.message + ")");
        return [];
      });
  }

  window.DIR = {
    warn: warn,
    key: key,
    /* page: "dss" or "home", as in the pages column of news.csv */
    load: function (folder, page) {
      return Promise.all([get(folder, "project_info.csv"), get(folder, "highlights.csv"), get(folder, "news.csv")]).then(function (r) {
        var p = readProjects(r[0]);
        return { projects: p.projects, series: p.series, highlights: r[1], news: readNews(r[2], page) };
      });
    },
  };
})();
