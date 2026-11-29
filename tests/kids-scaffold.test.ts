import { describe, expect, it } from 'vitest';
import {
	scaffoldStage,
	visibleChoices,
	shouldReveal,
	NARROW_AT,
	REVEAL_AT,
	NARROWED_COUNT
} from '../src/lib/kids/game/Scaffold';

const choices = ['A', 'B', 'C', 'D'];
const answer = 'B';

describe('help arrives in stages, and never on the first mistake', () => {
	it('gives no help at all after the first wrong answer', () => {
		// One wrong answer is a hypothesis being tested. Interrupting it teaches
		// the child that trying is pointless.
		expect(scaffoldStage(0)).toBe('none');
		expect(scaffoldStage(1)).toBe('none');
	});

	it('narrows the choice after the second wrong answer', () => {
		expect(scaffoldStage(NARROW_AT)).toBe('narrowed');
		expect(scaffoldStage(NARROW_AT + 1)).toBe('narrowed');
	});

	it('points out the answer once the child is only guessing', () => {
		expect(scaffoldStage(REVEAL_AT)).toBe('revealed');
		expect(scaffoldStage(REVEAL_AT + 5)).toBe('revealed');
	});

	it('only ever moves forward as mistakes accumulate', () => {
		const order = { none: 0, narrowed: 1, revealed: 2 };
		let previous = -1;
		for (let n = 0; n <= 10; n++) {
			const rank = order[scaffoldStage(n)];
			expect(rank, `help went backwards at ${n} mistakes`).toBeGreaterThanOrEqual(previous);
			previous = rank;
		}
	});
});

describe('narrowing keeps the question answerable', () => {
	it('always keeps the correct answer on screen', () => {
		for (let n = 0; n <= 10; n++) {
			expect(visibleChoices(choices, answer, n), `answer lost at ${n} wrong`).toContain(answer);
		}
	});

	it('leaves the full set alone until help starts', () => {
		expect(visibleChoices(choices, answer, 0)).toEqual(choices);
		expect(visibleChoices(choices, answer, 1)).toEqual(choices);
	});

	it('reduces to exactly two once it narrows', () => {
		const shown = visibleChoices(choices, answer, NARROW_AT);
		expect(shown).toHaveLength(NARROWED_COUNT);
	});

	it('keeps the surviving buttons in their original order', () => {
		// A layout that reshuffles at the moment help appears is its own
		// confusion; the remaining buttons must not jump.
		const shown = visibleChoices(choices, answer, NARROW_AT);
		const originalOrder = choices.filter((c) => shown.includes(c));
		expect(shown).toEqual(originalOrder);
	});

	it('survives a two-choice question without collapsing to one', () => {
		const two = ['A', 'B'];
		const shown = visibleChoices(two, 'B', NARROW_AT);
		expect(shown).toContain('B');
		expect(shown.length).toBeGreaterThan(1);
	});
});

describe('revealing is its own stage', () => {
	it('does not mark the answer before the reveal threshold', () => {
		expect(shouldReveal(0)).toBe(false);
		expect(shouldReveal(NARROW_AT)).toBe(false);
	});

	it('marks the answer once the child is only guessing', () => {
		expect(shouldReveal(REVEAL_AT)).toBe(true);
	});
});

describe('the engine can see how many attempts were actually made', () => {
	it('counts every wrong attempt, including repeats of the same button', async () => {
		const { ChoiceSession } = await import('../src/lib/kids/activities/choices/ChoiceSession');
		const s = new ChoiceSession({ choices: ['A', 'B', 'C', 'D'], answer: 'A' });
		// A child pressing the same wrong button four times must reach the
		// reveal stage. Counting *unique* wrong choices never gets past 1, which
		// is why the help never appeared in the browser.
		for (let i = 0; i < 4; i++) {
			s.answer('B');
			s.acknowledgeWrong();
		}
		expect(s.wrongChoices, 'unique wrong choices is still one').toEqual(['B']);
		expect(s.wrongAttempts, 'but four attempts were made').toBe(4);
	});
});
