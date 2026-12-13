// Runs before the app. If this browser can't do 3D at all, say so plainly instead of showing a blank page.
(function () {
  var ok = false;
  try { var c = document.createElement('canvas'); ok = !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) {}
  if (!ok) { document.getElementById('nogl').hidden = false; document.documentElement.className += ' nogl'; }
  // The page starts dark and the app lifts that when it is ready. If the app never gets that far (a script failed, or an old copy
  // of one is in the browser's cache), lift it anyway: a half-working page beats a spinner that never ends.
  var lift = function () { var a = document.getElementById('app'); if (a) a.classList.remove('boot'); };
  setTimeout(lift, 5000); window.addEventListener('error', function () { setTimeout(lift, 300); }, true); window.addEventListener('unhandledrejection', function () { setTimeout(lift, 300); });
})();
