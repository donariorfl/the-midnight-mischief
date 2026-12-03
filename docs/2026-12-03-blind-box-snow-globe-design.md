# Blind Box: Bola Salju (design)

Tanggal: 3 Des 2026. Status: disetujui 3 Des 2026, boleh diubah sambil jalan.

Tanda **(usulan)** = isian Claude yang belum dikonfirmasi. Silakan coret atau ubah.

## Niat

Entry desain kuartalan kantor, edisi Christmas, brief "Blind Box": site berbasis randomness.
Pesan: kita tidak pernah tahu tahun depan akan membawa apa.
Berhasil kalau orang kantor impressed. Targetnya craft level Awwwards, interaktif, dan live.

## Pengalaman

1. Masuk ke lembah cekung tertutup salju, malam hari dengan bulan **(usulan)**. Salju turun. Cahaya mengikuti cursor (di HP: jari).
2. Di tengah ada satu bola kaca berisi salju. **(usulan: satu bola, bukan banyak)**
3. Bola di-grab, terangkat, kamera mendekat.
4. Bola dikocok, salju di dalamnya mengamuk.
5. Saat reda, muncul dunia kecil yang tadinya tidak ada. **(usulan)**
6. Satu rekomendasi lagu muncul dan diputar. Tidak harus lagu Natal, cukup terasa Natal.
7. Lembah berubah warna mengikuti lagu, lalu ada tombol share. **(usulan)**
8. Kocok lagi untuk dunia dan lagu lain. **(usulan)**

## Goals

- Terasa berada di sebuah tempat, bukan membuka halaman.
- Bola enak dipegang dan dikocok, tanpa perlu instruksi panjang.
- Hasil tiap orang terasa acak dan layak diceritakan.
- Jalan baik di laptop dan HP. **(usulan: HP boleh versi efek lebih ringan)**

## Non-goals

- Tidak ada banyak mini game, login, atau akun.
- Tidak mengambil data Spotify pengunjung.
- Tidak memakai gimmick dua device.

## Anti-goals (gagal walau jalan)

- Terlihat seperti template 3D atau demo teknis.
- Orang harus baca penjelasan untuk tahu harus ngapain.
- Loading terlalu lama sampai ditinggal.
- Patah-patah di HP kelas menengah.

## Batasan

- Live akhir Desember 2026. **(usulan: target internal 23 Des, sebelum libur)**
- Pemilik proyek tidak bisa Blender. Semua kerja Blender dikerjakan Claude.
- Generate aset AI memakai kredit akun pemilik, jadi selalu tanya dulu.

## Referensi

orchestrated.nl. Yang diambil: lembah cekung, satu objek utama yang interaktif, suasana immersive, cahaya mengikuti cursor. Bukan untuk ditiru bentuk atau warnanya.

## Approaches

| Cara | Plus | Minus |
|---|---|---|
| **A. Full 3D real-time** (dipilih) | Paling immersive, grab dan kocok terasa asli | Paling banyak kerja, HP lemah perlu versi ringan |
| B. 2.5D | Cantik, ringan, cepat | Kamera hampir tidak bisa bergerak |
| C. Spline | Cepat, bisa diedit tanpa kode | Kaca, salju, dan fisika kocok sulit dibuat mewah |

A dipilih karena inti karyanya adalah bola yang bisa dipegang di tempat yang terasa nyata.

## Cara bikin

- Web: Three.js dengan React Three Fiber. **(usulan)**
- Blender 5.2 lewat add-on MCP (localhost:9876): lembah, bola, bake cahaya, export glTF.
- Cahaya semuanya live di browser (PBR, bayangan bulan statis, ambient occlusion). Diubah di revisi kedua: bake tidak bisa mencapai kualitas referensi.
- Detail salju dibuat sendiri (`src/lib/snowDetail.ts`) karena semua scan salju berisi jejak yang terlihat berulang.
- Batu dan tekstur: scan CC0 dari Poly Haven (`blender/fetch_assets.py`, lalu `blender/build_lembah.py`).
- Lagu: embed Spotify, dikurasi manual. **(usulan)** Pengunjung tanpa login hanya dapat cuplikan.
- Isi bola: 5 dunia, tiap dunia boleh punya beberapa lagu. **(usulan)**
- Hosting: Vercel. **(usulan)** Deploy hanya setelah disetujui.

## Urutan kerja

1. **Surface salju (lembah)** di Blender, lalu tampil di browser dengan salju turun dan cahaya cursor.
2. Bola kaca: grab dan kocok. Ini bagian paling berisiko, jadi tidak boleh ditunda lebih jauh.
3. Satu dunia penuh sampai lagu diputar, dari awal sampai akhir.
4. Empat dunia sisanya.
5. Suara, loading, share, versi HP, poles.

Tiap tahap dinilai lewat mata: pemilik proyek melihat hasil di browser dan menunjuk yang jelek.

## Revisi setelah iterasi pertama (feedback pemilik, 3 Des 2026)

- Salju harus tajam dan terasa nyata, bukan lembut ala kartun.
- Lembah berbatu: batu tertutup salju dan permukaan bergundukan.
- Ada lapisan foreground supaya terasa dalam.
- Cahaya cursor punya kedalaman: berjalan di atas permukaan 3D.
- Kamera miring halus mengikuti cursor (parallax).
- Cahaya bulan dan salju turun harus immersive, tanpa transisi yang patah.

## Revisi kedua (feedback pemilik, 3 Des 2026)

- Kualitas objek, shader, dan bayangan harus mendekati referensi.
- Salju di batu harus menyatu, bukan cat putih.
- Cursor tanpa orb, hanya cahayanya.
- Desa batu tua di latar belakang; jendela menyala dan mati secara dinamis, pencahayaannya immersive.

## Revisi ketiga (feedback pemilik, 3 Des 2026)

- Bulan hanya terlihat separuh: terpotong tepi atas layar.
- Jendela yang mati harus menyatu dengan temboknya.
- Salju di batu harus menyatu sempurna dengan salju sekitarnya.
- Sudut pandang lebih rendah.

## Revisi keempat (feedback pemilik, 3 Des 2026)

- Rumah di pojok kiri diganti serigala 3D (CC BY-NC, lihat CREDITS.md; kreditnya tampil di pojok site), jauh di belakang supaya halus; saat diam tetap bergerak (nunduk, nengok, ekor, napas) dan sesekali melolong. Site harus tetap non-komersial.

## Revisi kelima (feedback pemilik, 4 Des 2026)

- Serigala diganti mercusuar di bukit kiri dengan sorot berputar, supaya lebih dramatis. Batasan non-komersial dari model serigala ikut hilang.
- Cahaya bulan di perumahan harus realistis: sisi menghadap bulan terang dingin, sisi lain gelap, hangat hanya di kaki tembok.

## Revisi keenam (feedback pemilik, 4 Des 2026)

- Saat lembah diam, semua jendela menyala. Mati-nyala baru terjadi saat spinning slot.
- Cahaya mercusuar harus realistis, termasuk saat menyorot ke kamera.

## Tahap 2: bola kaca (disetujui pemilik, 4 Des 2026)

- Bola kaca bersalju ukuran sedang melayang di tengah cekungan; isinya kado merah berpita hijau.
- Diam: melayang, salju di dalam berputar pelan, tulisan kecil "Tahan". Hover: lebih terang dan miring mengikuti cursor.
- Ditahan 3 detik sampai penuh: salju dalam mengamuk, cahaya terkumpul, salju lembah tersedot, kamera maju sedikit.
- Lampu mati per rumah (bukan per jendela), urutan acak, makin lama makin rapat.
- Mercusuar makin cepat sampai maksimal 5x (2,2 detik per putaran).
- Dilepas sebelum penuh: kembali tenang. Dilepas saat penuh: ledakan cahaya (rolling slot menyusul di tahap berikutnya).

## Revisi tahap 2 (feedback pemilik, 4 Des 2026)

Menggantikan "lampu mati satu-satu": mekaniknya hold-and-release seperti slot.

- Ditahan: desa gelap, cahaya meloncat antar rumah, makin cepat. Dilepas: mengerem lalu terkunci di satu rumah.
- Percepatan mercusuar dan salju yang tersedot harus benar-benar terasa.
- Bola harus terasa kaca sungguhan; tertarik halus ke cursor.
- Ada efek dreamy (shader) selama ditahan.
- Semua tulisan di site berbahasa Inggris.

## Revisi tahap 2 kedua (feedback pemilik, 4 Des 2026)

- Setelah dilepas, lama pengereman lampu jendela dan mercusuar mengikuti kecepatan terakhir saat ditahan.
- Pecahnya bola harus immersive, bukan sekadar hilang.
- Bola kaca tanpa alas.

## Revisi tahap 2 ketiga (feedback pemilik, 4 Des 2026)

Menggantikan pecahan kaca dan kado terbang: saat dilepas, bola langsung hilang dan yang tersisa adalah gema berlapis yang immersive.

## Revisi tahap 2 keempat (feedback pemilik, 4 Des 2026)

- Transisi dari berputar, makin kencang, sampai bola hilang harus mulus sebagai satu gerakan: mengerut, mekar sambil meleleh jadi cahaya, gema lahir dari tepi kacanya. Tidak ada nilai yang melompat antar frame (dikunci oleh `src/lib/motion.test.ts`).

## Pilihan efek lepas (pemilik, 4 Des 2026)

Gabungan Warp dan Starburst: tarikan masuk, bintang lensa, lompatan garis kecepatan, lalu kerlip jatuh. Menggantikan gelembung gema.

## Efek lepas final (pemilik, 4 Des 2026)

Menggantikan Warp: flashbang lembut, lalu efek teler dan dreamy sesudahnya (pandangan ganda, buram yang pelan-pelan fokus, warna pudar, denyut, kamera oleng).

## Selesai tahap 1 kalau

- Lembah terlihat sebagai cekungan salju yang lembut, dengan ruang jelas untuk bola di tengah.
- Salju turun dan cahaya mengikuti cursor dengan mulus di laptop.
- Pemilik proyek bilang mood-nya sudah kena.

## Belum diputuskan (tidak menghambat tahap 1)

- Daftar lagu: siapa yang pilih dan berapa banyak.
- Nama atau logo kantor perlu tampil atau tidak.
- Bahasa teks di site.
- Ada wejangan pendek bersama lagunya atau tidak.
- Judul karya.

## Diserahkan ke builder

Bentuk detail lembah, palet, shader, kamera, dan transisi, selama sesuai niat di atas.
