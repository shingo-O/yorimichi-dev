(function () {
	'use strict';

	document.addEventListener('click', function (ev) {
		const btn = ev.target.closest('[data-ym-confirm]');
		if (!btn) {
			return;
		}
		const msg = btn.getAttribute('data-ym-confirm');
		if (msg && !window.confirm(msg)) {
			ev.preventDefault();
		}
	});
})();