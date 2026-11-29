/**
 * Where each answer button sits on screen.
 *
 * **The problem this solves.** Mission content is intentionally deterministic:
 * `distractors()` picks the same distractors for the same mission on every
 * visit, so a child recognises the question. That part is good. But the array
 * order also decided which *slot* held the answer, and the slot never moved.
 * So a child could learn "the answer is the second button" and win every time
 * without reading the prompt — which is not learning, and it made the
 * dashboard's "mastered" label untrustworthy.
 *
 * Two things must be true at once, and they pull in opposite directions:
 *
 *  - **The question must be stable** across visits (recognition helps a
 *    three-year-old).
 *  - **The answer's position must not be** (otherwise it can be memorised).
 *
 * Shuffling satisfies both: the same four options, in a different order.
 *
 * The shuffle is seeded rather than `Math.random()`, for two reasons: a
 * replayed mission keeps a stable layout *within* a run (so a half-second
 * glance away does not move the buttons under the child's finger), and it is
 * testable.
 *
 * Kept free of Three.js and Svelte so the rule can be tested in Node.
 */

/**
 * A deterministic Fisher–Yates shuffle.
 *
 * Seeded, so `shuffleChoices(x, 5)` always gives the same order — see the note
 * above on why stability within a run matters. The seed is derived per mission
 * run by the engine, not per mission id, so two visits differ.
 */
export function shuffleChoices(choices: readonly string[], seed: number): string[] {
	const out = [...choices];
	if (out.length < 2) return out;

	// A small, well-distributed PRNG. `mulberry32` is enough here: the goal is
	// "not the authored order", not cryptographic randomness.
	let state = (Math.floor(seed) >>> 0) || 0x9e3779b9;
	const next = (): number => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};

	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(next() * (i + 1));
		const tmp = out[i];
		out[i] = out[j];
		out[j] = tmp;
	}
	return out;
}

/**
 * A seed that differs between mission runs but is stable within one.
 *
 * The engine calls this once when a mission begins. Using the mission id alone
 * would reproduce the same layout every visit; using `Math.random()` would
 * reshuffle if the panel ever re-rendered. A counter plus the mission id gives
 * a new order per run and a fixed order during it.
 */
export function runSeed(missionId: string, runCounter: number): number {
	let hash = 2166136261;
	for (let i = 0; i < missionId.length; i++) {
		hash ^= missionId.charCodeAt(i);
		hash = Math.imul(hash, 16777619);
	}
	return (hash ^ Math.imul(runCounter + 1, 0x9e3779b9)) >>> 0;
}
