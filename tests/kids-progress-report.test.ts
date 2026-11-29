import { describe, expect, it } from 'vitest';
import { emptyProgress } from '../src/lib/kids/game/ProgressTypes';
import { applyMissionResult, applyMissionWrong } from '../src/lib/kids/game/MissionReward';
import { getMission } from '../src/lib/kids/data/missions';
import { summarizeAreas } from '../src/lib/kids/game/AreaSummary';
import { buildReport, reportFilename, REPORT_SCHEMA } from '../src/lib/kids/game/ProgressReport';

function sample() {
	let p = emptyProgress();
	p = applyMissionResult(p, getMission('letter-a')!); // clean
	p = applyMissionWrong(p, 'letter-b'); // fumbled
	p = applyMissionResult(p, getMission('letter-b')!);
	p = applyMissionResult(p, getMission('pitch-tinggi')!);
	return p;
}

describe('the report is honest about what it does and does not know', () => {
	it('labels its schema so a future reader can tell shapes apart', () => {
		expect(buildReport(emptyProgress(), summarizeAreas(emptyProgress())).schema).toBe(REPORT_SCHEMA);
	});

	it('states that no per-day history exists', () => {
		const r = buildReport(sample(), summarizeAreas(sample()));
		const text = r.notes.join(' ');
		expect(text).toMatch(/tidak menyimpan waktu selesainya tiap misi/i);
		expect(text).toMatch(/tidak memuat riwayat per hari/i);
	});

	it('states that no personal data is held', () => {
		const text = buildReport(sample(), summarizeAreas(sample())).notes.join(' ');
		expect(text).toMatch(/Tidak ada nama, usia, atau data pribadi/i);
	});

	it('explains "Dikuasai" in the same terms the dashboard uses', () => {
		const text = buildReport(sample(), summarizeAreas(sample())).notes.join(' ');
		expect(text).toMatch(/tanpa pernah salah lebih dahulu/i);
	});

	it('carries no identifier beyond the learning record itself', () => {
		const r = buildReport(sample(), summarizeAreas(sample()));
		const json = JSON.stringify(r).toLowerCase();
		for (const banned of ['childname', 'username', 'email', 'deviceid', 'age']) {
			expect(json, `report leaks ${banned}`).not.toContain(banned);
		}
	});
});

describe('the report reflects the record', () => {
	it('reports mastered and practising separately, matching the labels', () => {
		const p = sample();
		const r = buildReport(p, summarizeAreas(p));
		// letter-a clean, letter-b fumbled, pitch-tinggi clean
		expect(r.summary.mastered).toBe(2);
		expect(r.summary.practising).toBe(1);
	});

	it('never reports a fumbled mission as answered correctly first time', () => {
		const p = sample();
		const r = buildReport(p, summarizeAreas(p));
		const b = r.missions.find((m) => m.id === 'letter-b')!;
		expect(b.answeredCorrectlyFirstTime).toBe(false);
		expect(b.mastery).toBe('practising');
	});

	it('lists only missions that were actually completed', () => {
		const p = sample();
		const r = buildReport(p, summarizeAreas(p));
		expect(r.missions.length).toBe(p.completedMissions.length);
		for (const m of r.missions) expect(m.completedCount).toBeGreaterThan(0);
	});

	it('carries one area row per area, with counts that add up', () => {
		const p = sample();
		const r = buildReport(p, summarizeAreas(p));
		expect(r.areas.length).toBe(r.summary.areasTotal);
		const done = r.areas.reduce((n, a) => n + a.missionsDone, 0);
		expect(done).toBe(p.completedMissions.length);
	});

	it('reports play time in whole minutes', () => {
		const p = { ...emptyProgress(), totalPlayTimeSeconds: 125 };
		expect(buildReport(p, summarizeAreas(p)).summary.playTimeMinutes).toBe(2);
	});

	it('is valid JSON that survives a round trip', () => {
		const p = sample();
		const r = buildReport(p, summarizeAreas(p));
		expect(JSON.parse(JSON.stringify(r))).toEqual(r);
	});
});

describe('the filename is recognisable and dated', () => {
	it('includes the date so repeated exports are distinguishable', () => {
		const name = reportFilename(new Date(2026, 2, 7));
		expect(name).toBe('dunia-pintar-progres-2026-03-07.json');
	});

	it('is a .json file', () => {
		expect(reportFilename(new Date()).endsWith('.json')).toBe(true);
	});
});
