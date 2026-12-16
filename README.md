# Lingua Glass untuk GitHub dan Vercel

Aplikasi Tahap 1 dengan 60 kartu, 15 kategori, satu bab tata bahasa, login terpadu, dan panel Admin. Vercel menjalankan antarmuka dan API. Turso menyimpan akun serta progres untuk semua perangkat yang menggunakan alamat aplikasi yang sama.

## 1. Unggah ke GitHub

1. Ekstrak ZIP di laptop. Buka https://github.com/new dan buat repositori kosong bernama `lingua-glass`.
2. Pilih **uploading an existing file** atau **Add file → Upload files**. Seret semua isi folder hasil ekstraksi ke halaman GitHub. Tekan **Commit changes**.
3. Di halaman utama repositori harus terlihat `package.json`, `vercel.json`, `server/`, `api/` dan `public/`. Periksa bahwa nama berkas `api/[action].js` tetap memakai kurung siku.
4. Jika menggunakan Linux, tekan Ctrl+H di pengelola berkas untuk menampilkan .gitignore dan .env.example. Biarkan contoh itu kosong. Simpan token dan key pribadi di Vercel.

## 2. Siapkan database

1. Masuk ke https://turso.tech/ dan buat database baru bernama `lingua-glass`. Pilih wilayah yang dekat dengan server aplikasi.
2. Buka detail database. Salin URL database yang diawali `libsql://`. Buat token database dengan hak baca dan tulis. Simpan token di tempat pribadi.
3. Alternatif bagi pengguna Turso CLI yang sudah masuk, jalankan perintah berikut satu per satu.

```sh
turso db create lingua-glass
turso db show lingua-glass --url
turso db tokens create lingua-glass
```

Tabel dibuat otomatis saat API pertama kali diakses. Database baru dimulai dengan akun pemilik. Data dari situs ChatGPT dan instalasi lokal berada di database terpisah.

## 3. Impor di Vercel

1. Buka https://vercel.com/new dan pilih **Import** pada repositori yang baru dibuat.
2. Pilih **Other** untuk Framework Preset. Root Directory adalah folder tempat package.json berada, biasanya `./`. Biarkan perintah instalasi otomatis. Konfigurasi proyek menjalankan `npm run build` dan menggunakan direktori `public`.
3. Pada **Environment Variables**, tambahkan tiga nilai berikut untuk Production sebelum menekan **Deploy**.

| Nama | Nilai |
|---|---|
| TURSO_DATABASE_URL | URL database dari Turso |
| TURSO_AUTH_TOKEN | Token baca dan tulis khusus database tersebut |
| ADMIN_INITIAL_KEY | Empat angka pilihan pemilik untuk login pertama noel |

4. Tekan **Deploy** dan buka URL produksi berakhiran .vercel.app. Masukkan nama `noel` dan key empat angka tadi melalui formulir utama. Setelah masuk, pilih **Admin**. Buat pengguna lalu salin info login dari URL produksi.
5. Untuk memperbarui aplikasi, kirim perubahan ke cabang produksi dengan URL database yang sama. Setelah mengubah variabel lingkungan, deploy ulang. Sesudah akun terbentuk, ubah key dengan menu **Admin → Ganti key admin**. Variabel awal hanya dipakai saat inisialisasi.
6. Untuk mengecek sinkronisasi, masuk sebagai pengguna yang sama di dua perangkat, bintangi kartu di perangkat pertama, lalu muat ulang halaman di perangkat kedua dan pilih filter Favorit.

## 4. Menjalankan secara lokal

Gunakan Node.js 24 dari https://nodejs.org/. Buka terminal di direktori proyek. Salin .env.example menjadi .env.local. Isi ADMIN_INITIAL_KEY dengan empat angka. Untuk mode lokal, kedua variabel Turso boleh kosong.

```sh
npm ci
npm run build
npm start
```

Buka http://127.0.0.1:3000 lalu masuk sebagai noel. Mode ini menggunakan SQLite di private-data/lingua.sqlite. Hentikan dengan Ctrl+C. Saat memperbarui instalasi lokal, simpan direktori private-data sebelumnya dan gunakan salinan cadangan jika diperlukan.

## Pemecahan masalah

- **404 pada /api/me** — periksa letak api/[action].js di tingkat yang sama dengan public dan pengaturan Root Directory. Unggah seluruh folder API dan server.
- **Kesalahan koneksi Turso** — periksa pasangan URL dan token, pastikan token dapat menulis, periksa cakupan Production, lalu deploy ulang.
- **Pesan menunggu 60 detik** — lima percobaan gagal mengunci nama akun sementara. Tunggu satu menit sebelum mencoba lagi.
- **Preview belum dikonfigurasi** — untuk menguji cabang Preview, gunakan variabel khusus Preview dan database uji terpisah.

## Mengubah konten

Tambahkan objek baru dalam array public/data/vocab.json atau public/data/lessons.json. Ikuti format entri yang ada. Gunakan ID unik dan pertahankan ID lama agar progres tetap terhubung. Jalankan npm run build untuk memeriksa struktur data sebelum mengunggah.

## Referensi

- https://vercel.com/docs/functions/runtimes/node-js
- https://vercel.com/docs/environment-variables
- https://docs.turso.tech/
