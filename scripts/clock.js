"use strict";

// thanks to Dallas for refactoring this script
const pad = (n) => String(n).padStart(2, "0");

function updateDate() {
	const d = new Date();
	const parts = {
		year: d.getFullYear(),
		month: pad(d.getMonth() + 1),
		day: pad(d.getDate())
	};
	for (const [id, value] of Object.entries(parts)) {
		const node = document.getElementById(id);
		if (node) node.textContent = value; // a missing element must not stop the midnight timer below
	}

	// Wake up again just after midnight, when the date changes
	const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 1);
	setTimeout(updateDate, midnight - d);
}

updateDate();