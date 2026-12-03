# Tugas 3 STM (IF25-40305): Respiratory Tracking dari Gerak Bahu

- **Nama / NIM:** Dintani Metha Hamdi / 124140116
- **Repo (folder tugas):** https://github.com/dinthamdi/respirasi-124140116/tree/main/03_respiratory_tracking
- **URL app (GitHub Pages):** https://dinthamdi.github.io/respirasi-124140116/03_respiratory_tracking/
- **Video demo:** [ISI link YouTube unlisted / Google Drive publik]

Aplikasi webcam live yang melacak gerak vertikal bahu, mengubahnya menjadi sinyal napas, lalu menghitung laju napas (napas per menit). Ada dua metode tracking yang bisa diganti langsung di app: **Metode A (klasik, Lucas-Kanade buatan sendiri)** dan **Metode B (pose, MediaPipe PoseLandmarker)**.

## Cara pakai
1. Buka URL app, klik **Nyalakan kamera**, lalu izinkan akses kamera. Jika izin ditolak, app menampilkan pesan error.
2. Duduk tegak 60-100 cm dari kamera. Kepala dan kedua bahu harus terlihat, cahaya cukup, dan tahan gerak badan dan tangan.
3. **Metode A:** seret mouse di video untuk memilih kotak ROI di sepanjang tepi bahu (pakai baju yang kontras dengan latar). **Metode B:** otomatis, dua titik merah menandai bahu. Model dimuat saat Metode B dipilih pertama kali, jadi butuh internet.
4. Tunggu 12 detik sampai angka muncul. Status "data belum cukup" tampil sebelum itu, dan "sinyal belum jelas" tampil jika kualitas puncak spektrum rendah.
5. Kotak **Preprocessing aktif** bisa dimatikan untuk membandingkan sinyal sebelum dan sesudah.

**Menjalankan lokal:** jalankan `python -m http.server 8000` di folder ini, lalu buka `http://localhost:8000`. Kamera hanya jalan di localhost atau HTTPS, jadi file tidak bisa dibuka dengan klik dua kali.

## Rancangan Pipeline

```
Webcam -> [1 Lacak bahu] -> [2 Satu angka per frame] -> [3 Normalisasi] -> [4 Buffer 30 s]
       -> [5 Resample 10 Hz] -> [6 Detrend] -> [7 Band-pass 0,1-0,7 Hz]
       -> [8 DFT jendela Hann maks. 20 s] -> [9 Puncak x 60 + cek kualitas] -> [10 Median 5 estimasi] -> napas/menit
```

| Langkah | Apa yang dilakukan | Kenapa | Kalau dibuang |
|---|---|---|---|
| 1. Lacak bahu | A: frame dikecilkan ke 320x240 grayscale, Lucas-Kanade (jendela 13x13) pada grid titik di ROI, titik bertekstur lemah dibuang, ambil median pergeseran vertikal. B: landmark bahu 11 dan 12 (abaikan jika visibility < 0,5) | Bahu naik-turun saat napas dan terlihat jelas oleh webcam. Median tahan terhadap titik yang salah melacak | Tidak ada sinyal. Tanpa median, satu titik yang salah melacak membuat sinyal melompat |
| 2. Satu angka per frame | A: jumlahkan pergeseran vertikal tiap frame (cumulative sum) menjadi y(t). B: rata-rata y kedua bahu | Napas menggerakkan kedua bahu bersama. Rata-rata menekan noise tiap titik | Sinyal hanya dari satu titik atau satu bahu, lebih berisik |
| 3. Normalisasi | A: bagi dengan lebar ROI. B: bagi dengan jarak x antar bahu dalam piksel | Skala sinyal tidak bergantung pada jarak ke kamera | Amplitudo berubah ketika jarak duduk berubah |
| 4. Buffer 30 detik | Simpan sampel (waktu, y) dari 30 detik terakhir | Cukup panjang untuk jendela spektrum 20 detik dan grafik, cukup pendek agar app tetap responsif | Tidak ada data untuk dihitung |
| 5. Resample 10 Hz | Interpolasi linear ke interval waktu seragam | FPS webcam tidak konstan, sedangkan filter dan DFT mengandaikan sampling seragam | Sampel tidak berjarak sama, frekuensi di spektrum bergeser |
| 6. Detrend linear | Kurangi garis tren dengan least squares | Membuang drift pelan akibat badan bergeser, yang di spektrum menjadi energi besar di frekuensi rendah | Drift menutupi puncak napas, terutama dekat 0,1 Hz |
| 7. Band-pass 0,1-0,7 Hz | Biquad Butterworth orde 2: satu high-pass 0,1 Hz dan dua low-pass 0,7 Hz | Rentang napas 6-42 napas/menit. Membuang drift (terlalu lambat) dan getar tangan atau noise kamera (terlalu cepat) | Puncak palsu di luar rentang napas bisa menang atas puncak napas |
| 8. DFT dengan jendela Hann | Ambil maks. 20 detik terakhir, kalikan jendela Hann, hitung spektrum pada 0,1-0,7 Hz langkah 0,005 Hz | Napas periodik, jadi frekuensi dominan adalah laju napas. Jendela Hann mengurangi kebocoran spektrum di tepi jendela | Tidak ada cara menemukan frekuensi dominan. Tanpa Hann, spektrum lebih bocor dan puncak kurang jelas |
| 9. Puncak x 60 dan kualitas | Frekuensi puncak x 60 = napas/menit. Kualitas = puncak / rata-rata spektrum di band. Jika < 4, tampilkan "sinyal belum jelas" dan jangan perbarui angka | Puncak yang tidak menonjol dari spektrum lainnya kemungkinan noise, bukan napas | Angka tetap tampil walau sinyal berantakan, dan bisa salah |
| 10. Median 5 estimasi | Angka yang tampil adalah median dari 5 estimasi terakhir (satu estimasi per detik) | Mencegah angka melompat karena satu estimasi yang buruk | Angka mengikuti setiap fluktuasi estimasi sesaat |

Syarat tampil: data minimal 12 detik, dan kualitas puncak spektrum minimal 4.

Dua langkah kecil tambahan dalam kode: 2 detik awal hasil filter dibuang (`TRIM`) untuk menyingkirkan sisa transien filter, dan state awal filter diinisialisasi ke sampel pertama untuk memperkecil transien itu.

## Parameter penting
Semua parameter ada sebagai konstanta di bagian atas `js/app.js`.

| Parameter | Nilai | Alasan |
|---|---|---|
| Sampling resample (`FS`) | 10 Hz | Napas jauh di bawah 1 Hz, jauh di bawah batas Nyquist |
| Buffer (`WIN`) | 30 s | Menampung jendela spektrum dan grafik |
| Data minimum (`MINS`) | 12 s | Angka pertama muncul lebih cepat. Jendela awal lebih pendek sehingga resolusi lebih kasar |
| Jendela DFT maks. (`FFTW`) | 20 s | Resolusi sekitar 0,05 Hz (3 napas/menit), cukup responsif |
| Band (`F_LO`, `F_HI`) | 0,1-0,7 Hz | Rentang napas 6-42 napas/menit |
| Langkah frekuensi (`F_STEP`) | 0,005 Hz | Menghaluskan kurva spektrum. Resolusi asli tetap ditentukan panjang jendela |
| Ambang kualitas (`QMIN`) | 4 | Menyaring sinyal yang sangat berantakan. Dari pengamatan, gelombang rapi bernilai sekitar 6-7 dan gelombang berantakan sekitar 4-5 |
| Interval estimasi (`UPDATE_MS`) | 1000 ms | Median 5 estimasi berarti penghalusan sekitar 5 detik |
| Buang awal filter (`TRIM`) | 2 s | Membuang sisa transien filter |
| LK: jendela, grid, ambang eigenvalue | 13x13 px, step 6 px, 1500 | Jendela sesuai ketentuan. Step 6 px menjaga cepat di frame 320x240. Ambang 1500 menyaring area polos seperti tembok. Belum dibandingkan dengan nilai lain secara sistematis |

## Bukti preprocessing (sebelum vs sesudah)
Pada napas yang sama, matikan lalu nyalakan kotak "Preprocessing aktif" (kalau mati, sinyal hanya dikurangi rata-ratanya).

- Sebelum (preprocessing mati):
  ![sebelum](img/sebelum.png)
  Laju terbaca: 6,0 napas/menit, kualitas sinyal 11x
- Sesudah (preprocessing aktif):
  ![sesudah](img/sesudah.png)
  Laju terbaca: 22,8 napas/menit, kualitas sinyal 5x
- Pengaruh preprocessing pada grafik dan angka: Tanpa preprocessing, grafik
  didominasi tren naik yang lambat (drift) sehingga puncak spektrum jatuh di
  batas bawah band, 0,1 Hz atau 6 napas/menit, dan angka tidak mencerminkan
  napas. Kualitas 11x tinggi karena energi drift terpusat di satu frekuensi,
  bukan karena sinyalnya bersih. Dengan preprocessing, tren dibuang oleh detrend
  dan band-pass, gelombang napas muncul di sekitar nol, dan angka berubah
  menjadi 22,8 napas/menit. Kedua screenshot memakai ROI yang sama, tetapi
  diambil pada saat yang berbeda dalam satu sesi, sehingga bukan napas yang
  persis sama. Hitungan manualku: 22 napas/menit.
## Uji mandiri
Napas dihitung manual selama 1 menit (satu napas = satu naik-turun bahu) sambil app berjalan, lalu angka app dicatat pada akhir menit itu. Galat = |angka app - manual| dalam napas/menit.

| No | Kondisi napas | Manual (napas/menit) | Metode A | Galat A | Metode B | Galat B | Preprocessing |
|---|---|---|---|---|---|---|---|
| 1 | Pelan | 16 | 18,6 | 2,6 | 17,7 | 1,7 | aktif |
| 2 | Normal | 20 | 20,7 | 0,7 | 18,9 | 1,1 | aktif |
| 3 | Cepat | 35 | 32,7 | 2,3 | 30,2 | 4,8 | aktif |
| | **Rata-rata galat** | | | **1,87** | | **2,53** | |

Catatan kondisi uji (kamera, cahaya, baju, jarak): kamera laptop asus nitro v15, cahaya lampu, biru dan hitam, 100cm

## Kesimpulan
- Metode terbaik: Metode A (Lucas-Kanade), karena rata-rata galatnya lebih kecil
  (1,87 napas/menit) daripada Metode B (2,53) pada tiga kondisi napas. A lebih
  dekat ke hitungan manual pada napas normal dan cepat, sedangkan B sedikit lebih
  dekat pada napas pelan. Selisih antar-metode kecil dibanding resolusi jendela
  20 detik (sekitar 3 napas/menit) dan datanya hanya tiga percobaan pada satu
  orang, jadi kesimpulan ini belum kuat. Galat B pada napas cepat (4,8) paling
  besar.
- Preprocessing terbaik: Preprocessing (detrend dan band-pass 0,1-0,7 Hz) paling
  jelas pengaruhnya pada perbandingan sebelum vs sesudah. Tanpa preprocessing
  sinyal didominasi drift lambat dan angka jatuh di batas bawah band (6,0
  napas/menit), sedangkan dengan preprocessing angkanya 22,8 napas/menit dengan
  gelombang napas yang jelas. Bukti ini dari Metode A pada satu sesi. Pengaruh
  tiap langkah (detrend atau band-pass) belum diuji sendiri-sendiri.

## Keterbatasan
- Sinyal sangat kecil, sehingga sensitif terhadap gerak badan, gerak kepala, dan getar tangan. Gerak seperti itu terbaca sebagai napas.
- Metode A bergantung pada tekstur dan kontras tepi bahu. Baju polos dengan latar mirip membuat titik sedikit atau drift. ROI default belum tentu pas untuk orang lain, jadi ROI perlu dipilih ulang.
- Metode B bergantung pada bahu yang terlihat penuh dan landmark-nya bisa bergetar (jitter) pada pencahayaan buruk atau baju gelap tanpa kontras.
- Laju di luar 6-42 napas/menit tidak terdeteksi karena band-pass.
- Angka butuh sekitar 12 detik untuk muncul, dan resolusi jendela 20 detik sekitar 3 napas/menit, sehingga laju napas yang sangat rendah kurang akurat.
- Parameter di-tuning secara kasar dari pengamatan, belum lewat pengujian sistematis.
- Hanya tiga kondisi napas (pelan, normal, cepat) yang diuji, pada satu orang dan satu sesi. Uji napas normal dengan preprocessing mati dan dengan sedikit gerakan badan tidak dilakukan karena penguji kelelahan setelah menguji napas cepat dan waktu pengumpulan terbatas. Akibatnya, ketahanan terhadap gerakan badan dan pengaruh preprocessing terhadap galat belum didukung data uji mandiri.
- Arah galat berbeda antar kondisi: pada napas pelan kedua metode melebihkan hasil (A 18,6 dan B 17,7 untuk manual 16), sedangkan pada napas cepat keduanya mengecilkan (A 32,7 dan B 30,2 untuk manual 35). Penyebabnya belum diselidiki. Kemungkinannya, napas cepat lebih dangkal sehingga gerak bahunya kecil, atau ada napas yang terlewat saat dihitung manual.
- Metode B memiliki galat terbesar pada napas cepat (4,8 napas/menit), di atas resolusi jendela sekitar 3 napas/menit. Pada tiga kondisi yang diuji, Metode A lebih dekat ke hitungan manual pada napas normal dan cepat, sedangkan B sedikit lebih dekat pada napas pelan. Jumlah data terlalu sedikit untuk menyimpulkan perbedaan itu berlaku secara umum.
- Tanpa preprocessing, kualitas sinyal bisa terlihat tinggi walaupun angkanya salah. Pada satu sesi tanpa preprocessing, angka jatuh di batas bawah band (6,0 napas/menit) dengan kualitas 11x karena energi drift terpusat di satu frekuensi, sehingga ambang kualitas tidak bisa mendeteksi masalah itu.
- Hitungan manual dilakukan oleh orang yang sama dengan yang diuji, sambil memperhatikan layar, sehingga bisa meleset satu-dua napas, terutama pada napas cepat.

## Privasi
Seluruh pemrosesan video dilakukan di browser. Video tidak disimpan dan tidak diunggah ke server mana pun. Satu-satunya permintaan jaringan adalah memuat pustaka dan model MediaPipe dari CDN saat Metode B dipakai.

## Bagian yang dibantu AI
- **Kode app** (UI, kamera, grafik, integrasi MediaPipe, implementasi Lucas-Kanade, kode pipeline) ditulis dengan bantuan AI (Claude), termasuk perbaikan setelah pengujian awal (panjang data minimum, penanganan transien filter, interval estimasi).
- **Rancangan pipeline:** urutan langkah (resample, detrend, band-pass, DFT dengan jendela Hann, median) saya tentukan lewat spesifikasi yang saya berikan ke AI. Penjelasan alasan tiap langkah dan kolom "Kalau dibuang" pada tabel pipeline disusun dengan bantuan AI, lalu saya baca dan pelajari agar bisa menjelaskannya.
- **README:** kerangka dan draf kalimat disusun dengan bantuan AI. Isian hasil uji, angka, dan penjelasannya berasal dari pengujian saya sendiri.
- **Pengujian dan data:** pengujian dengan webcam, hitungan manual, screenshot, dan angka di tabel uji adalah pekerjaan saya. Draf kalimat kesimpulan disusun dengan bantuan AI dari data uji tersebut.
