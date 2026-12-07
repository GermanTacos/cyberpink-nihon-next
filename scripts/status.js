"use strict";

/****************************
 *
 * Status
 * Turns a nav link red (--color-loss) while the service behind it can't be reached. Flag the <li>:
 *
 *   <li data-check><a href="http://192.168.1.73:32400/">plex</a></li>
 *   <li data-check="http://192.168.1.74:9696/ping"><a href="http://192.168.1.74:9696/">prowlarr</a></li>
 *
 * data-check on its own checks the link's own address; give it a value to check a different one.
 * Only http and https addresses can be checked.
 *
 * A link counts as up when the server answers at all, even with an error page, and as down when
 * nothing answers within a few seconds, tried twice. Browsers hide the answer's details from a page
 * on another origin, so this can't tell a healthy service from a broken one that still replies.
 * A server whose https certificate the browser doesn't trust looks down until you accept it once.
 *
 * Checks every minute while the tab is visible, including in the minimal view. A down link also gets a
 * tooltip. Run this after shortcuts.js, which sets the link tooltips.
 *
 ****************************/
(() => {
	const REFRESH_MS = 60 * 1000;
	const TIMEOUT_MS = 4000;
	const RETRY_MS = 3000; // a second try before a link is called down, so one dropped request doesn't flash red

	const items = [...document.querySelectorAll("li[data-check]")]
		.map((li) => {
			const link = li.querySelector("a[href]");
			if (!link) return null;
			const url = new URL(li.dataset.check.trim() || link.href, location.href);
			if (url.protocol !== "http:" && url.protocol !== "https:") {
				console.warn('status: skipped "' + link.textContent.trim() + '": only http and https addresses can be checked');
				return null;
			}
			if (location.protocol === "https:" && url.protocol === "http:") {
				console.warn('status: skipped "' + link.textContent.trim() + '": an https page can\'t check an http address');
				return null;
			}
			return { link: link, url: url.href, down: false };
		})
		.filter(Boolean);
	if (!items.length) return;

	// no-cors lets the request through to any server; the reply is opaque, but getting one at all means it's up
	async function reachable(url) {
		try {
			await fetch(url, { method: "HEAD", mode: "no-cors", cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
			return true;
		} catch (error) {
			return false;
		}
	}

	const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

	async function check(item) {
		let up = await reachable(item.url);
		if (!up) {
			await wait(RETRY_MS);
			up = await reachable(item.url);
		}
		mark(item, !up);
	}

	function mark(item, down) {
		if (item.down === down) return;
		item.down = down;
		item.link.classList.toggle("is-down", down);

		// keep the shortcut tooltip and add to it
		if (item.baseTitle === undefined) item.baseTitle = item.link.title;
		item.link.title = down ? (item.baseTitle ? item.baseTitle + " \u00b7 " : "") + "unreachable" : item.baseTitle;
	}

	let lastCheck = 0;

	async function refresh() {
		if (document.hidden) return;
		lastCheck = Date.now();
		await Promise.all(items.map(check));
	}

	refresh();
	setInterval(refresh, REFRESH_MS);
	document.addEventListener("visibilitychange", () => {
		if (!document.hidden && Date.now() - lastCheck >= REFRESH_MS) refresh(); // catch up after a background tab
	});
})();