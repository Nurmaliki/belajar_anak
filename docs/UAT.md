# UAT — User Acceptance Test: Dunia Pintar 3D

Dokumen skenario penerimaan untuk rilis produksi. Setiap skenario bisa dijalankan
dengan Playwright **visible** (`node scripts/uat-run.mjs`) sehingga orang tua /
pengembang dapat **menonton** alurnya sambil melihat bukti otomatis.

> Prinsip produk (AGENTS.md): **tidak ada hukuman** — tidak ada nyawa, timer,
> leaderboard, atau area terkunci. Jawaban salah selalu bisa dicoba ulang.
> Semua skenario di bawah menguji sifat itu.

---

## Lingkup & Pengaturan

- **Perangkat target**: tablet / HP Android modern (chrome), laptop desktop.
- **Browser uji**: Chromium (Playwright), window terlihat, viewport desktop 1280×800.
- **Aplikasi**: build dev server `http://localhost:5175`.
- **Data**: setiap skenario dimulai dari kondisi bersih / dapat diulang.

---

## Skenario UAT

### UAT-1 — Boot & menu utama
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 1.1 | Buka halaman `/` | Kanvas 3D muncul, menu enam area tampil |
| 1.2 | Perhatikan tampilan | Langit gradien, awan melayang, Bubu terlihat di dunia |
| 1.3 | Klik tombol **Main** | Dunia masuk, misi berhitung pertama (3 apel) mulai |
| **Kriteria** | — | Tidak ada error konsol; WebGL aktif |

### UAT-2 — Berhitung: mengumpulkan apel
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 2.1 | Kumpulkan 3 apel | Hitungan bertambah 1 per apel, tidak dobel saat tap ulang |
| 2.2 | Semua terkumpul | Tombol jawaban muncul (hanya setelah semua apel diambil) |

### UAT-3 — Jawaban salah TANPA hukuman
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 3.1 | Pilih jawaban salah | Tetap dalam misi, bisa coba lagi, tidak berkurang apa pun |
| 3.2 | Pilih jawaban benar | Bintang diberikan, misi selesai, panel menutup |

### UAT-4 — Menyusun kata (suku kata)
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 4.1 | Coba suku kata salah | Slot tidak terisi, misi lanjut |
| 4.2 | Susun semua suku kata benar | Kata tersusun, misi menang |

### UAT-5 — Penjumlahan (kelompok)
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 5.1 | Lihat 2 kelompok objek + tanda plus | 5 objek total (3+2) |
| 5.2 | Jawab salah | Tetap dalam misi, retry |
| 5.3 | Jawab benar (5) | Menang, bintang |

### UAT-6 — Membandingkan kelompok
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 6.1 | Pilih kelompok salah (lebih kecil) | Tetap dalam misi |
| 6.2 | Pilih kelompok lebih besar | Menang |

### UAT-7 — Mengurutkan kelompok
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 7.1 | Pilih tumpukan salah (terbesar dulu) | Tidak terisi, retry |
| 7.2 | Susun dari paling sedikit → paling banyak | Semua slot terisi, menang |

### UAT-8 — Pengurangan
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 8.1 | Lihat apel: 3 sisa + 2 dicoret | Butang 3 angka |
| 8.2 | Jawab angka yang dicoret (salah) | Retry tanpa hukuman |
| 8.3 | Jawab sisa benar | Menang |

### UAT-9 — Huruf: suara dulu, tanpa menulis di layar
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 9.1 | Misi huruf | Prompt berupa **gambar** + narasi suara, contoh kata **tidak dicetak** |
| 9.2 | Jawab huruf benar | Menang |

### UAT-9b — Tebak suara hewan (Hutan Hewan)
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 9b.1 | Masuk misi "Siapa yang Bersuara?" | Tombol speaker besar tampil, **tanpa gambar hewan** |
| 9b.2 | Sebelum suara berbunyi, coba ketuk jawaban | **Tombol terkunci** — tidak ada yang dinilai salah |
| 9b.3 | Tunggu / ketuk speaker | Suara hewan terdengar, tombol terbuka |
| 9b.4 | Pilih hewan salah | Panel bergoyang, misi lanjut, tanpa hukuman |
| 9b.5 | Pilih hewan benar | Menang, bintang |
| **Kriteria** | — | Anak yang mengetuk dalam keadaan sunyi **tidak pernah** dicatat salah |

### UAT-9c — Pola warna (Kebun Warna)
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 9c.1 | Masuk misi "Pola Merah Kuning" | Lima bundaran warna + satu slot kosong "?" |
| 9c.2 | Pilih warna yang ada di pola tapi bukan urutannya (Merah) | Retry, tidak menang |
| 9c.3 | Pilih warna yang benar (Kuning) | Slot terisi, menang |

### UAT-9d — Pulau Musik: nada tinggi vs rendah
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 9d.1 | Masuk area Pulau Musik (ikon 🎵 di menu) | Patung xylophone terlihat; misi "Mana yang Lebih Tinggi?" mulai |
| 9d.2 | Perhatikan dua titik nada | Titik terisi satu per satu saat nada berbunyi |
| 9d.3 | Ketuk jawaban sebelum **kedua** nada berbunyi | Tombol terkunci; **tidak dinilai salah** |
| 9d.4 | Setelah kedua nada, pilih "Rendah" (salah) | Retry, tanpa hukuman |
| 9d.5 | Pilih "Tinggi" | Menang, bintang, tercatat di dashboard |

### UAT-9e — Bantuan bertahap: membantu tanpa menghukum
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 9e.1 | Salah 1 kali | **Tidak ada bantuan** — 4 pilihan tetap; satu salah adalah berpikir |
| 9e.2 | Salah 2 kali | Pilihan menyempit jadi **2**, jawaban benar tetap ada |
| 9e.3 | Salah 4 kali | Jawaban benar **ditandai** (hijau + panah) |
| 9e.4 | Tekan jawaban yang ditandai | Misi tetap selesai — bantuan bukan hukuman |
| **Kriteria** | — | Bantuan tidak pernah menghilangkan jawaban benar |

### UAT-9f — Posisi tombol tidak bisa dihafal
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 9f.1 | Buka misi yang sama 5 kali | Urutan tombol **berbeda** tiap kunjungan |

### UAT-9g — Misi suara tetap bisa dipahami tanpa dengar
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 9g.1 | Masuk misi tebak suara | Muncul **gelombang suara** + tulisan "Suara hewan" |
| 9g.2 | Baca tulisan | Tidak menyebut nama hewan (tidak membocorkan jawaban) |

### UAT-9h — Membaca: jembatan huruf → suku kata
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 9h.1 | Masuk Kota Membaca | Misi pertama **"B dan A"**, bukan langsung kata |
| 9h.2 | Lihat layar | `B + A = ?` — dua huruf terpisah, tidak ada "BA" yang terbaca |
| 9h.3 | Pilih BA | Menang; suku kata diucapkan |

### UAT-9i — Membaca: kata bertingkat
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 9i.1 | Misi MAMA | 2 slot, balok MA |
| 9i.2 | Seret (drag) MA ke slot | Slot menyala saat diseret; balok masuk |
| 9i.3 | Ketuk (tap) MA | **Tetap bekerja** — tap tidak boleh rusak oleh drag |
| 9i.4 | Seret balok salah | Ditolak **diam-diam**; tidak ada "salah"/bunyi buzzer |

### UAT-9j — Membaca: koreksi diri (Montessori)
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 9j.1 | Letakkan suku kata salah | Balok tidak masuk, **tanpa** kata yang menghakimi anak |
| 9j.2 | Coba slot lain | Bisa terus mencoba, tanpa batas |

### UAT-10 — Bimo, pemandu ramah
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 10.1 | Berjalan mendekat | Bimo menoleh mengikuti Bubu |
| 10.2 | Tap Bimo | Bimo melompat, kembali tenang |
| 10.3 | Menang misi | Bimo bersorak |

### UAT-11 — Lemari aksesori: semuanya terbuka
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 11.1 | Buka lemari dari HUD | Semua aksesori + "tanpa", **tidak ada yang terkunci/disabled** |
| 11.2 | Pilih mahkota | Bubu memakai mahkota (geometry nyata) |
| 11.3 | Tutup, reload | Mahkota masih terpasang (tersimpan) |

### UAT-12 — Dashboard orang tua: data tersimpan
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 12.1 | Buka `/parent`, jawab kunci aritmatika | Halaman terbuka |
| 12.2 | Cek kartu | Bintang, misi selesai, menit bermain, huruf dikenal |
| 12.3 | Cek per area | Satu baris per area; area selesai; area belum dicoba |
| 12.4 | Cek **Coba berikutnya** | Rekomendasi misi dari area paling tertinggal |
| 12.5 | Status suara | Info suara perangkat ditampilkan |
| 12.6 | Cek **Penguasaan** | Angka Dikuasai / Sedang dilatih / Belum dicoba / Benar sekali coba |
| 12.7 | Belum ada misi selesai | "Benar sekali coba" menampilkan **—**, bukan 0% |
| 12.8 | Selesaikan 1 misi bersih + 1 misi dengan salah | Dikuasai=1, Sedang dilatih=1 |
| 12.9 | Cek **Latihan yang Membantu** | Misi yang masih salah muncul, tersulit dulu |
| 12.10 | Cek **Ide Bermain Tanpa Layar** | Saran hanya dari area yang sudah dicoba |
| 12.11 | Cek catatan grafik | Halaman **menyatakan** tidak ada grafik waktu (data waktu tidak disimpan) |
| 12.12 | Tekan **Unduh Data (JSON)** | Berkas `.json` terunduh, berisi ringkasan + catatan keterbatasan |

### UAT-13 — PWA: installable & offline
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 13.1 | Audit installability (manifest + sw) | Manifest valid, service worker terdaftar, icon ada |
| 13.2 | Muat ulang dengan SW aktif | Aset audio disajikan dari cache |

### UAT-14 — Ketahanan: penyimpanan gagal bukan akhir dunia
| Langkah | Langkah user | Hasil diharapkan |
|---|---|---|
| 14.1 | Simulasi IndexedDB tidak tersedia | Game tetap berjalan (memori), dan **banner peringatan muncul** |

---

## Hasil & Bukti

Setiap skenario runner mencetak `PASS`/`FAIL`. Screenshot tersimpan di
`uat-artifacts/`. Ringkasan akhir: `ALL PASSED` atau daftar `FAILED`.

## Catatan

- Uji dengan suara: pastikan perangkat punya audio → narasi Gadis terdengar.
- Uji offline sungguhan: buka PWA, aktifkan modus pesawat, dan buka ulang.
- Uji di HP: gunakan viewport sempit → muncul saran "putar layar".
