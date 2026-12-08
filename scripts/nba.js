"use strict";

/****************************
 *
 * NBA
 * Fills every <li data-team> in #nba-games with that team's game today, from ESPN's scoreboard
 * (the same feed as utils/nba/scripts/live.js). To watch a team, add an <li> in index.html:
 *
 *   <li data-team="LAL"></li>
 *
 * data-team is ESPN's abbreviation: the usual three letters, except GS, NO, NY, SA, UTAH and WSH.
 * Rows keep the order of the <li> tags. Each row shows one of:
 *   not started   lal @ mia   7:30 pm
 *   in progress   okc vs sa   (dot) 65 - 49
 *   finished      bos @ wsh   W 104 - 99
 *   no game       den         –
 * A live game gets the dashboards' pulsing dot; hovering, focusing or tapping it opens the score
 * card (#live-card): score, clock and the latest play, refreshed while it stays open.
 *
 * The scoreboard is checked once a minute while the tab is visible. Needs dom.js.
 *
 ****************************/
(() => {
	const list = document.getElementById("nba-games");
	const card = document.getElementById("live-card");
	if (!list || !card) return;

	const SCOREBOARD_URLS = [
		"https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard",
		"https://site.web.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard"
	];
	const summaryUrls = (eventId) => [
		`https://site.web.api.espn.com/apis/site/v2/sports/basketball/nba/summary?region=us&lang=en&contentorigin=espn&event=${eventId}`,
		`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=${eventId}`
	];
	const LOGO_URL = (abbr) => `https://a.espncdn.com/i/teamlogos/nba/500/${abbr.toLowerCase()}.png`;
	const HEADSHOT_URL = "https://a.espncdn.com/i/headshots/nba/players/full/";

	const SCOREBOARD_REFRESH_MS = 60000; // how often to check the games
	const CARD_REFRESH_MS = 5000; // how often an open score card updates

	// Shown when the page is wide enough for names; ESPN abbreviation to nickname
	const NICKNAMES = {
		ATL: "hawks", BOS: "celtics", BKN: "nets", CHA: "hornets", CHI: "bulls", CLE: "cavaliers",
		DAL: "mavericks", DEN: "nuggets", DET: "pistons", GS: "warriors", HOU: "rockets", IND: "pacers",
		LAC: "clippers", LAL: "lakers", MEM: "grizzlies", MIA: "heat", MIL: "bucks", MIN: "timberwolves",
		NO: "pelicans", NY: "knicks", OKC: "thunder", ORL: "magic", PHI: "76ers", PHX: "suns",
		POR: "trail blazers", SAC: "kings", SA: "spurs", TOR: "raptors", UTAH: "jazz", WSH: "wizards"
	};

	// One entry per <li> in the markup
	const places = [...list.querySelectorAll("li[data-team]")].map((li) => {
		li.classList.add("game");
		return { li: li, abbr: li.dataset.team.trim().toUpperCase(), key: "", scoreNode: null };
	});
	if (!places.length) return;

	const games = new Map(); // abbr -> game (see findGame)
	let open = null; // the open score card: { abbr, dot, timer }

	async function getJSON(urls) {
		for (const url of urls) {
			try {
				const response = await fetch(url);
				if (response.ok) return await response.json();
			} catch (error) {
				// try the next address
			}
		}
		return null;
	}

	// An image is optional: if it fails to load it is removed instead of leaving a broken one
	function image(className, src, onGone) {
		const img = el("img", { className: className, attrs: { src: src, alt: "" } });
		img.addEventListener(
			"error",
			() => {
				img.remove();
				if (onGone) onGone();
			},
			{ once: true }
		);
		return img;
	}

	/****************************
	 * Games
	 * Turns ESPN's scoreboard into one small object per watched team.
	 ****************************/
	function startTime(event) {
		return new Date(event.date).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s+/g, " ").toLowerCase();
	}

	function findGame(events, abbr) {
		for (const event of events) {
			const comp = event.competitions?.[0];
			const me = comp?.competitors?.find((c) => c.team?.abbreviation === abbr);
			const opp = comp?.competitors?.find((c) => c !== me);
			if (!me || !opp) continue;

			const status = event.status?.type;
			const game = {
				event: event,
				opp: opp.team?.abbreviation || "",
				home: me.homeAway === "home",
				label: `${me.score ?? 0} - ${opp.score ?? 0}`
			};
			if (status?.state === "in") return { ...game, state: "in" };
			if (status?.state === "post") return { ...game, state: "post", won: me.winner === true };

			const off = status?.name === "STATUS_POSTPONED" || status?.name === "STATUS_CANCELED";
			return { ...game, state: "pre", label: off ? "ppd" : startTime(event) };
		}
		return { state: "none", opp: "", label: "" };
	}

	/****************************
	 * Rows
	 ****************************/
	// Same parts as a dashboard's .team; the container query in style.css picks the name or the abbreviation
	function team(abbr) {
		return el("span", { className: "team" }, [
			image("", LOGO_URL(abbr)),
			el("span", { className: "name", text: NICKNAMES[abbr] || abbr.toLowerCase() }),
			el("span", { className: "abbr", text: abbr.toLowerCase() })
		]);
	}

	function buildRow(place, game) {
		const matchup = el("div", { className: "matchup" }, [team(place.abbr)]);
		const state = el("span", { className: "state" });
		place.scoreNode = null;

		if (game.state === "none") {
			state.textContent = "\u2013";
		} else {
			matchup.append(el("span", { className: "sep", text: game.home ? "vs" : "@" }), team(game.opp));
			if (game.state === "pre") {
				state.textContent = game.label;
			} else if (game.state === "in") {
				place.scoreNode = document.createTextNode(game.label);
				state.append(
					el("span", {
						className: "live",
						attrs: { tabindex: "0", role: "button", "aria-label": "show live score", "data-abbr": place.abbr }
					}),
					place.scoreNode
				);
			} else {
				state.append(el("span", { className: game.won ? "win" : "loss", text: game.won ? "W" : "L" }), game.label);
			}
		}
		return [matchup, state];
	}

	// A live game only updates its score text, so its dot stays put under the pointer.
	// Anything else redraws the row when its matchup, state or text changes.
	function paint(place, game) {
		place.li.classList.toggle("idle", game.state === "none");
		const key = game.state === "in" ? "in|" + game.opp : [game.state, game.opp, game.label].join("|");
		if (place.key === key) {
			if (game.state === "in") place.scoreNode.data = game.label;
			return;
		}
		place.key = key;
		place.li.replaceChildren(...buildRow(place, game));
	}

	async function refresh() {
		if (document.hidden) return;
		const board = await getJSON(SCOREBOARD_URLS);
		if (!board) return; // keep what's showing if the request failed

		const events = board.events ?? [];
		for (const place of places) {
			const game = findGame(events, place.abbr);
			games.set(place.abbr, game);
			paint(place, game);
		}
		// The game behind an open card may have just ended
		if (open && games.get(open.abbr)?.state !== "in") closeCard();
	}

	for (const place of places) paint(place, { state: "none", opp: "", label: "" }); // names first, scores when they arrive

	/****************************
	 * Formatting
	 * Same wording as the dashboards: "q3 7:41", "2ot 1:12", "halftime", "end q2".
	 ****************************/
	// 1-4 are quarters, then 1ot, 2ot, 3ot…
	function periodLabel(n) {
		return n <= 4 ? "q" + n : n - 4 + "ot";
	}

	// "1st OT" and "2nd Overtime" become "1ot" and "2ot".
	function shortOT(text) {
		return String(text).replace(/\b(\d)(?:st|nd|rd|th)\s+(?:OT|overtime)\b/gi, "$1ot");
	}

	// Reads the structured period and clock when present, otherwise the "7:41 - 3rd" text.
	function statusLabel(status) {
		const name = status?.type?.name;
		if (name === "STATUS_HALFTIME") return "halftime";

		const text = status?.type?.shortDetail || status?.type?.detail || "";
		let period = Number(status?.period) || 0;
		let clock = status?.displayClock;
		if (!period || !clock) {
			const m = /^(\d+:\d+(?:\.\d+)?)\s*-\s*(\d+)?(?:st|nd|rd|th)?\s*(OT)?/i.exec(text);
			if (m && (m[2] || m[3])) {
				clock = m[1];
				period = m[3] ? 4 + (Number(m[2]) || 1) : Number(m[2]);
			}
		}

		if (name === "STATUS_END_PERIOD" && period) return "end " + periodLabel(period);
		if (period && clock) return `${periodLabel(period)} ${clock}`;
		// Anything else (delays and so on): show ESPN's wording, lightly tidied.
		return shortOT(text).replace(/\bOT\b/gi, "1ot").replace(/\bEnd of (\d)(?:st|nd|rd|th)\b/i, "end q$1");
	}

	// ESPN lists plays oldest to newest; take the highest sequence number to be safe.
	function latestPlay(summary) {
		const plays = summary?.plays;
		if (!plays?.length) return null;
		const sequence = (p) => Number(p.sequenceNumber);
		return plays.reduce((a, b) => (sequence(b) > sequence(a) ? b : a), plays[plays.length - 1]);
	}

	/****************************
	 * Score card
	 * Opens on hover, focus or tap. Shows the scoreboard's numbers straight away, then polls the
	 * game summary (score, clock and latest play) while it stays open.
	 ****************************/
	// Left side reads logo, name, score; the right side mirrors it: score, name, logo.
	function side(c, mirrored) {
		const abbr = c.team?.abbreviation || "";
		const parts = [
			image("logo", LOGO_URL(abbr)),
			el("span", { className: "abbr", text: abbr }),
			el("b", { text: c.score ?? "\u2013" })
		];
		return el("span", { className: "side" }, mirrored ? parts.reverse() : parts);
	}

	function renderCard(abbr, comp, fallbackStatus, play) {
		const me = comp.competitors.find((c) => c.team?.abbreviation === abbr);
		const opp = comp.competitors.find((c) => c !== me);
		if (!me || !opp) return;

		const nodes = [
			el("div", { className: "matchup" }, [
				side(me, false),
				el("span", { className: "sep", text: me.homeAway === "home" ? "vs" : "@" }),
				side(opp, true)
			])
		];

		const status = statusLabel(comp.status ?? fallbackStatus);
		if (status) nodes.push(el("div", { className: "status", text: status }));

		if (play?.text) {
			const athleteId = play.participants?.[0]?.athlete?.id;
			const when = [play.period?.number && periodLabel(play.period.number), play.clock?.displayValue].filter(Boolean).join(" ");
			const text = el("div", {}, []);
			if (when) text.append(el("span", { className: "when", text: when }));
			text.append(shortOT(play.text));
			if (play.scoringPlay && play.scoreValue > 0) text.append(el("span", { className: "pts", text: "+" + play.scoreValue }));

			// Not every player has a headshot: drop the image rather than show a broken one
			nodes.push(
				el("div", { className: "play" }, [...(athleteId ? [image("shot", HEADSHOT_URL + athleteId + ".png", positionCard)] : []), text])
			);
		}

		card.replaceChildren(...nodes);
	}

	// Below the dot, or above it when there is no room, and inside the window
	function positionCard() {
		if (!open) return;
		const rect = open.dot.getBoundingClientRect();
		const width = card.offsetWidth;
		const height = card.offsetHeight;
		const below = rect.bottom + 12;
		card.style.left = Math.max(10, Math.min(rect.left - 20, window.innerWidth - width - 10)) + "px";
		card.style.top = (below + height < window.innerHeight - 10 ? below : Math.max(10, rect.top - height - 12)) + "px";
	}

	async function refreshCard() {
		const current = open;
		if (!current || document.hidden) return;
		const game = games.get(current.abbr);
		if (!game?.event) return;

		const summary = await getJSON(summaryUrls(game.event.id));
		if (open !== current) return; // the card closed or moved on while the request ran

		const comp = summary?.header?.competitions?.[0] ?? game.event.competitions[0];
		renderCard(current.abbr, comp, game.event.status, latestPlay(summary));
		positionCard();
	}

	function openCard(dot) {
		const abbr = dot.dataset.abbr;
		const game = games.get(abbr);
		if (!game || game.state !== "in") return;
		if (open?.dot === dot) return;

		closeCard();
		open = { abbr: abbr, dot: dot, timer: setInterval(refreshCard, CARD_REFRESH_MS) };
		renderCard(abbr, game.event.competitions[0], game.event.status);
		card.hidden = false;
		positionCard();
		refreshCard();
	}

	function closeCard() {
		if (open) clearInterval(open.timer);
		open = null;
		card.hidden = true;
	}

	// On a touch screen a tap also fires mouseover and focusin, which would open the card just before
	// the click closes it again. So touch opens the card from the click handler only.
	const touch = () => window.matchMedia("(hover: none)").matches;

	list.addEventListener("mouseover", (event) => {
		const dot = event.target.closest(".live");
		if (dot && !touch()) openCard(dot);
	});
	list.addEventListener("mouseout", (event) => {
		if (event.target.closest(".live")) closeCard();
	});
	list.addEventListener("focusin", (event) => {
		const dot = event.target.closest(".live");
		if (dot && !touch()) openCard(dot);
	});
	list.addEventListener("focusout", closeCard);
	list.addEventListener("click", (event) => {
		const dot = event.target.closest(".live");
		if (!dot || !touch()) return; // taps only; a mouse already has hover
		if (open?.dot === dot) closeCard();
		else openCard(dot);
	});
	document.addEventListener("click", (event) => {
		if (touch() && open && !event.target.closest(".live")) closeCard(); // a tap anywhere else dismisses it
	});
	document.addEventListener("scroll", closeCard, true);

	document.addEventListener("visibilitychange", () => {
		if (!document.hidden) refresh(); // catch up straight away after the tab was in the background
	});

	refresh();
	setInterval(refresh, SCOREBOARD_REFRESH_MS);
})();