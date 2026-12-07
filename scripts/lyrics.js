"use strict";

/****************************
 *
 * Lyrics
 * Two lyric lines in the bottom left; hovering or focusing them opens a .popup card with the
 * song, artist, album and year. Reads scripts/lyrics.txt: blocks separated by a blank line, each
 * with these lines in order:
 *   lyric line 1, lyric line 2, song title, artist, album, year, album art (an image link, optional)
 * One block is picked at random on each load. Needs dom.js, and a page served over http (a browser
 * won't let a page opened straight from disk read lyrics.txt).
 *
 ****************************/
(async () => {
	const SOURCE = "https://tobographic.xyz/scripts/lyrics.txt";

	function parse(text) {
		return text
			.split(/\r?\n\s*\r?\n/)
			.map((block) => block.split(/\r?\n/).map((line) => line.trim()).filter(Boolean))
			.filter((lines) => lines.length >= 6)
			.map(([line1, line2, song, artist, album, year, art]) => ({ line1, line2, song, artist, album, year, art }));
	}

	let entries;
	try {
		const response = await fetch(SOURCE);
		if (!response.ok) throw new Error(response.status + " " + response.statusText);
		entries = parse(await response.text());
	} catch (error) {
		console.error("lyrics:", error);
		return;
	}
	if (!entries.length) return;

	const pick = entries[Math.floor(Math.random() * entries.length)];

	const lyrics = el("div", { className: "lyrics", attrs: { tabindex: "0" } }, [
		el("p", { text: pick.line1 }),
		el("p", { text: pick.line2 })
	]);

	const art = pick.art ? el("img", { className: "lyrics-art", attrs: { src: pick.art, alt: "" } }) : null;
	art?.addEventListener("error", () => art.remove(), { once: true });

	const card = el("div", { className: "popup lyrics-card", attrs: { hidden: "" } }, [
		...(art ? [art] : []),
		el("div", { className: "lyrics-text" }, [
			el("div", { className: "lyrics-song", text: pick.song }),
			el("div", { className: "lyrics-artist", text: pick.artist }),
			el("div", { className: "lyrics-meta", text: pick.album + " \u00b7 " + pick.year })
		])
	]);

	function show() {
		card.hidden = false;
		// Opens above the lyrics, or below them when there is no room
		const rect = lyrics.getBoundingClientRect();
		const above = rect.top - card.offsetHeight - 10;
		const centeredLeft = rect.left + (rect.width / 2) - (card.offsetWidth / 2);
		const maxLeft = window.innerWidth - card.offsetWidth - 10;
		
		card.style.left = Math.max(10, Math.min(centeredLeft, maxLeft)) + "px";
		card.style.top = (above >= 10 ? above : rect.bottom + 10) + "px";
	}
	function hide() {
		card.hidden = true;
	}

	lyrics.addEventListener("mouseenter", show);
	lyrics.addEventListener("focus", show);
	lyrics.addEventListener("mouseleave", hide);
	lyrics.addEventListener("blur", hide);

	document.body.append(lyrics, card);
})();
