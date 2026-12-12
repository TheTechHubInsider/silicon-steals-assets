/*!
 * Silicon Steals — shared analytics events (GA4 + Microsoft Clarity).
 * Zero-dependency, config-driven. GA4 (gtag.js) loads ONLY when a valid
 * G-XXXXXXXXXX measurement ID is configured; Clarity outbound-click events
 * fire from Day 1 (no GA4 ID required).
 *
 * ID resolution order:
 *   1. window.SIL_ANALYTICS_CONFIG.ga4MeasurementId (inline config)
 *   2. <meta name="ga4-measurement-id" content="...">
 *   3. this script tag's data-ga4-id attribute
 *
 * Event fired on every outbound Amazon click (delegated listener):
 *   gtag('event', 'amazon_outbound_click', {asin, page_path, cta_text, referrer_host})
 *   window.clarity('event', 'amazon_outbound_click')
 *   window.clarity('set', 'last_clicked_asin', asin)
 */
(function () {
  "use strict";

  var GA4_ID_RE = /^G-[A-Z0-9]{6,20}$/;
  var ASIN_RE = /\/(?:dp|gp\/(?:product|award)\/|product\/)([A-Z0-9]{10})(?![A-Z0-9])/i;
  var ASIN_FALLBACK_RE = /(?:^|[^A-Za-z0-9])([A-Z0-9]{10})(?:[\/?#]|$)/;

  function resolveGa4Id() {
    var id = "";
    try {
      var cfg = window.SIL_ANALYTICS_CONFIG || {};
      id = String(cfg.ga4MeasurementId || "").trim();
      if (!id) {
        var meta = document.querySelector('meta[name="ga4-measurement-id"]');
        if (meta) id = String(meta.getAttribute("content") || "").trim();
      }
      if (!id) {
        var self =
          document.currentScript ||
          document.querySelector('script[src*="analytics_events.js"]');
        if (self) id = String(self.getAttribute("data-ga4-id") || "").trim();
      }
    } catch (e) {
      id = "";
    }
    return GA4_ID_RE.test(id) ? id : "";
  }

  function extractAsin(href) {
    var m = ASIN_RE.exec(href || "");
    if (m) return m[1].toUpperCase();
    var f = ASIN_FALLBACK_RE.exec(href || "");
    return f ? f[1].toUpperCase() : "";
  }

  function referrerHost() {
    try {
      return document.referrer ? new URL(document.referrer).hostname : "";
    } catch (e) {
      return "";
    }
  }

  function loadGa4(ga4Id) {
    window.dataLayer = window.dataLayer || [];
    window.gtag =
      window.gtag ||
      function () {
        window.dataLayer.push(arguments);
      };
    window.gtag("js", new Date());
    window.gtag("config", ga4Id, { anonymize_ip: true });
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(ga4Id);
    var first = document.getElementsByTagName("script")[0];
    if (first && first.parentNode) first.parentNode.insertBefore(s, first);
  }

  function fireOutboundClick(a) {
    var asin = extractAsin(a.href || a.getAttribute("href") || "");
    var payload = {
      asin: asin,
      page_path: window.location.pathname || "",
      cta_text: (a.textContent || "").trim().slice(0, 120),
      referrer_host: referrerHost(),
    };
    // GA4 — only when a valid measurement ID is configured.
    if (ga4Id && typeof window.gtag === "function") {
      try {
        window.gtag("event", "amazon_outbound_click", payload);
      } catch (e) {
        /* never block navigation on analytics */
      }
    }
    // Microsoft Clarity — fires from Day 1, no GA4 ID required.
    if (typeof window.clarity === "function") {
      try {
        window.clarity("event", "amazon_outbound_click");
        if (asin) window.clarity("set", "last_clicked_asin", asin);
      } catch (e) {
        /* never block navigation on analytics */
      }
    }
  }

  var ga4Id = resolveGa4Id();

  if (ga4Id) {
    loadGa4(ga4Id);
  }

  document.addEventListener(
    "click",
    function (e) {
      var t = e.target;
      if (!t || typeof t.closest !== "function") return;
      var a = t.closest('a[href*="amazon.com"]');
      if (!a) return;
      fireOutboundClick(a);
    },
    { passive: true, capture: true }
  );
})();