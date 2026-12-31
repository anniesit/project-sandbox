/* Starts the DSS landing page: news, project count and showcase, all from the CSV files. */
(function () {
  "use strict";

  function news(panel, items) {
    if (!items.length) return; // no news: the whole panel stays hidden
    items.forEach(function (item) {
      var box = document.createElement("div"),
        label = document.createElement("p"),
        link = document.createElement("a");
      label.className = "eyebrow muted";
      label.textContent = item.label;
      link.className = "paragraph-md";
      link.href = item.url;
      link.textContent = item.title;
      box.append(label, link);
      panel.append(box);
    });
    panel.style.setProperty("--news-count", items.length);
    panel.hidden = false;
  }

  DIR.load("../data/", "dss").then(function (data) {
    news(document.querySelector("[data-news]"), data.news);
    if (data.projects.length) document.querySelector("[data-project-count]").textContent = data.projects.length;
    var field = document.querySelector("[data-showcase]");
    if (dssShowcase(field, data, { projects: "../images/projects/", highlights: "../images/highlights/" })) dssGlide(field.closest(".showcase"), field);
  });
})();
