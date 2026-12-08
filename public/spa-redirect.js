// GitHub Pages SPA clean-URL redirect helper (externalized to satisfy strict CSP without unsafe-inline)
(function () {
  var path = window.location.pathname;
  var search = window.location.search;
  var hash = window.location.hash;
  var target = '/?p=' + encodeURIComponent(path + search) + hash;
  window.location.replace(target);
})();
