/* itus gacha hub / hub home interactions */

(function () {
  "use strict";

  var pickE7 = document.getElementById("pick-e7");
  var panel = document.getElementById("hub-e7");
  var pickOther = document.getElementById("pick-other");
  var tileTools = document.getElementById("tile-tools");
  var tools = document.getElementById("hub-tools");
  var msg = document.getElementById("hub-msg");

  if (!pickE7 || !panel) return;

  function say(text) {
    if (msg) msg.textContent = text || "";
  }

  // epic seven starts open so the page feels full on first load
  panel.hidden = false;
  pickE7.setAttribute("aria-expanded", "true");

  pickE7.addEventListener("click", function () {
    var open = panel.hidden;
    panel.hidden = !open;
    pickE7.setAttribute("aria-expanded", open ? "true" : "false");
    say("");
    if (!open && tileTools && tools) {
      tools.hidden = true;
      tileTools.setAttribute("aria-expanded", "false");
    }
    if (!open && tileTier && tier) {
      tier.hidden = true;
      tileTier.setAttribute("aria-expanded", "false");
    }
  });

  if (pickOther) {
    pickOther.addEventListener("click", function () {
      say(pickOther.getAttribute("data-soon") + " are coming soon");
    });
  }

  if (tileTools && tools) {
    tileTools.addEventListener("click", function () {
      var open = tools.hidden;
      tools.hidden = !open;
      tileTools.setAttribute("aria-expanded", open ? "true" : "false");
      say("");
      if (open && tier && tileTier && !tier.hidden) {
        tier.hidden = true;
        tileTier.setAttribute("aria-expanded", "false");
      }
    });
  }

  var tileTier = document.getElementById("tile-tier");
  var tier = document.getElementById("hub-tier");
  var tierTabs = tier ? tier.querySelectorAll(".tier-tab") : [];

  function showTierTab(name) {
    for (var t = 0; t < tierTabs.length; t++) {
      var tab = tierTabs[t];
      var on = tab.getAttribute("aria-controls") === "tier-panel-" + name;
      tab.classList.toggle("is-active", on);
      tab.setAttribute("aria-selected", on ? "true" : "false");
      var tp = document.getElementById(tab.getAttribute("aria-controls"));
      if (tp) tp.hidden = !on;
    }
  }

  if (tileTier && tier) {
    tileTier.addEventListener("click", function () {
      var open = tier.hidden;
      tier.hidden = !open;
      tileTier.setAttribute("aria-expanded", open ? "true" : "false");
      say("");
      if (open) {
        showTierTab("all");
        if (tools && tileTools && !tools.hidden) {
          tools.hidden = true;
          tileTools.setAttribute("aria-expanded", "false");
        }
      }
    });
    for (var k = 0; k < tierTabs.length; k++) {
      tierTabs[k].addEventListener("click", function () {
        showTierTab(this.id.replace("tier-tab-", ""));
      });
    }
  }

  var soonButtons = panel.querySelectorAll("[data-soon]");
  for (var i = 0; i < soonButtons.length; i++) {
    soonButtons[i].addEventListener("click", function () {
      var name = this.getAttribute("data-soon");
      say(name + " is coming soon");
    });
  }
})();
