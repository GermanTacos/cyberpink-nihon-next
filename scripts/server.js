"use strict";

/****************************
 *
 * Servers
 * Fills every <li> in #servers with a server's name, IP and cpu / memory / disk meters. Each <li>
 * names where its numbers come from. A Proxmox VE node:
 *
 *   <li data-name="node1" data-ip="192.168.1.70" data-pve="http://192.168.1.70:8444" data-node="node1"></li>
 *
 *   data-pve   base address of the proxy in front of the Proxmox API (see below)
 *   data-node  the node's name in Proxmox
 *
 * Or any service that answers a plain GET with percentages, such as the one planned for the NAS:
 *
 *   <li data-name="nas" data-ip="192.168.1.20" data-json="http://192.168.1.20:8090/stats"></li>
 *   which returns { "cpu": 12, "mem": 80, "disk": 93 }
 *
 *   data-name  the label shown
 *   data-ip    the address shown beside it (optional, defaults to the host in the URL)
 *
 * For a node, this reads GET /api2/json/nodes/<node>/status: cpu is its load, memory its RAM used,
 * and disk the root filesystem used. Proxmox sends no CORS headers, so a browser can't call it
 * directly; put a small reverse proxy in front that adds them and holds the API token, so no token
 * lives in this page. A failed server shows "–" and dims.
 *
 * Checks every 30 seconds while the tab is visible. Needs dom.js.
 *
 ****************************/
(() => {
	const list = document.getElementById("servers");
	if (!list) return;

	const REFRESH_MS = 30000;
	const TIMEOUT_MS = 8000;
	const HIGH_AT = 80; // at or above this percent the fill turns red
	const METRICS = [
		{ key: "cpu", label: "cpu" },
		{ key: "mem", label: "memory" },
		{ key: "disk", label: "disk" }
	];

	/****************************
	 * Sources
	 * Each turns a response into { cpu, mem, disk } as percentages, or null where unknown.
	 ****************************/
	function percent(value) {
		const number = Number(value);
		return value == null || !Number.isFinite(number) ? null : Math.max(0, Math.min(100, Math.round(number)));
	}

	function ratio(used, total) {
		return total > 0 ? percent((used / total) * 100) : null;
	}

	// Proxmox: { data: { cpu: 0-1, memory: { used, total }, rootfs: { used, total } } }
	function parsePve(json) {
		const d = json.data ?? {};
		return {
			cpu: percent(d.cpu * 100),
			mem: ratio(d.memory?.used, d.memory?.total),
			disk: ratio(d.rootfs?.used, d.rootfs?.total)
		};
	}

	// Generic: { cpu, mem, disk } already as percentages
	function parseJson(json) {
		return { cpu: percent(json.cpu), mem: percent(json.mem), disk: percent(json.disk) };
	}

	function hostOf(url) {
		try {
			return new URL(url).hostname;
		} catch (error) {
			return "";
		}
	}

	// One entry per <li> in the markup that says where its data comes from
	const servers = [...list.querySelectorAll("li")]
		.map((li) => {
			const d = li.dataset;
			let url = d.json;
			let parse = parseJson;
			if (d.pve) {
				if (!d.node) {
					console.warn("server: skipped " + (d.name || "a row") + ": data-pve needs data-node");
					return null;
				}
				url = d.pve.replace(/\/+$/, "") + "/api2/json/nodes/" + encodeURIComponent(d.node) + "/status";
				parse = parsePve;
			}
			if (!url) return null;
			return { li: li, name: d.name || d.node || "", ip: d.ip ?? hostOf(url), url: url, parse: parse, meters: {} };
		})
		.filter(Boolean);
	if (!servers.length) return;

	/****************************
	 * Rows
	 * Drawn once with "–", then updated in place so the bars can animate.
	 ****************************/
	function buildMeter(server, metric) {
		const fill = el("div", { className: "meter-fill" });
		const value = el("span", { className: "meter-value" });
		const track = el("div", { className: "meter-track", attrs: { role: "meter", "aria-label": server.name + " " + metric.label, "aria-valuemin": "0", "aria-valuemax": "100" } }, [fill]);
		server.meters[metric.key] = { fill: fill, value: value, track: track };
		return el("div", { className: "meter" }, [el("span", { className: "meter-label", text: metric.label }), track, value]);
	}

	function setMeter(meter, pct) {
		if (pct == null) {
			meter.fill.style.setProperty("--pct", "0%");
			meter.fill.classList.remove("is-high");
			meter.track.removeAttribute("aria-valuenow");
			meter.value.textContent = "\u2013";
			return;
		}
		meter.fill.style.setProperty("--pct", pct + "%");
		meter.fill.classList.toggle("is-high", pct >= HIGH_AT);
		meter.track.setAttribute("aria-valuenow", pct);
		meter.value.textContent = pct + "%";
	}

	function setValues(server, values) {
		server.li.classList.toggle("is-offline", !values);
		for (const metric of METRICS) setMeter(server.meters[metric.key], values ? values[metric.key] : null);
	}

	for (const server of servers) {
		server.li.className = "server";
		server.li.replaceChildren(
			el("div", { className: "server-head" }, [
				el("span", { className: "server-name", text: server.name }),
				el("span", { className: "server-ip", text: server.ip })
			]),
			...METRICS.map((metric) => buildMeter(server, metric))
		);
		setValues(server, { cpu: null, mem: null, disk: null }); // "–" until the first answer
	}

	/****************************
	 * Polling
	 ****************************/
	async function update(server) {
		try {
			const response = await fetch(server.url, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
			if (!response.ok) throw new Error(response.status + " " + response.statusText);
			setValues(server, server.parse(await response.json()));
		} catch (error) {
			console.error("server " + server.name + ":", error);
			setValues(server, null);
		}
	}

	let lastRefresh = 0;

	async function refresh() {
		if (document.hidden) return;
		lastRefresh = Date.now();
		await Promise.all(servers.map(update));
	}

	refresh();
	setInterval(refresh, REFRESH_MS);
	document.addEventListener("visibilitychange", () => {
		if (!document.hidden && Date.now() - lastRefresh >= REFRESH_MS) refresh(); // catch up after a background tab
	});
})();