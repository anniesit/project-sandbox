/* The v2 navigation bar: mobile menu, and the bar that stays at the top on computers. Copied from js/site.js in the trial-design-system folder.
   One difference: on phones (up to 767px) the bar scrolls away with the page, as designed for the new landing page. */
(function () {
  "use strict";

  // Runs after component-loader.js has inserted the header.
  window.initNavScroll = function () {
    var nav = document.querySelector("[data-site-nav]");
    if (!nav) return;

    var dialog = nav.querySelector("[data-nav-dialog]");
    nav.querySelector("[data-nav-open]").addEventListener("click", function () {
      dialog.showModal();
    });
    nav.querySelector("[data-nav-close]").addEventListener("click", function () {
      dialog.close();
    });

    // Sticky header: leaves with the page, slides back in after 350px.
    var spacer = document.createElement("div");
    nav.before(spacer);
    var timer;
    function update() {
      var past = window.scrollY >= 350 && window.innerWidth >= 768;
      if (past && !nav.classList.contains("is-visible")) {
        clearTimeout(timer);
        spacer.style.height = nav.offsetHeight + "px";
        nav.classList.add("is-stuck");
        void nav.offsetHeight;
        nav.classList.add("is-visible");
      } else if (!past && nav.classList.contains("is-visible")) {
        nav.classList.remove("is-visible");
        var drop = function () {
          nav.classList.remove("is-stuck");
          spacer.style.height = "";
        };
        if (window.scrollY <= nav.offsetHeight) drop();
        else timer = setTimeout(drop, 350);
      }
    }
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
  };
})();
