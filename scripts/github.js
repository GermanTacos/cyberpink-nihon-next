"use strict";

/****************************
 *
 * GitHub activity
 * Draws the current month of a GitHub account's contribution graph into #github-grid, one cell
 * per day, shaded like the graph on the profile page. The account is set in index.html:
 *
 *   <div class="popup github" data-user="GermanTacos" ...>
 *
 * Data comes from github-contributions-api.jogruber.de, a free third-party service that reads the
 * public profile page (GitHub's own API only offers this graph with a login token). It returns every
 * day of the last year with GitHub's own 0-4 shade level, and caches for an hour, so this checks
 * hourly. Private contributions only count if the profile's "include private contributions" setting
 * is on. The last answer is kept in localStorage, so the card paints straight away and still shows
 * something without a connection. Needs dom.js.
 *
 ****************************/
(() => {
	const card = document.querySelector(".github[data-user]");
	const grid = document.getElementById("github-grid");
	const totalEl = document.getElementById("github-total");
	if (!card || !grid || !totalEl) return;

	const user = card.dataset.user.trim();
	const API = "https://github-contributions-api.jogruber.de/v4/" + encodeURIComponent(user) + "?y=last";
	const REFRESH_MS = 60 * 60 * 1000;
	const CACHE_KEY = "github-cache";
	const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

	// Fallback shade if the API ever leaves out its own level
	function level(count) {
		if (count === 0) return 0;
		if (count < 3) return 1;
		if (count < 6) return 2;
		if (count < 10) return 3;
		return 4;
	}

	// The API returns a year of days; keep this month's as { day number: { count, level } }
	function monthDays(data, now) {
		const prefix = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-";
		const days = {};
		for (const entry of data.contributions ?? []) {
			if (typeof entry.date !== "string" || !entry.date.startsWith(prefix)) continue;
			const count = Number(entry.count) || 0;
			days[Number(entry.date.slice(8, 10))] = { count: count, level: Number.isInteger(entry.level) ? entry.level : level(count) };
		}
		return days;
	}

	function cell(className, attrs) {
		return el("span", { className: "github-cell " + className, attrs: attrs });
	}

	// days is null until the first answer arrives: the month is drawn empty with "–" for the total
	function render(days, now) {
		const year = now.getFullYear();
		const month = now.getMonth();
		const today = now.getDate();
		const firstWeekday = new Date(year, month, 1).getDay();
		const daysInMonth = new Date(year, month + 1, 0).getDate();
		const cells = [];
		let total = 0;

		for (let i = 0; i < firstWeekday; i++) cells.push(cell("is-pad"));

		for (let day = 1; day <= daysInMonth; day++) {
			if (day > today) {
				cells.push(cell("is-future"));
				continue;
			}
			const info = days ? days[day] ?? { count: 0, level: 0 } : null; // a day the API skipped had no activity
			if (!info) {
				cells.push(cell("", { "data-level": 0 }));
				continue;
			}
			total += info.count;
			const date = MONTHS[month] + " " + day;
			cells.push(
				cell("", {
					role: "img",
					"aria-label": info.count + (info.count === 1 ? " contribution" : " contributions") + " on " + date,
					"data-level": info.level,
					"data-short": info.count + " on " + date
				})
			);
		}

		grid.querySelectorAll(".github-cell").forEach((node) => node.remove());
		grid.append(...cells);

		totalEl.textContent = days ? total + " total" : "\u2013";
		totalEl.dataset.total = totalEl.textContent;
	}

	// While a day is hovered its count replaces the total, so the square needs no extra row
	grid.addEventListener("mouseover", (event) => {
		const target = event.target.closest(".github-cell[data-short]");
		if (target) totalEl.textContent = target.dataset.short;
	});
	grid.addEventListener("mouseout", () => {
		totalEl.textContent = totalEl.dataset.total || "";
	});

	function readCache() {
		try {
			const cache = JSON.parse(localStorage.getItem(CACHE_KEY));
			return cache && cache.user === user ? cache : null; // a different account starts fresh
		} catch (error) {
			return null;
		}
	}

	function writeCache(data) {
		try {
			localStorage.setItem(CACHE_KEY, JSON.stringify({ user: user, time: Date.now(), data: data }));
		} catch (error) {
			// storage can be full or blocked; the card works without it
		}
	}

	let lastFetch = 0;

	async function refresh() {
		if (document.hidden) return;
		try {
			const response = await fetch(API);
			if (!response.ok) throw new Error(response.status + " " + response.statusText);
			const data = await response.json();
			const now = new Date();
			render(monthDays(data, now), now);
			writeCache(data);
			lastFetch = Date.now();
		} catch (error) {
			console.error("github:", error); // keep whatever is showing
		}
	}

	const cached = readCache();
	const now = new Date();
	render(cached ? monthDays(cached.data, now) : null, now);
	if (cached) lastFetch = cached.time;

	if (Date.now() - lastFetch >= REFRESH_MS) refresh();
	setInterval(refresh, REFRESH_MS);
	document.addEventListener("visibilitychange", () => {
		if (!document.hidden && Date.now() - lastFetch >= REFRESH_MS) refresh(); // catch up after a background tab
	});
})();