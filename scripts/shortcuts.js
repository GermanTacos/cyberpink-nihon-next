"use strict";

/****************************
 *
 * Shortcuts
 * Keyboard shortcuts for the nav links, all handled here. To give a link a key, put it on its <li>:
 *
 *   <li data-key="b"><a href="https://blog.tobographic.xyz">blog</a></li>
 *
 * Press the key to open the link, or Shift + the key to open it in a new tab. data-key is a single
 * character; a key used twice, or reserved below, is skipped with a console warning. Hovering a link
 * shows its key as a tooltip.
 *
 * Reserved keys:
 *   -   switches the minimal view (view.js)
 *
 * Ctrl, Cmd and Alt combinations are left to the browser, and nothing fires while a field has focus.
 *
 ****************************/
(() => {
	const ACTIONS = {
		"-": () => window.toggleView && window.toggleView()
	};

	// key -> the link it opens
	const links = new Map();

	for (const li of document.querySelectorAll("li[data-key]")) {
		const key = li.dataset.key.trim().toLowerCase();
		const link = li.querySelector("a[href]");
		const name = link ? link.textContent.trim() : "a row";

		if (key.length !== 1) {
			console.warn('shortcuts: skipped "' + name + '": data-key must be a single character');
		} else if (!link) {
			console.warn('shortcuts: skipped "' + key + '": no link in that row');
		} else if (key in ACTIONS) {
			console.warn('shortcuts: skipped "' + name + '": "' + key + '" is reserved');
		} else if (links.has(key)) {
			console.warn('shortcuts: skipped "' + name + '": "' + key + '" is already used by "' + links.get(key).textContent.trim() + '"');
		} else {
			links.set(key, link);
			link.title = "shortcut: " + key + " (shift: new tab)";
		}
	}

	function typing(target) {
		return target instanceof Element && target.closest("input, textarea, select, [contenteditable]") !== null;
	}

	document.addEventListener("keydown", (event) => {
		if (event.repeat || event.defaultPrevented) return;
		if (event.ctrlKey || event.metaKey || event.altKey) return; // browser shortcuts, such as Ctrl + minus to zoom out
		if (typing(event.target)) return;

		const key = event.key.toLowerCase(); // Shift + b arrives as "B"

		if (ACTIONS[key]) {
			event.preventDefault();
			ACTIONS[key]();
			return;
		}

		const link = links.get(key);
		if (!link) return;
		event.preventDefault();
		if (event.shiftKey) window.open(link.href, "_blank", "noopener");
		else link.click();
	});
})();