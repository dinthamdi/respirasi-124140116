# Tugas 3 STM (IF25-40305): Respiratory Tracking dari Gerak Bahu

- **Nama / NIM:** [ISI]
- **URL app (GitHub Pages):** [ISI, contoh https://username.github.io/nama-repo/03_respiratory_tracking/]
- **Video demo:** [ISI link YouTube unlisted / Drive publik]

Aplikasi webcam live yang melacak gerak vertikal bahu, mengubahnya menjadi sinyal napas, lalu menghitung laju napas (napas per menit). Ada dua metode tracking yang bisa diganti di app: **A (klasik, Lucas-Kanade)** dan **B (pose, MediaPipe)**.

## Cara pakai
1. Buka URL app, klik **Nyalakan kamera**, izinkan akses kamera.
2. Duduk tegak 60-100 cm dari kamera, kepala dan kedua bahu terlihat, cahaya cukup, tahan gerak badan dan tangan.
3. Metode A: seret mouse di video untuk memilih kotak ROI di tepi bahu. Metode B: otomatis.
4. Tunggu 12 detik sampai angka laju napas muncul. Kotak "Preprocessing aktif" bisa dimatikan untuk melihat efeknya.

Menjalankan lokal: `python -m http.server 8000` di folder ini, lalu buka `http://localhost:8000` (kamera butuh localhost atau HTTPS).

## Rancangan Pipeline

> Bagian ini harus kamu pahami dan tulis ulang dengan kata-katamu sendiri. Di bawah ini kerangka dan alasan awalnya, sesuaikan dengan hasil ujimu.

```
Webcam -> [1 Lacak bahu] -> [2 Satu angka/frame] -> [3 Normalisasi] -> [4 Resample 10 Hz]
       -> [5 Detrend] -> [6 Band-pass 0,1-0,7 Hz] -> [7 FFT jendela geser 20 s] -> napas/menit
```

| Langkah | Apa yang dilakukan | Kenapa | Kalau dibuang |
|---|---|---|---|
| 1. Lacak bahu | A: Lucas-Kanade pada grid titik di ROI, median pergeseran vertikal. B: landmark 11 dan 12 | Bahu naik-turun saat napas dan terlihat jelas oleh webcam. Median tahan terhadap titik yang error | [ISI hasil ujimu] |
| 2. Satu angka per frame | A: jumlahkan pergeseran per frame (cumulative sum). B: rata-rata y bahu kiri dan kanan | Gerak napas simetris, rata-rata menekan noise tiap titik | [ISI] |
| 3. Normalisasi | Bagi dengan lebar bahu (B) atau lebar ROI (A) | Supaya skala sinyal tidak bergantung jarak kamera | [ISI] |
| 4. Resample 10 Hz | Interpolasi ke interval waktu seragam | FPS webcam tidak konstan, FFT butuh sampling seragam | [ISI] |
| 5. Detrend | Kurangi garis tren linear | Membuang drift karena badan bergeser pelan, yang di FFT muncul sebagai energi besar di frekuensi rendah | [ISI] |
| 6. Band-pass 0,1-0,7 Hz | Butterworth orde 2 | Setara 6-42 napas/menit. Membuang getar tangan dan noise kamera (frekuensi tinggi) serta drift (frekuensi sangat rendah) | [ISI] |
| 7. FFT jendela geser 20 s | Jendela Hann, zero-padding, ambil puncak di 0,1-0,7 Hz, dikali 60 | Napas periodik, jadi frekuensi dominannya adalah laju napas. Resolusi jendela 20 s sekitar 0,05 Hz atau 3 napas/menit. Zero-padding menghaluskan kurva tapi tidak menambah resolusi asli | [ISI] |
| 8. Median 5 estimasi | Haluskan angka yang tampil, diperbarui tiap 1 detik | Mencegah angka melompat | [ISI] |

**Syarat tampil:** data minimal 12 detik, dan puncak spektrum minimal 4x rata-rata spektrum (kualitas sinyal). Kalau tidak terpenuhi, app menampilkan status "belum jelas".

## Parameter penting
| Parameter | Nilai | Alasan |
|---|---|---|
| Sampling resample | 10 Hz | Napas di bawah 1 Hz, jauh di bawah batas Nyquist |
| Buffer / jendela FFT | 30 s / 20 s | Kompromi akurasi vs kecepatan respons |
| Band-pass | 0,1-0,7 Hz | Rentang napas 6-42 napas/menit |
| LK: jendela, grid, ambang eigenvalue | 13x13 px, step 6 px, 1500 | [ISI setelah tuning] |
| Ambang kualitas | 4x | [ISI setelah tuning] |

## Bukti preprocessing (sebelum vs sesudah)
Tempel grafik dari `img/` (matikan dan nyalakan kotak "Preprocessing aktif" pada napas yang sama):

- Sebelum: `img/sebelum.png`, laju terbaca: [ISI]
- Sesudah: `img/sesudah.png`, laju terbaca: [ISI]
- Pengaruh pada angka: [ISI]

## Uji mandiri
Hitung napas manual 1 menit sambil app berjalan (satu napas = satu naik-turun bahu). Isi hasil ujimu sendiri, jangan diisi perkiraan.

| No | Kondisi napas | Manual (napas/menit) | Metode A | Galat A | Metode B | Galat B | Preprocessing |
|---|---|---|---|---|---|---|---|
| 1 | Pelan | [ISI] | [ISI] | [ISI] | [ISI] | [ISI] | aktif |
| 2 | Normal | [ISI] | [ISI] | [ISI] | [ISI] | [ISI] | aktif |
| 3 | Cepat | [ISI] | [ISI] | [ISI] | [ISI] | [ISI] | aktif |
| 4 | Normal | [ISI] | [ISI] | [ISI] | [ISI] | [ISI] | mati |
| 5 | Normal, sedikit bergerak | [ISI] | [ISI] | [ISI] | [ISI] | [ISI] | aktif |

## Kesimpulan
- Metode terbaik: [ISI A atau B, beserta alasan dari tabel]
- Preprocessing terbaik: [ISI, langkah mana yang paling berpengaruh]

## Keterbatasan
- Sinyal sangat kecil, sehingga sensitif terhadap gerak badan dan getar tangan.
- Metode A bergantung pada tekstur/kontras tepi bahu. Baju polos dengan latar mirip bisa membuat titik sedikit atau drift.
- Metode B bergantung pada bahu yang terlihat penuh dan bisa jitter pada pencahayaan buruk.
- Laju di luar 6-42 napas/menit tidak terdeteksi karena band-pass.
- Angka butuh sekitar 12 detik untuk muncul, dan resolusi jendela 20 s sekitar 3 napas/menit.
- [ISI keterbatasan lain dari ujimu]

## Privasi
Versi web memproses video sepenuhnya di browser. Tidak ada video yang disimpan atau diunggah.

## Bagian yang dibantu AI
Kode app (UI, kamera, grafik, integrasi MediaPipe, implementasi Lucas-Kanade) ditulis dengan bantuan AI (Claude). Rancangan pipeline, pemilihan parameter, pengujian, dan kesimpulan saya sendiri. [SESUAIKAN dengan kenyataan]