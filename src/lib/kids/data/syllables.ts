/**
 * Reading content for Kota Membaca.
 *
 * Indonesian syllables are blissfully simple: almost all are consonant+vowel
 * (BA, BI, BU, BE, BO), which is why syllable building works for a five year
 * old where English phonics would not.
 */

/**
 * How hard a word is to read, following how Indonesian reading is taught.
 *
 * The progression is the whole point: a child who is handed BO-LA before MA-MA
 * is being asked to hold two different patterns at once. Each level adds
 * exactly one new demand.
 */
export type WordLevel = 1 | 2 | 3 | 4;

export interface SyllableWordEntry {
	/** The finished word, e.g. "MA-MA" -> "MAMA". */
	word: string;
	/** The syllables, in order, e.g. ["MA", "MA"]. */
	syllables: string[];
	/** Emoji illustration of the object. */
	icon: string;
	/** Spoken once the word is assembled: "MA-MA, MAMA!" */
	spoken: string;
	/**
	 * 1 = same syllable twice, 2 = same consonant, 3 = different consonants,
	 * 4 = consonants beyond the first three levels.
	 *
	 * Asserted against the word's own structure in
	 * `tests/kids-reading-levels.test.ts`, so the data cannot drift out of
	 * order — a word that says "level 1" but does not repeat is a test failure,
	 * not a subtle unfairness to a child.
	 */
	level: WordLevel;
}

/**
 * Reading content for Kota Membaca.
 *
 * Indonesian syllables are almost all consonant+vowel (BA, BI, BU, BE, BO),
 * which is why syllable building works for a five year old where English
 * phonics would not — and why *this* is the right method for Indonesian rather
 * than a translation of an English one.
 *
 * **On Montessori's Pink Series.** The Pink Series is built on CVC words
 * (cat, dog, pen). Indonesian has almost no CVC words: its words are two open
 * syllables, KV-KV. Copying the Pink Series literally would mean teaching a
 * child words that do not exist in their language. What *is* borrowed is the
 * principle behind it — concrete objects, one word one thing, 100% phonetic,
 * and a strict easy-to-hard order. The ordering shows up here as `level`.
 *
 * **Why the repeats come first.** MA-MA and SU-SU ask the child to notice one
 * pattern twice. KA-KI asks them to notice it *changing*. BO-LA asks for two
 * different patterns. That is the actual difficulty gradient of reading, and
 * the list is ordered to match it.
 */
export const SYLLABLE_WORDS: SyllableWordEntry[] = [
	// --- Level 1: the same syllable twice -----------------------------------
	// One pattern, held twice. The gentlest real word a beginner can read,
	// and the first thing Indonesian reading practice actually uses.
	{ word: 'MAMA', syllables: ['MA', 'MA'], icon: '👩', spoken: 'MA MA, MAMA!', level: 1 },
	{ word: 'PAPA', syllables: ['PA', 'PA'], icon: '👨', spoken: 'PA PA, PAPA!', level: 1 },
	{ word: 'SUSU', syllables: ['SU', 'SU'], icon: '🥛', spoken: 'SU SU, SUSU!', level: 1 },
	{ word: 'BIBI', syllables: ['BI', 'BI'], icon: '👗', spoken: 'BI BI, BIBI!', level: 1 },
	{ word: 'KUKU', syllables: ['KU', 'KU'], icon: '💅', spoken: 'KU KU, KUKU!', level: 1 },
	{ word: 'DADA', syllables: ['DA', 'DA'], icon: '🫀', spoken: 'DA DA, DADA!', level: 1 },

	// --- Level 2: same consonant, different vowel ---------------------------
	// The child must hear that the *vowel* is what changed, not the consonant.
	//
	// This level is deliberately small. Indonesian has very few everyday words
	// with that exact shape: almost every two-syllable noun changes *both*
	// consonants. KAKI is the one a child knows, so it is the one used. Padding
	// the level with invented words would teach nothing and look like a bug.
	{ word: 'KAKI', syllables: ['KA', 'KI'], icon: '🦶', spoken: 'KA KI, KAKI!', level: 2 },

	// --- Level 3: two different patterns ------------------------------------
	// Both syllables differ. This is what the area originally taught, and the
	// largest group of real Indonesian words.
	{ word: 'BAJU', syllables: ['BA', 'JU'], icon: '👕', spoken: 'BA JU, BAJU!', level: 3 },
	{ word: 'BOLA', syllables: ['BO', 'LA'], icon: '⚽', spoken: 'BO LA, BOLA!', level: 3 },
	{ word: 'BUKU', syllables: ['BU', 'KU'], icon: '📗', spoken: 'BU KU, BUKU!', level: 3 },
	{ word: 'MATA', syllables: ['MA', 'TA'], icon: '👁️', spoken: 'MA TA, MATA!', level: 3 },
	{ word: 'ROTI', syllables: ['RO', 'TI'], icon: '🍞', spoken: 'RO TI, ROTI!', level: 3 },
	{ word: 'SAPI', syllables: ['SA', 'PI'], icon: '🐄', spoken: 'SA PI, SAPI!', level: 3 },
	{ word: 'TOKO', syllables: ['TO', 'KO'], icon: '🏪', spoken: 'TO KO, TOKO!', level: 3 },
	{ word: 'SOTO', syllables: ['SO', 'TO'], icon: '🍲', spoken: 'SO TO, SOTO!', level: 3 },
	{ word: 'BATU', syllables: ['BA', 'TU'], icon: '🪨', spoken: 'BA TU, BATU!', level: 3 },

	// --- Level 4: consonants beyond the first three levels ------------------
	// N, P, G, L, D, M on the two-change pattern the child now knows well.
	{ word: 'MEJA', syllables: ['ME', 'JA'], icon: '🪑', spoken: 'ME JA, MEJA!', level: 4 },
	{ word: 'NASI', syllables: ['NA', 'SI'], icon: '🍚', spoken: 'NA SI, NASI!', level: 4 },
	{ word: 'SAPU', syllables: ['SA', 'PU'], icon: '🧹', spoken: 'SA PU, SAPU!', level: 4 },
	{ word: 'GULA', syllables: ['GU', 'LA'], icon: '🍬', spoken: 'GU LA, GULA!', level: 4 },
	{ word: 'TOPI', syllables: ['TO', 'PI'], icon: '🎩', spoken: 'TO PI, TOPI!', level: 4 },
	{ word: 'KADO', syllables: ['KA', 'DO'], icon: '🎁', spoken: 'KA DO, KADO!', level: 4 }
];

/**
 * Every syllable the reading activity can offer as a block.
 *
 * **Derived from the word list first**, then widened with a few extra blocks.
 * It used to be a hand-written palette, and adding words broke it: the new
 * words needed PA, PU, DO, GU, NA, ME and TO, none of which were listed, so the
 * area would have offered blocks that could never spell anything it asked for.
 * Building the base from the data makes that impossible.
 *
 * The extra blocks below are deliberate distractors: they are real Indonesian
 * syllables that look like the answers (same consonant, different vowel, or
 * same vowel, different consonant) without belonging to any word in the set.
 * That gives a child something plausible to reject, which is what makes the
 * question a question.
 */
export const SYLLABLES: string[] = [
	// Every syllable that actually appears in a word, so nothing is unspellable.
	...new Set(SYLLABLE_WORDS.flatMap((w) => w.syllables)),
	// Extra look-alike blocks, so the palette offers choices that are wrong for
	// the right reasons.
	...['BE', 'DI', 'GO', 'LU', 'MI', 'NU', 'RE', 'SA', 'TE']
].filter((s, i, arr) => arr.indexOf(s) === i);

export function getWord(word: string): SyllableWordEntry | undefined {
	return SYLLABLE_WORDS.find((w) => w.word === word.toUpperCase());
}
