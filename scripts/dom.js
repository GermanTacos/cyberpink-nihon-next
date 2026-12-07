"use strict";

/****************************
 *
 * DOM helper
 * Builds elements with textContent instead of innerHTML, so data from a future REST
 * response can never be parsed as markup. Loaded before the scripts that use it.
 *
 * el("span", { className: "x", text: "hi", attrs: { role: "img" } }, [childNode, "text"])
 *
 ****************************/
function el(tag, options, children) {
	const node = document.createElement(tag);
	const opts = options || {};

	if (opts.className) node.className = opts.className;
	if (opts.text != null) node.textContent = opts.text;
	if (opts.attrs) {
		for (const [name, value] of Object.entries(opts.attrs)) node.setAttribute(name, value);
	}
	if (children) node.append(...children);

	return node;
}

// True while the minimal view is on. The widgets are hidden then, so their scripts skip polling.
function isMinimal() {
	return document.documentElement.dataset.view === "minimal";
}
