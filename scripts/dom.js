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

/****************************
 *
 * poll(fn, ms, options)
 * Runs fn now and then every ms, but only while the tab is visible and the minimal view is off.
 * When the tab or the full view comes back (a visibilitychange event, which view.js also fires),
 * it runs fn straight away if ms have passed since the last run.
 *
 *   last          when the data was last fetched, e.g. from a cache; fn doesn't run now if that is recent
 *   whileMinimal  true to keep running in the minimal view (the nav link checks do)
 *
 * fn may be async. If it returns false the run doesn't count, so the next wake-up tries again.
 *
 ****************************/
function poll(fn, ms, options) {
	const opts = options || {};
	let last = opts.last || 0;

	async function run() {
		if (document.hidden || (isMinimal() && !opts.whileMinimal)) return;
		const before = last;
		last = Date.now();
		if ((await fn()) === false) last = before;
	}

	if (Date.now() - last >= ms) run();
	setInterval(run, ms);
	document.addEventListener("visibilitychange", () => {
		if (Date.now() - last >= ms) run();
	});
}

/****************************
 *
 * placeCard(card, anchor, options)
 * Positions a visible .popup (position: fixed) below the anchor element, or above it when there is
 * no room, and keeps it inside the window. Show the card (hidden = false) first so it can be measured.
 *
 *   gap    pixels between the anchor and the card (default 10)
 *   shift  pixels to move the card sideways from the anchor's left edge (default 0)
 *
 ****************************/
function placeCard(card, anchor, options) {
	const opts = options || {};
	const gap = opts.gap ?? 10;
	const rect = anchor.getBoundingClientRect();
	const width = card.offsetWidth;
	const height = card.offsetHeight;
	const below = rect.bottom + gap;
	card.style.left = Math.max(10, Math.min(rect.left + (opts.shift || 0), window.innerWidth - width - 10)) + "px";
	card.style.top = (below + height < window.innerHeight - 10 ? below : Math.max(10, rect.top - height - gap)) + "px";
}