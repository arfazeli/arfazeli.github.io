/* Strategy steps: tabs + one full-width panel. Without JavaScript all five panels show stacked. */
(function () {
  var root = document.querySelector("[data-pipeline]");
  if (!root) return;
  root.classList.add("js");

  var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));
  var panels = Array.prototype.slice.call(root.querySelectorAll(".pipe-panel"));
  var prev = root.querySelector('[data-dir="-1"]');
  var next = root.querySelector('[data-dir="1"]');
  var current = 0;

  // 27 equal squares for the portfolio step (one per ETF)
  var sq = root.querySelector(".squares");
  if (sq) for (var i = 0; i < 27; i++) sq.appendChild(document.createElement("i"));

  function show(index, focus) {
    current = Math.max(0, Math.min(panels.length - 1, index));
    tabs.forEach(function (tab, i) {
      var on = i === current;
      tab.setAttribute("aria-selected", on ? "true" : "false");
      tab.tabIndex = on ? 0 : -1;
    });
    panels.forEach(function (panel, i) {
      var on = i === current;
      panel.classList.toggle("active", on);
      panel.setAttribute("aria-hidden", on ? "false" : "true");
    });
    prev.disabled = current === 0;
    next.disabled = current === panels.length - 1;
    if (focus) tabs[current].focus();
  }

  tabs.forEach(function (tab, i) {
    tab.addEventListener("click", function () { show(i); });
    tab.addEventListener("keydown", function (e) {
      var k = e.key;
      if (k === "ArrowRight" || k === "ArrowDown") { e.preventDefault(); show(current + 1, true); }
      else if (k === "ArrowLeft" || k === "ArrowUp") { e.preventDefault(); show(current - 1, true); }
      else if (k === "Home") { e.preventDefault(); show(0, true); }
      else if (k === "End") { e.preventDefault(); show(panels.length - 1, true); }
    });
  });
  prev.addEventListener("click", function () { show(current - 1); });
  next.addEventListener("click", function () { show(current + 1); });

  var m = /^#step-([1-5])$/.exec(location.hash);
  show(m ? Number(m[1]) - 1 : 0);
})();
