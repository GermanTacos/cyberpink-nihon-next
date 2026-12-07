"use strict";

/****************************
 *
 * Weather
 * Fills every <li data-lat data-lon> in #weather with a city name, its local time, an icon and the
 * current temperature. Hovering or focusing a row opens #weather-card: current conditions, the next
 * 12 hours, today's high and low, rain, wind, humidity and daylight. To add a place, add an <li>:
 *
 *   <li data-name="osaka" data-lat="34.6937" data-lon="135.5023" data-tz="Asia/Tokyo" data-currency="usd/jpy"></li>
 *
 *   data-name      the label shown
 *   data-tz        the city's time zone name; local time and the utc offset follow daylight saving
 *   data-utc       an ISO 8601 offset such as -05:00, used only when there is no data-tz
 *   data-unit      "c" (default) or "f"; "f" also shows wind in mph
 *   data-currency  optional pair such as "usd/jpy": today's rate against its 30 day range, in the card
 *
 * Weather comes from Open-Meteo (open-meteo.com), rates from Frankfurter (frankfurter.dev): free, no
 * keys, worldwide. All places go out in one weather request every 15 minutes while the tab is visible;
 * rates refresh every few hours. Both answers are kept in localStorage, so the rows paint straight away
 * and still show something without a connection. Needs dom.js.
 *
 ****************************/
(() => {
	const list = document.getElementById("weather");
	const card = document.getElementById("weather-card");
	if (!list || !card) return;

	const WEATHER_API = "https://api.open-meteo.com/v1/forecast";
	const RATES_API = "https://api.frankfurter.dev/v2/rates";
	const REFRESH_MS = 15 * 60 * 1000; // Open-Meteo updates current conditions every 15 minutes
	const RATES_REFRESH_MS = 3 * 60 * 60 * 1000; // rates are published once or a few times a day
	const RATES_DAYS = 30;
	const HOURS = 12; // the forecast strip in the card
	const WEATHER_CACHE = "weather-cache";
	const RATES_CACHE = "weather-rates-cache";
	const SVG_NS = "http://www.w3.org/2000/svg";

	// Inner markup for a 64 x 64 viewBox. Constants only, never built from fetched data.
	const ICONS = {
		sunny:
			'<circle class="accent" cx="32" cy="32" r="10"/>' +
			'<g class="accent">' +
			'<line x1="32" y1="8" x2="32" y2="15"/><line x1="32" y1="49" x2="32" y2="56"/>' +
			'<line x1="8" y1="32" x2="15" y2="32"/><line x1="49" y1="32" x2="56" y2="32"/>' +
			'<line x1="15" y1="15" x2="20" y2="20"/><line x1="44" y1="44" x2="49" y2="49"/>' +
			'<line x1="15" y1="49" x2="20" y2="44"/><line x1="44" y1="20" x2="49" y2="15"/>' +
			"</g>",
		night: '<path class="accent" d="M54.5 34A22.5 22.5 0 1 1 30 9.5 17.5 17.5 0 0 0 54.5 34z"/>',
		cloudy: '<path d="M18 46h26a10 10 0 0 0 1.5-19.9A14 14 0 0 0 18.6 28 9 9 0 0 0 18 46z"/>',
		fog: '<path d="M12 20h40M8 32h48M16 44h32"/>',
		rain:
			'<path d="M18 36h26a10 10 0 0 0 1.5-19.9A14 14 0 0 0 18.6 18 9 9 0 0 0 18 36z"/>' +
			'<g class="accent"><line x1="24" y1="44" x2="21" y2="54"/><line x1="34" y1="44" x2="31" y2="54"/><line x1="44" y1="44" x2="41" y2="54"/></g>',
		thunderstorm:
			'<path d="M18 38h26a10 10 0 0 0 1.5-19.9A14 14 0 0 0 18.6 20 9 9 0 0 0 18 38z"/>' +
			'<polygon class="accent-fill" points="34,38 26,50 33,50 29,60 41,45 34,45 38,38"/>',
		snow: '<path d="M32 10v44M13 21l38 22M13 43l38-22"/>'
	};
	const LABELS = { night: "clear night" };

	// WMO weather codes, which Open-Meteo returns, to one of the icons above
	function conditionFor(code, isDay) {
		if (code === 0 || code === 1) return isDay ? "sunny" : "night";
		if (code === 45 || code === 48) return "fog";
		if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "rain";
		if ([71, 73, 75, 77, 85, 86].includes(code)) return "snow";
		if (code >= 95) return "thunderstorm";
		return "cloudy"; // 2 and 3, and anything unexpected
	}

	function icon(condition, label) {
		const svg = document.createElementNS(SVG_NS, "svg");
		svg.setAttribute("class", "weather-icon");
		svg.setAttribute("viewBox", "0 0 64 64");
		if (condition) {
			svg.setAttribute("role", "img");
			svg.setAttribute("aria-label", label || LABELS[condition] || condition);
			svg.innerHTML = ICONS[condition];
		} else {
			svg.setAttribute("aria-hidden", "true"); // keeps the column's width until the first answer
		}
		return svg;
	}

	/****************************
	 * Units and formatting
	 ****************************/
	const pad = (n) => String(n).padStart(2, "0");
	const minus = (n) => (n < 0 ? "\u2212" : "") + Math.abs(n); // a real minus sign, not a hyphen
	const NBSP = "\u00a0";

	function temp(celsius, unit) {
		return Math.round(unit === "f" ? (celsius * 9) / 5 + 32 : celsius);
	}
	function tempText(celsius, unit) {
		return minus(temp(celsius, unit)) + NBSP + "\u00b0" + (unit === "f" ? "F" : "C");
	}
	function windText(kmh, degrees, unit) {
		const compass = ["n", "ne", "e", "se", "s", "sw", "w", "nw"][Math.round(degrees / 45) % 8];
		return (unit === "f" ? Math.round(kmh * 0.621371) + " mph " : Math.round(kmh) + " km/h ") + compass;
	}
	const timeOf = (iso) => (typeof iso === "string" ? iso.slice(11, 16) : "\u2013"); // "2026-12-06T07:12" to "07:12"

	/****************************
	 * Local time
	 * The offset comes from the time zone name when there is one, so it follows daylight saving,
	 * otherwise from the ISO 8601 offset in the markup.
	 ****************************/
	function isoOffset(text) {
		const m = /^([+-])(\d{2}):?(\d{2})$/.exec(text || "");
		return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : null;
	}

	function zoneOffset(tz, date) {
		const parts = new Intl.DateTimeFormat("en-US", {
			timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
			hour: "2-digit", minute: "2-digit", second: "2-digit"
		}).formatToParts(date);
		const get = (type) => Number(parts.find((p) => p.type === type).value);
		const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
		return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
	}

	// Minutes from UTC right now, or null if the place has no usable time zone
	function offsetNow(place) {
		if (place.tz) {
			try {
				return zoneOffset(place.tz, new Date());
			} catch (error) {
				return null;
			}
		}
		return place.utc;
	}

	function offsetLabel(minutes) {
		const h = Math.floor(Math.abs(minutes) / 60);
		const m = Math.abs(minutes) % 60;
		return "utc" + (minutes < 0 ? "\u2212" : "+") + h + (m ? ":" + pad(m) : "");
	}

	function localHour(minutes) {
		return new Date(Date.now() + minutes * 60000).getUTCHours();
	}
	function localClock(minutes) {
		const d = new Date(Date.now() + minutes * 60000);
		return pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes());
	}

	/****************************
	 * Places
	 ****************************/
	const places = [...list.querySelectorAll("li[data-lat][data-lon]")]
		.map((li) => ({
			li: li,
			name: li.dataset.name || "",
			lat: Number(li.dataset.lat),
			lon: Number(li.dataset.lon),
			tz: li.dataset.tz || "",
			utc: isoOffset(li.dataset.utc),
			unit: (li.dataset.unit || "c").toLowerCase() === "f" ? "f" : "c",
			currency: (li.dataset.currency || "").toLowerCase(),
			data: null,
			rates: null
		}))
		.filter((place) => {
			const ok = Number.isFinite(place.lat) && Number.isFinite(place.lon);
			if (!ok) console.warn("weather: skipped a place with bad coordinates:", place.name);
			return ok;
		});
	if (!places.length) return;

	// Draw each row once with "–", then fill it in as data arrives
	for (const place of places) {
		place.timeEl = el("span", { className: "weather-time" });
		place.iconEl = icon(null);
		place.tempEl = el("span", { className: "weather-temp", text: "\u2013" });
		place.li.setAttribute("tabindex", "0");
		place.li.replaceChildren(el("span", { className: "weather-city", text: place.name }), place.timeEl, place.iconEl, place.tempEl);
	}

	function updateClocks() {
		for (const place of places) {
			const minutes = offsetNow(place);
			place.timeEl.textContent = minutes == null ? "" : localClock(minutes);
		}
	}

	// Wake up again right when the minute changes
	function clockLoop() {
		updateClocks();
		const d = new Date();
		setTimeout(clockLoop, (60 - d.getSeconds()) * 1000 - d.getMilliseconds());
	}

	/****************************
	 * Weather data
	 * One entry in the response per place, in the order asked for.
	 ****************************/
	const weatherUrl =
		WEATHER_API +
		"?latitude=" + places.map((p) => p.lat).join(",") +
		"&longitude=" + places.map((p) => p.lon).join(",") +
		"&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m,wind_direction_10m" +
		"&hourly=temperature_2m,weather_code,is_day,precipitation_probability" +
		"&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset" +
		"&forecast_days=2&timezone=auto";

	// Boils one response entry down to what the row and the card show, in Celsius and km/h
	function parseWeather(entry) {
		const c = entry && entry.current;
		if (!c || typeof c.temperature_2m !== "number") return null;

		const h = entry.hourly || {};
		const d = entry.daily || {};
		const times = h.time || [];
		let start = times.indexOf(String(c.time).slice(0, 13) + ":00"); // the hour we are in
		if (start < 0) start = 0;

		const hours = [];
		for (let i = start; i < Math.min(start + HOURS, times.length); i++) {
			hours.push({
				condition: conditionFor(h.weather_code[i], h.is_day[i] === 1),
				temp: h.temperature_2m[i],
				rain: h.precipitation_probability && h.precipitation_probability[i] != null ? h.precipitation_probability[i] : 0
			});
		}

		return {
			condition: conditionFor(c.weather_code, c.is_day === 1),
			temp: c.temperature_2m,
			feels: c.apparent_temperature,
			humidity: c.relative_humidity_2m,
			wind: c.wind_speed_10m,
			windDir: c.wind_direction_10m,
			high: d.temperature_2m_max && d.temperature_2m_max[0],
			low: d.temperature_2m_min && d.temperature_2m_min[0],
			rain: d.precipitation_probability_max ? d.precipitation_probability_max[0] : null,
			sunrise: d.sunrise && d.sunrise[0],
			sunset: d.sunset && d.sunset[0],
			hours: hours
		};
	}

	function renderWeather(data) {
		[].concat(data).forEach((entry, i) => {
			const place = places[i];
			const parsed = place && parseWeather(entry);
			if (!parsed) return;

			place.data = parsed;
			const next = icon(parsed.condition);
			place.iconEl.replaceWith(next);
			place.iconEl = next;
			place.tempEl.textContent = tempText(parsed.temp, place.unit);
		});
		if (openPlace) renderCard(openPlace); // keep an open card current
	}

	/****************************
	 * Exchange rates
	 * Only for places with data-currency. One request per pair: the last 30 days, from which the
	 * latest rate and the range are taken.
	 ****************************/
	function ratesUrl(pair) {
		const [base, quote] = pair.split("/");
		const from = new Date(Date.now() - RATES_DAYS * 86400000).toISOString().slice(0, 10);
		return RATES_API + "?base=" + encodeURIComponent(base) + "&quotes=" + encodeURIComponent(quote) + "&from=" + from;
	}

	// The response is a list of { date, base, quote, rate }
	function parseRates(records, pair) {
		const quote = pair.split("/")[1].toUpperCase();
		const rows = (Array.isArray(records) ? records : [])
			.filter((r) => r.quote === quote && Number.isFinite(r.rate))
			.sort((a, b) => (a.date < b.date ? -1 : 1));
		if (!rows.length) return null;
		const values = rows.map((r) => r.rate);
		return { rate: values[values.length - 1], low: Math.min(...values), high: Math.max(...values) };
	}

	function applyRates(cache) {
		for (const place of places) {
			const entry = place.currency && cache[place.currency];
			place.rates = entry ? parseRates(entry.data, place.currency) : null;
		}
		if (openPlace) renderCard(openPlace);
	}

	/****************************
	 * Cache and polling
	 ****************************/
	function readCache(key) {
		try {
			return JSON.parse(localStorage.getItem(key));
		} catch (error) {
			return null;
		}
	}
	function writeCache(key, value) {
		try {
			localStorage.setItem(key, JSON.stringify(value));
		} catch (error) {
			// storage can be full or blocked; the page works without it
		}
	}

	let weatherFetched = 0;
	let ratesFetched = 0;

	async function refreshWeather() {
		if (document.hidden) return;
		try {
			const response = await fetch(weatherUrl);
			if (!response.ok) throw new Error(response.status + " " + response.statusText);
			const data = await response.json();
			renderWeather(data);
			writeCache(WEATHER_CACHE, { url: weatherUrl, time: Date.now(), data: data });
			weatherFetched = Date.now();
		} catch (error) {
			console.error("weather:", error); // keep whatever is showing
		}
	}

	const pairs = [...new Set(places.map((p) => p.currency).filter(Boolean))];

	async function refreshRates() {
		if (document.hidden || !pairs.length) return;
		const cache = readCache(RATES_CACHE) || {};
		let changed = false;
		for (const pair of pairs) {
			try {
				const response = await fetch(ratesUrl(pair));
				if (!response.ok) throw new Error(response.status + " " + response.statusText);
				cache[pair] = { time: Date.now(), data: await response.json() };
				changed = true;
			} catch (error) {
				console.error("rates " + pair + ":", error);
			}
		}
		if (changed) {
			writeCache(RATES_CACHE, cache);
			applyRates(cache);
			ratesFetched = Date.now();
		}
	}

	/****************************
	 * Forecast card
	 * A .popup opened by hovering or focusing a row; on a touch screen, by tapping it.
	 ****************************/
	let openPlace = null; // the place whose card is showing

	function fact(label, value) {
		return el("div", {}, [el("span", { className: "weather-fact-label", text: label }), el("span", { className: "weather-fact-value", text: value })]);
	}

	function hourCell(hour, label, unit) {
		const rain = el("div", { className: "weather-rain" }, [el("i")]);
		rain.firstChild.style.setProperty("--pct", Math.max(0, Math.min(100, hour.rain)) + "%");
		return el("div", { className: "weather-hour" }, [
			el("span", { className: "weather-hour-label", text: label }),
			icon(hour.condition),
			el("span", { className: "weather-hour-temp", text: minus(temp(hour.temp, unit)) }),
			rain
		]);
	}

	function renderCard(place) {
		const d = place.data;
		if (!d) return;
		const minutes = offsetNow(place);
		const hour = minutes == null ? 0 : localHour(minutes);
		const u = place.unit;

		const nodes = [
			el("div", { className: "weather-card-head" }, [
				el("span", { className: "weather-card-city", text: place.name }),
				el("span", { className: "weather-card-offset", text: minutes == null ? "" : offsetLabel(minutes) })
			]),
			el("div", { className: "weather-now" }, [
				icon(d.condition),
				el("span", { className: "weather-now-temp", text: tempText(d.temp, u) }),
				el("span", { className: "weather-now-sub", text: "feels like " + tempText(d.feels, u) })
			]),
			el("div", { className: "weather-hours" }, d.hours.map((h, i) => hourCell(h, i === 0 ? "now" : pad((hour + i) % 24), u))),
			el("div", { className: "weather-caption", text: "next 12 hours \u00b7 bar is the chance of rain" }),
			el("div", { className: "weather-facts" }, [
				fact("high / low", d.high == null ? "\u2013" : minus(temp(d.high, u)) + "\u00b0 / " + minus(temp(d.low, u)) + "\u00b0"),
				fact("rain", d.rain == null ? "\u2013" : d.rain + "%"),
				fact("wind", windText(d.wind, d.windDir, u)),
				fact("humidity", d.humidity + "%"),
				fact("sun", timeOf(d.sunrise) + "\u2013" + timeOf(d.sunset))
			])
		];

		const fx = place.rates;
		if (fx) {
			const track = el("div", { className: "weather-fx-track" }, [el("i")]);
			const span = fx.high - fx.low;
			track.firstChild.style.setProperty("--pos", (span > 0 ? ((fx.rate - fx.low) / span) * 100 : 50) + "%");
			nodes.push(
				el("div", { className: "weather-fx" }, [
					el("span", { className: "weather-fx-pair", text: place.currency }),
					el("span", { className: "weather-fx-rate", text: fx.rate.toFixed(1) }),
					el("div", { className: "weather-fx-range" }, [el("span", { text: RATES_DAYS + "d" }), el("span", { text: fx.low.toFixed(1) }), track, el("span", { text: fx.high.toFixed(1) })])
				])
			);
		}
		card.replaceChildren(...nodes);
	}

	function showCard(li) {
		const place = places.find((p) => p.li === li);
		if (!place || !place.data) return;

		openPlace = place;
		renderCard(place);
		card.hidden = false;

		// Below the row, or above it when there is no room, and inside the window
		const rect = li.getBoundingClientRect();
		const width = card.offsetWidth;
		const height = card.offsetHeight;
		const below = rect.bottom + 10;
		card.style.left = Math.max(10, Math.min(rect.left, window.innerWidth - width - 10)) + "px";
		card.style.top = (below + height < window.innerHeight - 10 ? below : Math.max(10, rect.top - height - 10)) + "px";
	}

	function hideCard() {
		openPlace = null;
		card.hidden = true;
	}

	const touch = () => window.matchMedia("(hover: none)").matches;

	list.addEventListener("mouseover", (event) => {
		const li = event.target.closest("li");
		if (li && !touch()) showCard(li);
	});
	list.addEventListener("mouseout", hideCard);
	list.addEventListener("focusin", (event) => {
		const li = event.target.closest("li");
		if (li && !touch()) showCard(li);
	});
	list.addEventListener("focusout", hideCard);
	list.addEventListener("click", (event) => {
		const li = event.target.closest("li");
		if (!li || !touch()) return; // taps only; a mouse already has hover
		if (openPlace && openPlace.li === li) hideCard();
		else showCard(li);
	});
	document.addEventListener("click", (event) => {
		if (touch() && !event.target.closest("#weather")) hideCard();
	});
	document.addEventListener("scroll", hideCard, true);

	/****************************
	 * Start
	 ****************************/
	const weatherCache = readCache(WEATHER_CACHE);
	if (weatherCache && weatherCache.url === weatherUrl) {
		renderWeather(weatherCache.data);
		weatherFetched = weatherCache.time;
	}
	const ratesCache = readCache(RATES_CACHE);
	if (ratesCache) {
		applyRates(ratesCache);
		const times = pairs.map((pair) => (ratesCache[pair] ? ratesCache[pair].time : 0));
		ratesFetched = times.length ? Math.min(...times) : 0;
	}

	clockLoop();
	if (Date.now() - weatherFetched >= REFRESH_MS) refreshWeather();
	if (Date.now() - ratesFetched >= RATES_REFRESH_MS) refreshRates();
	setInterval(refreshWeather, REFRESH_MS);
	setInterval(refreshRates, RATES_REFRESH_MS);
	document.addEventListener("visibilitychange", () => {
		if (document.hidden) return;
		// catch up after a background tab
		if (Date.now() - weatherFetched >= REFRESH_MS) refreshWeather();
		if (Date.now() - ratesFetched >= RATES_REFRESH_MS) refreshRates();
	});
})();
