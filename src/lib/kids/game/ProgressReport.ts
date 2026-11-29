import type { ChildProgress } from './ProgressTypes';
import type { AreaSummary } from './AreaSummary';
import { learningSnapshot, summarizeMissions } from './ProgressInsights';
import { AREA_ORDER, getArea } from '../data/areas';
import { MISSIONS, AREA_ROTATION } from '../data/missions';

/**
 * A portable, parent-owned report of what the record actually contains.
 *
 * **Why this exists.** Everything a child has done lives in this browser's
 * IndexedDB and nowhere else. A parent who wants to ask a teacher, a
 * paediatrician or a therapist "is this normal?" has nothing to show. That is
 * not a privacy win, it is a dead end — and it makes the game hard to take
 * seriously as an educational tool rather than a toy.
 *
 * The report is deliberately **plain JSON with human-readable keys**. Not a
 * PDF (a parent cannot check what it says), not a binary export (nobody can
 * open it). A file a parent can open in any text editor is the honest form.
 *
 * What it contains, and what it deliberately does not:
 *  - **Contains** the learning totals, per-area coverage, per-mission mastery
 *    and the play time. That is all the record holds.
 *  - **Does not contain** any identifier. There is no child name, no age, no
 *    device id, no account — because none of those are ever stored. The report
 *    cannot leak what was never collected.
 *  - **Does not invent a trend.** The record has no per-mission timestamps, so
 *    the report says so explicitly in `notes` rather than leaving a reader to
 *    assume the single `generatedAt` is a history.
 */

export interface ProgressReport {
	schema: string;
	generatedAt: string;
	/** Plain-language explanation of what the numbers mean and do not mean. */
	notes: string[];
	summary: {
		missionsCompleted: number;
		missionsTotal: number;
		mastered: number;
		practising: number;
		untouched: number;
		/** Percent, or null when nothing has been finished. */
		firstTryRate: number | null;
		areasStarted: number;
		areasFinished: number;
		areasTotal: number;
		totalStars: number;
		playTimeMinutes: number;
		lastPlayedAt: string | null;
	};
	areas: {
		id: string;
		name: string;
		missionsDone: number;
		missionsTotal: number;
		percent: number;
		stars: number;
	}[];
	masteredContent: {
		numbers: number[];
		letters: string[];
		syllables: string[];
		animals: string[];
		shapes: string[];
		colors: string[];
		music: string[];
	};
	missions: {
		id: string;
		title: string;
		area: string;
		completedCount: number;
		/** True only when it has never been answered wrongly. */
		answeredCorrectlyFirstTime: boolean;
		mastery: string;
	}[];
}

/** The schema tag, so a future reader can tell two report shapes apart. */
export const REPORT_SCHEMA = 'dunia-pintar-progress-report/1';

export function buildReport(progress: ChildProgress, areas: AreaSummary[]): ProgressReport {
	const snap = learningSnapshot(progress);
	const missions = summarizeMissions(progress);
	const lp = progress.learningProgress;

	return {
		schema: REPORT_SCHEMA,
		generatedAt: new Date().toISOString(),
		notes: [
			'Laporan ini dibuat di perangkat ini dan tidak dikirim ke mana pun.',
			'Tidak ada nama, usia, atau data pribadi anak yang tersimpan, karena aplikasi tidak pernah memintanya.',
			'"Dikuasai" berarti misi dijawab benar tanpa pernah salah lebih dahulu. Misi yang pernah salah tetap dihitung sedang dilatih, meski diulang dan berhasil.',
			'Aplikasi tidak menyimpan waktu selesainya tiap misi, jadi laporan ini tidak memuat riwayat per hari.',
			'Durasi bermain adalah perkiraan total, bukan jadwal.'
		],
		summary: {
			missionsCompleted: snap.completed,
			missionsTotal: snap.total,
			mastered: snap.mastered,
			practising: snap.practising,
			untouched: snap.untouched,
			firstTryRate: snap.firstTryRate,
			areasStarted: snap.areasStarted,
			areasFinished: snap.areasFinished,
			areasTotal: snap.areasTotal,
			totalStars: progress.totalStars,
			playTimeMinutes: Math.round(progress.totalPlayTimeSeconds / 60),
			lastPlayedAt: progress.lastPlayedAt
		},
		areas: AREA_ORDER.map((id) => {
			const row = areas.find((a) => a.id === id);
			const rotation = AREA_ROTATION[id] ?? [];
			return {
				id,
				name: getArea(id).name,
				missionsDone: rotation.filter((m) => progress.completedMissions.includes(m)).length,
				missionsTotal: rotation.length,
				percent: row?.percent ?? 0,
				stars: row?.stars ?? 0
			};
		}),
		masteredContent: {
			numbers: [...lp.correctNumbers].sort((a, b) => a - b),
			letters: [...lp.correctLetters].sort(),
			syllables: [...lp.correctSyllables].sort(),
			animals: [...lp.correctAnimals].sort(),
			shapes: [...lp.correctShapes].sort(),
			colors: [...lp.correctColors].sort(),
			music: [...lp.correctMusic].sort()
		},
		missions: missions
			.filter((m) => m.completedCount > 0)
			.map((m) => ({
				id: m.id,
				title: m.title,
				area: getArea(m.area).name,
				completedCount: m.completedCount,
				answeredCorrectlyFirstTime: m.firstTry,
				mastery: m.confidence
			}))
	};
}

/**
 * A filename a parent can recognise in a downloads folder.
 *
 * Dated, because a parent may export more than once and needs to tell the
 * files apart. No child name — there is none to use.
 */
export function reportFilename(at: Date): string {
	const yyyy = at.getFullYear();
	const mm = String(at.getMonth() + 1).padStart(2, '0');
	const dd = String(at.getDate()).padStart(2, '0');
	return `dunia-pintar-progres-${yyyy}-${mm}-${dd}.json`;
}

/** Every mission id the report could mention, for validation in tests. */
export function knownMissionIds(): string[] {
	return AREA_ORDER.flatMap((id) => AREA_ROTATION[id]).filter((mid) => MISSIONS[mid] !== undefined);
}
