/**
 * Help that arrives when a child is stuck — and only then.
 *
 * **Why this exists.** Before it, every wrong answer did exactly the same
 * thing: wobble, say "try again", restore. A child who genuinely did not
 * understand was invited to guess again, and again, indefinitely. That is
 * gentle, but it is not *teaching* — and it is the single biggest gap between
 * this game and a good adult sitting beside the child.
 *
 * **Why it is staged rather than immediate.** Help that arrives on the first
 * mistake takes the question away before the child has finished thinking.
 * A wrong answer is often a hypothesis being tested, and interrupting it
 * teaches the child that trying is pointless. So the first mistake gets no
 * help at all — it gets another turn.
 *
 * The three stages, and the reasoning for each threshold:
 *
 *  - **0–1 wrong** — no help. One wrong answer is thinking, not failing.
 *  - **2 wrong** — narrow the choice to two. Four buttons is a lot to hold in
 *    working memory at three years old; two is answerable. The correct answer
 *    is *always* kept, so the question is still the same question.
 *  - **4 wrong** — show the answer. By this point the child is not choosing,
 *    they are guessing, and further guessing teaches nothing. The correct
 *    button is marked so the child learns the association, then the mission
 *    can be completed.
 *
 * Nothing here ever *removes* the child's ability to answer, and nothing locks
 * a mission. This is the same no-punishment rule the rest of the game holds —
 * help is not a penalty, it is the game noticing.
 *
 * Kept free of Three.js and Svelte so every threshold is unit tested.
 */

/** How many wrong answers before the choice is narrowed. */
export const NARROW_AT = 2;
/** How many wrong answers before the answer is pointed out. */
export const REVEAL_AT = 4;
/** How many choices remain once narrowed. */
export const NARROWED_COUNT = 2;

export type ScaffoldStage = 'none' | 'narrowed' | 'revealed';

/**
 * Which stage of help applies after `wrongAttempts` mistakes.
 *
 * Total and ordered: `wrongAttempts` only ever grows, so the stage can only
 * move forward. It never returns to `'none'` within a mission, because taking
 * help away mid-question would be worse than never offering it.
 */
export function scaffoldStage(wrongAttempts: number): ScaffoldStage {
	if (wrongAttempts >= REVEAL_AT) return 'revealed';
	if (wrongAttempts >= NARROW_AT) return 'narrowed';
	return 'none';
}

/**
 * The choices to show, given how many wrong answers there have been.
 *
 * `correctAnswer` is required, not optional: the whole safety property of
 * narrowing is that the right answer is still on screen. A caller that forgot
 * to pass it would silently make the question unanswerable, so the signature
 * does not allow it.
 *
 * The kept set is `[correctAnswer, ...one wrong one]` in the *original* order,
 * so the buttons do not jump around at the moment help arrives — a layout
 * change mid-thought is its own confusion.
 */
export function visibleChoices(
	choices: readonly string[],
	correctAnswer: string,
	wrongAttempts: number,
	tried: readonly string[] = []
): string[] {
	const stage = scaffoldStage(wrongAttempts);
	if (stage === 'none') return [...choices];

	const distractors = choices.filter((c) => c !== correctAnswer);
	if (distractors.length === 0) return [...choices];

	// Prefer a distractor the child has *not* already rejected: offering back
	// the one they just eliminated makes the narrowed pair trivial.
	const untried = distractors.filter((c) => !tried.includes(c));
	const keepOne = (untried.length > 0 ? untried : distractors)[
		(untried.length > 0 ? untried : distractors).length - 1
	];

	const keep = new Set<string>([correctAnswer, keepOne]);
	// Original order, so the surviving buttons do not jump when help appears.
	return choices.filter((c) => keep.has(c));
}

/**
 * Whether the correct answer should be marked as *the* answer.
 *
 * Only at the reveal stage. Marking earlier would answer the question.
 */
export function shouldReveal(wrongAttempts: number): boolean {
	return scaffoldStage(wrongAttempts) === 'revealed';
}
