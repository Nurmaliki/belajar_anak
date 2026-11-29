/**
 * Self-correcting placement: the Montessori property, on a screen.
 *
 * **What Montessori gets right.** A wooden letter in the pink series physically
 * does not fit the wrong slot. The child discovers the mistake by feel, with no
 * adult watching and no one telling them they were wrong. That is why the
 * material teaches self-reliance rather than compliance.
 *
 * **What this module copies is exactly that and nothing else:** a syllable
 * either fits the slot or it does not. The refusal is silent — no "salah", no
 * wobble that reads as a reprimand, no score. A child is never told they failed;
 * they simply try the piece somewhere else.
 *
 * **What it does not copy** is the physical object. These are rules the panel
 * and the session both follow so they cannot disagree — the session decides
 * whether the pick was accepted, and the panel shows the same answer.
 *
 * Kept free of Three.js and Svelte so it can be unit tested.
 */

/**
 * Whether a syllable fits the slot at `slotIndex`.
 *
 * `answer` is the whole ordered word, so this can tell "the wrong syllable"
 * from "the right syllable, too early" — two very different mistakes, and only
 * the second is what a Montessori slot actually prevents.
 */
export function slotAccepts(answer: readonly string[], slotIndex: number, syllable: string): boolean {
	if (slotIndex < 0 || slotIndex >= answer.length) return false;
	if (typeof syllable !== 'string' || syllable.length === 0) return false;
	return answer[slotIndex] === syllable;
}

/**
 * What the panel may say when a piece is refused.
 *
 * Deliberately reports only what the **piece** is, never what the child did
 * wrong. "MA tidak masuk di sini" is a fact about the block; "Kamu salah" is a
 * verdict about the child, and this game does not pass verdicts.
 *
 * The tests assert this string never contains a judging word.
 */
export function placeHint(accepted: boolean, syllable: string): string {
	return accepted ? `${syllable} masuk!` : `${syllable} belum pas di sini`;
}

/**
 * Whether the panel should play the "does not fit" feedback at all.
 *
 * Always `false`. It exists as a named function so the decision is explicit
 * and testable rather than an accident of a missing branch: there is no wrong
 * buzzer in a Montessori classroom, and a refusal needs no sound to be
 * understood.
 */
export function refusalPlaysSound(): boolean {
	return false;
}
