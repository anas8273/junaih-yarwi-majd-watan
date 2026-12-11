(function () {
  'use strict';

  var gate = document.getElementById('entranceGate');
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var connection = navigator.connection;
  if (!gate || !window.IntersectionObserver) return;
  var visible = new Set();

  function update(video) {
    var insideGate = gate.contains(video);
    var canPlay = visible.has(video) && !document.hidden && !motion.matches &&
      !(connection && connection.saveData) &&
      (insideGate ? !gate.hidden && gate.dataset.replay === 'true' : gate.hidden);
    if (!canPlay) {
      video.pause();
      return;
    }
    if (!video.hasAttribute('src')) video.src = video.dataset.ambientSrc;
    video.play().catch(function () {});
  }

  function refresh() { visible.forEach(update); }
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
      update(entry.target);
    });
  });
  document.querySelectorAll('video[data-ambient-src]').forEach(function (video) {
    observer.observe(video);
  });
  new MutationObserver(refresh).observe(gate, { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('visibilitychange', refresh);
  motion.addEventListener('change', refresh);
  if (connection && connection.addEventListener) connection.addEventListener('change', refresh);
})();
