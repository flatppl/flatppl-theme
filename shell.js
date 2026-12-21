(function () {
  "use strict";

  var root = document.documentElement;
  var storageKey = "flatppl-theme";
  var systemTheme = matchMedia("(prefers-color-scheme: dark)");
  var modes = ["system", "light", "dark"];
  var labels = { system: "System", light: "Whiteboard III", dark: "Slate" };
  var sharedDomain = location.hostname === "flatppl.org" || location.hostname.endsWith(".flatppl.org");
  root.dataset.fpShellJs = "";

  function storedTheme() {
    try {
      if (sharedDomain) {
        var cookie = document.cookie.split("; ").find(function (part) {
          return part.indexOf(storageKey + "=") === 0;
        });
        var shared = cookie && cookie.slice(storageKey.length + 1);
        if (modes.indexOf(shared) !== -1) return shared;
      }
      var value = localStorage.getItem(storageKey);
      return value === "light" || value === "dark" ? value : null;
    } catch (_) {
      return null;
    }
  }

  var mode = storedTheme() || "system";

  function setTheme(nextMode, persist) {
    mode = nextMode;
    root.dataset.theme = mode === "system" ? (systemTheme.matches ? "dark" : "light") : mode;
    if (persist) {
      try {
        if (sharedDomain) {
          document.cookie = storageKey + "=" + mode + "; Domain=flatppl.org; Path=/; Max-Age=31536000; SameSite=Lax; Secure";
        }
        localStorage.setItem(storageKey, mode);
      } catch (_) {
        // The theme still applies when storage is unavailable.
      }
    }
    document.querySelectorAll("[data-fp-theme-toggle]").forEach(function (button) {
      var target = labels[modes[(modes.indexOf(mode) + 1) % modes.length]];
      var label = button.querySelector("[data-fp-theme-label]");
      if (label) label.textContent = labels[mode];
      button.setAttribute("aria-label", "Theme: " + labels[mode] + ". Switch to " + target);
    });
  }

  // Article pages supply their own links. The same control opens the desktop
  // sidebar and the mobile drawer, outside the product navigation.
  function bindContents(nav) {
    var mobile = matchMedia("(max-width: 60em)");
    var main = document.querySelector("main");
    var storage = nav.dataset.fpStorage;
    var collapsed = false;
    if (storage) {
      try { collapsed = localStorage.getItem(storage) === "1"; } catch (_) {}
    }

    var controls = document.createElement("div");
    controls.className = "fp-contents-controls";
    controls.innerHTML = '<button type="button" class="fp-contents-toggle">' +
      '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><path d="M2 4h12M2 8h12M2 12h12"/></svg>Contents</button>';
    var toggle = controls.firstElementChild;
    toggle.setAttribute("aria-controls", nav.id);

    var title = document.createElement("div");
    title.className = "fp-contents-title";
    title.innerHTML = 'Contents<button type="button" class="fp-btn fp-btn--icon fp-contents-close" aria-label="Collapse contents">' +
      '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg></button>';
    var close = title.firstElementChild;
    var backdrop = document.createElement("button");
    backdrop.className = "fp-contents-backdrop";
    backdrop.tabIndex = -1;
    backdrop.setAttribute("aria-label", "Close contents");
    nav.before(controls, backdrop);
    nav.prepend(title);

    function show(open) {
      nav.hidden = !open;
      toggle.hidden = open;
      toggle.setAttribute("aria-expanded", String(open));
      backdrop.hidden = !(mobile.matches && open);
      main.inert = !backdrop.hidden;
    }

    function choose(open) {
      if (!mobile.matches) {
        collapsed = !open;
        if (storage) {
          try {
            if (open) localStorage.removeItem(storage);
            else localStorage.setItem(storage, "1");
          } catch (_) {}
        }
      }
      show(open);
      (open ? close : toggle).focus({ preventScroll: true });
      if (open) {
        var current = nav.querySelectorAll("a[aria-current]");
        if (current.length) current[current.length - 1].scrollIntoView({ block: "nearest" });
      }
    }

    function layout() { show(!mobile.matches && !collapsed); }
    layout();
    mobile.addEventListener("change", layout);
    toggle.addEventListener("click", function () { choose(true); });
    close.addEventListener("click", function () { choose(false); });
    backdrop.addEventListener("click", function () { choose(false); });
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape" || nav.hidden || document.querySelector("dialog[open]")) return;
      if (mobile.matches || nav.contains(event.target) || event.target === document.body) choose(false);
    });
    nav.addEventListener("click", function (event) {
      var link = event.target.closest('a[href^="#"]');
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      var target = document.getElementById(decodeURIComponent(link.hash.slice(1)));
      if (!target) return;
      if (mobile.matches) show(false);
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
    });

    // The specification manages its own nested outline.
    if (!nav.hasAttribute("data-fp-sections")) return;
    var links = Array.from(nav.querySelectorAll('a[href^="#"]'));
    var headings = links.map(function (link) {
      return document.getElementById(decodeURIComponent(link.hash.slice(1)));
    });
    function markCurrent() {
      var current = -1;
      var end = scrollY > 0 && innerHeight + scrollY >= root.scrollHeight - 2;
      var top = parseFloat(getComputedStyle(root).scrollPaddingTop) + 16;
      links.forEach(function (link, index) {
        if (link.parentElement.hidden || !headings[index]) return;
        if (end || headings[index].getBoundingClientRect().top <= top) current = index;
      });
      links.forEach(function (link, index) {
        if (index === current) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
    }
    // A search can hide entire topics without changing the scroll position.
    new MutationObserver(markCurrent).observe(nav, { subtree: true, attributeFilter: ["hidden"] });
    window.addEventListener("scroll", markCurrent, { passive: true });
    window.addEventListener("resize", markCurrent);
    markCurrent();
  }

  function bindShell() {
    var contents = document.querySelector(".fp-contents");
    if (contents) bindContents(contents);
    setTheme(mode, false);

    document.querySelectorAll("[data-fp-theme-toggle]").forEach(function (button) {
      button.addEventListener("click", function () {
        setTheme(modes[(modes.indexOf(mode) + 1) % modes.length], true);
      });
    });

    var active = root.dataset.fpActive;
    document.querySelectorAll("[data-fp-nav]").forEach(function (link) {
      if (link.dataset.fpNav === active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });

    document.querySelectorAll("[data-fp-menu-toggle]").forEach(function (button) {
      var menu = document.getElementById(button.getAttribute("aria-controls"));
      if (!menu) return;
      button.addEventListener("click", function () {
        var open = button.getAttribute("aria-expanded") !== "true";
        button.setAttribute("aria-expanded", String(open));
        if (open) menu.setAttribute("data-open", "");
        else menu.removeAttribute("data-open");
      });
    });
  }

  setTheme(mode, false);
  systemTheme.addEventListener("change", function () {
    if (mode === "system") setTheme(mode, false);
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindShell);
  else bindShell();
})();
