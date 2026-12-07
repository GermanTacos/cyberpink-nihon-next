"use strict";

/****************************
 *
 * View
 * The minimal view hides everything except the greeting and the nav links. It is switched by the
 * - (minus) shortcut in shortcuts.js, which calls toggleView() below; the choice is remembered in
 * localStorage.
 *
 * This file loads in the <head>, not deferred, so the saved view is applied before the page first
 * paints and the widgets never flash up before disappearing. Leaving the minimal view fires a
 * visibilitychange event, which makes the widgets catch up straight away, since they paused their
 * polling while nothing was showing (see isMinimal in dom.js).
 *
 ****************************/
(() => {
	const KEY = "view";
	const root = document.documentElement;

	function saved() {
		try {
			return localStorage.getItem(KEY) === "minimal";
		} catch (error) {
			return false;
		}
	}

	function save(minimal) {
		try {
			localStorage.setItem(KEY, minimal ? "minimal" : "full");
		} catch (error) {
			// storage can be blocked; the toggle still works until the page is closed
		}
	}

	function apply(minimal) {
		if (minimal) root.dataset.view = "minimal";
		else delete root.dataset.view;
	}

	apply(saved());

	window.toggleView = () => {
		const minimal = root.dataset.view !== "minimal";
		apply(minimal);
		save(minimal);
		if (!minimal) document.dispatchEvent(new Event("visibilitychange")); // widgets catch up
	};
})();