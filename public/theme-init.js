// Applies the saved theme before first paint to avoid a light→dark flash.
// Reads only the theme preference from MARGIN's local data; nothing leaves the browser.
(function () {
  try {
    var raw = localStorage.getItem('margin.data');
    var s = raw ? JSON.parse(raw).settings || {} : {};
    var theme = s.theme === 'dark' || s.theme === 'light' ? s.theme : s.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    if (s.motion === 'reduce') document.documentElement.dataset.motion = 'reduce';
  } catch (e) {
    /* default light theme */
  }
})();
