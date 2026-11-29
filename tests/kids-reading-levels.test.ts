import { describe, expect, it } from 'vitest';
import { SYLLABLE_WORDS, type WordLevel } from '../src/lib/kids/data/syllables';

/**
 * A graded reading sequence, following how Indonesian reading is actually
 * taught (eja suku kata), borrowing Montessori's ordering principle: the
 * easiest pattern first, one new demand at a time.
 *
 * The four levels are not decoration — each adds exactly one difficulty:
 *
 *  1. **Repeat** — the same syllable twice (MA-MA). One pattern to hold.
 *  2. **Vowel change** — same consonant, different vowel (KA-KI). One contrast.
 *  3. **Consonant change** — both syllables differ (BO-LA). Two patterns.
 *  4. **New consonants** — P, N, D, L, G beyond the first three levels.
 *
 * A word that jumps a level would make the sequence a lie, so the level is
 * asserted against the word's own structure, not trusted from the data.
 */
function syllablesOf(word: string): string[] {
	const out: string[] = [];
	for (let i = 0; i < word.length; i += 2) out.push(word.slice(i, i + 2));
	return out;
}

describe('every reading word is phonetically readable', () => {
	it('is made only of open syllables (consonant + vowel)', () => {
		for (const w of SYLLABLE_WORDS) {
			for (const s of w.syllables) {
				expect(s, `${w.word}: "${s}" is not consonant+vowel`).toMatch(/^[BCDFGHJKLMNPQRSTVWYZ][AIUEO]$/);
			}
		}
	});

	it('spells itself when its syllables are joined', () => {
		for (const w of SYLLABLE_WORDS) {
			expect(w.syllables.join(''), `${w.word} does not join up`).toBe(w.word);
		}
	});

	it('is two syllables long — the working-memory range for this age', () => {
		for (const w of SYLLABLE_WORDS) {
			expect(w.syllables.length, `${w.word} is not two syllables`).toBe(2);
		}
	});

	it('names something a child can picture', () => {
		// Montessori's "one word, one object": an abstract word cannot be shown,
		// and a word without a picture is just letters.
		for (const w of SYLLABLE_WORDS) {
			expect(w.icon.trim(), `${w.word} has no picture`).not.toBe('');
		}
	});

	it('has no duplicate words', () => {
		const words = SYLLABLE_WORDS.map((w) => w.word);
		expect(new Set(words).size).toBe(words.length);
	});
});

describe('the levels are ordered by difficulty, and the data proves it', () => {
	const at = (level: WordLevel) => SYLLABLE_WORDS.filter((w) => w.level === level);

	it('every level has words', () => {
		for (const level of [1, 2, 3, 4] as WordLevel[]) {
			expect(at(level).length, `level ${level} is empty`).toBeGreaterThan(0);
		}
	});

	it('level 1 repeats the same syllable', () => {
		for (const w of at(1)) {
			expect(w.syllables[0], `${w.word} is not a repeat`).toBe(w.syllables[1]);
		}
	});

	it('level 2 keeps the consonant and changes only the vowel', () => {
		for (const w of at(2)) {
			const [a, b] = w.syllables;
			expect(a[0], `${w.word} changes its consonant, which is level 3`).toBe(b[0]);
			expect(a[1], `${w.word} repeats its vowel, which is level 1`).not.toBe(b[1]);
		}
	});

	it('level 3 changes the consonant too', () => {
		for (const w of at(3)) {
			expect(w.syllables[0][0], `${w.word} does not change its consonant`).not.toBe(
				w.syllables[1][0]
			);
		}
	});

	it('level 4 introduces consonants not used in levels 1-3', () => {
		const early = new Set<string>();
		for (const level of [1, 2, 3] as WordLevel[]) {
			for (const w of at(level)) for (const s of w.syllables) early.add(s[0]);
		}
		const late = at(4).flatMap((w) => w.syllables.map((s) => s[0]));
		expect(late.some((c) => !early.has(c)), 'level 4 adds no new consonant').toBe(true);
	});

	it('reports at least 16 words, so an area is not exhausted in one sitting', () => {
		expect(SYLLABLE_WORDS.length, 'the reading area has too little content').toBeGreaterThanOrEqual(16);
	});
});

describe('the word list is what a beginner needs first', () => {
	it('starts with the easiest words in file order', () => {
		// LEVEL is the contract; file order should agree with it so the area
		// rotation reads naturally.
		const levels = SYLLABLE_WORDS.map((w) => w.level);
		for (let i = 1; i < levels.length; i++) {
			expect(levels[i], `word ${i} is easier than the one before it`).toBeGreaterThanOrEqual(
				levels[i - 1]
			);
		}
	});

	it('includes the words a child hears every day', () => {
		const words = SYLLABLE_WORDS.map((w) => w.word);
		for (const familiar of ['MAMA', 'PAPA', 'SUSU']) {
			expect(words, `${familiar} is missing`).toContain(familiar);
		}
	});

	it('carries a spoken form that separates the syllables', () => {
		for (const w of SYLLABLE_WORDS) {
			expect(w.spoken, `${w.word} has no spoken form`).toContain(w.syllables.join(' '));
		}
	});
});

describe('every word in the list can actually be played', () => {
	it('has a mission that asks for it', async () => {
		// Regression: 13 of 22 words were added to the data without a mission,
		// so a parent saw 22 words and the child played 9. Content that ships
		// but cannot be reached is not content.
		//
		// Checked against the mission builders' own input rather than against
		// rendered text: a title is prose ("Susun BUKU") and matching prose is a
		// guess, while the word a mission teaches is data the record already
		// holds. Reading missions declare their syllables in `teaches`.
		const { MISSIONS, AREA_ROTATION } = await import('../src/lib/kids/data/missions');
		const inRotation = new Set(AREA_ROTATION.reading);
		const taught = new Set<string>();
		for (const mission of Object.values(MISSIONS)) {
			if (!inRotation.has(mission.id)) continue;
			for (const syllable of mission.teaches?.syllables ?? []) taught.add(syllable.toUpperCase());
		}
		const unreachable = SYLLABLE_WORDS.filter(
			(w) => !taught.has(w.word) && !w.syllables.every((s) => taught.has(s))
		);
		expect(unreachable.map((w) => w.word), 'these words ship but cannot be played').toEqual([]);
	});

	it('every reading mission in the rotation names a real word', async () => {
		const { getMission, AREA_ROTATION } = await import('../src/lib/kids/data/missions');
		for (const id of AREA_ROTATION.reading) {
			expect(getMission(id), `${id} is in the rotation but not defined`).toBeDefined();
		}
	});
});
