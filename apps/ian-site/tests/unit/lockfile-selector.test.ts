import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const lockfile = JSON.parse(
	readFileSync(fileURLToPath(new URL("../../../../package-lock.json", import.meta.url)), "utf8"),
) as { packages: Record<string, { version?: string }> };

describe("domutils copies in the shared lockfile", () => {
	it("keeps every resolved copy at or above 4.1.0", () => {
		const copies = Object.entries(lockfile.packages).filter(([location]) =>
			/(^|\/)node_modules\/domutils$/.test(location),
		);
		expect(copies.length).toBeGreaterThan(0);
		for (const [location, { version }] of copies) {
			const match = version?.match(/^(\d+)\.(\d+)\.(\d+)$/);
			expect(match, location).toBeTruthy();
			if (!match) continue;
			const [, major, minor] = match.map(Number);
			expect(major > 4 || (major === 4 && minor >= 1), `${location}: ${version}`).toBe(true);
		}
	});
});
