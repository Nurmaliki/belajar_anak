# TEAM.md — satu sumber tunggal tim Dunia Pintar 3D

Tim ini adalah satu tim Herdr (`hc`) di dalam satu repo. Tidak ada cross-repo. Konfigurasi mesin
ada di `.team.json`; protokol peran ada di dokumen ini. Bila keduanya berbeda, **dokumen ini
menang**, lalu perbaiki `.team.json`.

Mulai: `./scripts/start-kids-team.sh` (`--check` untuk memeriksa prasyarat tanpa menyalakan apa pun).

## Peran

| Terminal | Template Herdr | Boleh edit | Tugas |
| --- | --- | --- | --- |
| `dunia-team-lead` | `konten-3d-lead` | ya, pemilik edit akhir | Orkestrator: rencana, delegasi, putuskan lolos/tidak |
| `dunia-team-plan` | `konten-3d-plan` | tidak | Perencana read-only: `PLAN`/`STEPS`/`VERIFY`/`RISKS` |
| `dunia-team-coder` | `konten-3d-coder` | `src`, `tests`, `scripts`, `static` | Implementasi + jalankan verifikasi |
| `dunia-team-verify` | `konten-3d-verify` | tidak | Jalankan suite di terminal sekali pakai, laporkan exit code nyata |
| `dunia-team-review` | `konten-3d-review` | tidak | Review independen diff belum-commit |

Semua peran memakai `pi --thinking off --model 9router/tokenharbor/deepseek-v4.1-flash:free`.
Alasan: `opencode` tidak bisa digerakkan teksnya lewat `hc send`.

## Verifikasi

Satu repo (`app`, path `.`), dijalankan berurutan:

```bash
npm run check     # svelte-check, wajib 0 error 0 warning
npm run test      # vitest run
npm run build     # production build
```

## Alur kerja

1. **Lead** membaca `AGENTS.md`, `docs/TEAM.md`, `.team.json`; menyusun rencana.
2. Bila tugas menyentuh >1 modul atau ada risiko arsitektur: delegasi ke `dunia-team-plan` lebih dulu,
   `hc wait dunia-team-plan`, `hc read dunia-team-plan --lines 150`.
3. Delegasi ke coder dengan instruksi eksplisit: file, perilaku yang diharapkan, command verifikasi,
   format laporan. `hc send dunia-team-coder "..."` → `hc wait dunia-team-coder` →
   `hc read dunia-team-coder --lines 150`. Jangan menyimpulkan hasil dari status terminal.
4. **Verifikasi di terminal terpisah, bukan di agen lead:**

   ```bash
   hc run --bg --no-notify --name dunia-verify-1 --cwd . "npm run check" ; hc wait dunia-verify-1 ; hc read dunia-verify-1 --lines 80
   ```

   Ulangi untuk `npm run test` dan `npm run build`, atau delegasikan ke `dunia-team-verify`.
5. **Review:** `hc send dunia-team-review "audit diff belum commit di repo ini"`. Reviewer menjalankan
   sendiri `git status --short`, `git diff`, `git diff --staged`; temuan
   `CRITICAL`/`HIGH`/`MEDIUM`/`LOW` + `path:line` + perbaikan konkret; jawaban berakhir tepat
   `APPROVED` (tanpa CRITICAL/HIGH) atau `CHANGES_REQUIRED`.
6. **Tutup loop hanya bila** ketiga suite exit `0` **dan** review `APPROVED`. Laporkan ke user:
   file berubah, exit code nyata, verdict, plus bukti `git status --short` dan `git diff --stat`
   yang dijalankan lead sendiri.
7. Maksimal **satu** putaran perbaikan otomatis; putaran kedua butuh keputusan user.

## Aturan tetap

- Tidak ada commit, push, merge, atau force push tanpa persetujuan eksplisit user.
- Tanpa hukuman: jangan tambah nyawa, timer, leaderboard, area terkunci, atau mekanik "kalah".
  Jawaban salah harus selalu bisa dicoba ulang.
- Jangan hapus/rombak modul yang berjalan "supaya rapi"; usulkan dulu.
- Jangan mengarang aset: tidak ada `.glb`/audio di repo ini. Bubu = primitif Three.js, narasi =
  `speechSynthesis`, aset baru wajib lewat `AssetManager` dengan fallback prosedural.
- Aturan import: engine tidak import Svelte, activities tidak import Three.js/DOM, engine tidak
  menyentuh storage.
- Dilarang: `rm -rf`, `DROP`, `TRUNCATE`, `DELETE` tanpa `WHERE`, `git reset --hard`, force push.
- Jangan buka/tulis `.env*` (kecuali `.env.example`), `*.key`, `*.pem`. Backup ber-timestamp
  sebelum mengubah config: `cp -p <file> <file>.bak.$(date +%Y%m%d%H%M%S)`.
- Jangan menyentuh repo lain.
- Klaim PASS wajib disertai perintah yang benar-benar dijalankan.

## Pemulihan

- Terminal tidak merespons: `hc get <name> | jq -r '.first_message.sent'` harus `true`; periksa
  `hc read <name>` sebelum mengirim ulang agar tidak duplikat.
- Nama terminal unik; jangan menyalakan nama yang sudah hidup (`start-kids-team.sh` melewatinya).
- `hc wait` yang berakhir `blocked` = butuh manusia. Jangan `sleep`; laporkan ke user.
- `hc kill` hanya untuk terminal milik tim ini, lalu jalankan ulang skrip start.

## Orkestrasi lewat OpenCode (alternatif tanpa Herdr)

`.opencode/commands/orchestrate.md` menjalankan rantai subagent
`kids-planner` → `kids-coder` → `kids-tester` → `kids-reviewer` di dalam satu sesi OpenCode.
Aturan produk dan verifikasi sama dengan di atas.