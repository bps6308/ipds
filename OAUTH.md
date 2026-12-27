# Login GitHub untuk admin IPDS

Portal tetap di GitHub Pages. Cloudflare Worker menukar kode OAuth dan mengakses GitHub. D1 menyimpan sesi sementara dan dokumen privat admin. Saat memperbarui instalasi lama, jalankan lagi perintah schema.sql sebelum deploy Worker untuk menambah tabel private_docs dan vaults tanpa menghapus data. Pengunjung portal tidak perlu masuk. Tanpa alamat Worker, tombol login dinonaktifkan.

## 1. Siapkan GitHub

Gunakan repositori **publik** [bps6308/ipds](https://github.com/bps6308/ipds) dengan branch `main`. Unggah proyek lengkap termasuk `.github/workflows/deploy.yml`, pilih **Settings → Pages → GitHub Actions** dan pastikan portal bisa dibuka. Berikan peran **Write** atau lebih tinggi hanya kepada pengelola yang tepercaya.

Daftarkan [OAuth App baru](https://github.com/settings/applications/new) di akun atau organisasi pengelola. Jika organisasi membatasi OAuth, minta pemilik organisasi menyetujui aplikasi.

| Isian | Nilai produksi |
| --- | --- |
| Application name | IPDS Digital Hub Admin |
| Homepage URL | `https://bps6308.github.io/ipds/` |
| Authorization callback URL | `https://bps6308.github.io/ipds/` |
| Enable Device Flow | Tidak dicentang |

Callback adalah halaman portal **tanpa** `#admin`, lengkap dengan garis miring terakhir. Portal memeriksa state, menghapus kode dari alamat, lalu membuka admin. Worker menukar kode memakai PKCE dan Client Secret. Lihat [alur OAuth GitHub](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps).

Catat **Client ID**. Pilih **Generate a new client secret** dan simpan rahasia di pengelola kata sandi sampai langkah 2. Jangan masukkan rahasia ke chat, kode, GitHub Actions, atau variabel berawalan `VITE_`.

**Cakupan izin.** [Scope public_repo](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps) dapat mengakses repositori publik lain sesuai hak akun. Worker membatasi permintaan ke bps6308/ipds, memeriksa izin push, dan hanya menerima perubahan katalog, Markdown dan gambar di main. Pembatasan Worker tidak mempersempit izin OAuth di sisi GitHub. Gunakan akun dengan hak minimum. Jangan gunakan konfigurasi ini untuk repositori privat. Aturan perlindungan branch tetap berlaku. Bila main wajib melalui pull request, penyimpanan langsung akan ditolak.

## 2. Pasang Worker dan D1

Siapkan Node.js 24 atau lebih baru dan akun Cloudflare. Jalankan PowerShell dari folder proyek. Saat diminta, masuk ke Cloudflare melalui browser dan pilih akun yang benar.

```powershell
Set-Location worker
npx.cmd wrangler@4 login
npx.cmd wrangler@4 d1 create ipds-sessions
Copy-Item wrangler.example.jsonc wrangler.jsonc
```

Jika database sudah ada, gunakan ID dari Cloudflare → D1. Salin contoh konfigurasi hanya sekali. Di `worker/wrangler.jsonc` ganti `GANTI_DATABASE_ID` dengan UUID database dan `GANTI_CLIENT_ID` dengan Client ID GitHub. Biarkan binding `DB` dan `SITE` seperti contoh. Jangan isi Client Secret di file ini.

Dari folder worker jalankan perintah berikut. Saat deploy pertama, aktifkan subdomain workers.dev bila diminta. Perintah terakhir meminta Client Secret secara interaktif.

```powershell
npx.cmd wrangler@4 d1 execute ipds-sessions --remote --file=./schema.sql
npx.cmd wrangler@4 deploy
npx.cmd wrangler@4 secret put CLIENT_SECRET
```

Catat URL hasil deploy, misalnya `https://ipds-admin.nama-akun.workers.dev`. Worker menolak akses tanpa Origin portal, jadi membuka URL langsung dapat menghasilkan 403. Untuk menguji konfigurasi, sesuaikan URL lalu jalankan

```powershell
Invoke-RestMethod -Uri 'https://ipds-admin.nama-akun.workers.dev/config' -Headers @{Origin='https://bps6308.github.io'}
```

Hasil yang diharapkan memuat `client` dan `site`. Dokumentasi Cloudflare untuk [D1](https://developers.cloudflare.com/d1/get-started/) dan [Secrets](https://developers.cloudflare.com/workers/configuration/secrets/) menjelaskan pengelolaan layanan. Jika kode Worker berubah, jalankan kembali `npx.cmd wrangler@4 deploy` dari folder worker. GitHub Actions hanya menerbitkan portal.

## 3. Hubungkan portal

1. Buka **bps6308/ipds → Settings → Secrets and variables → Actions → Variables → New repository variable**.
2. Buat `VITE_AUTH_WORKER_URL` berisi URL Worker HTTPS tanpa tambahan path. Nilai ini bersifat publik.
3. Di **Actions → Deploy IPDS to GitHub Pages → Run workflow**, pilih main. Tunggu sampai selesai.
4. Buka [halaman admin](https://bps6308.github.io/ipds/#admin), klik **Masuk dengan GitHub**, lalu periksa izin dan setujui aplikasi.
5. Pastikan nama akun tampil. Tunggu hingga **Terhubung ke GitHub** muncul otomatis. Coba edit dan preview, lalu batalkan draf uji. **Simpan ke GitHub** membuat commit sungguhan.
6. Klik **Keluar** dan pastikan layar login kembali. Akun tanpa akses tulis seharusnya ditolak.

## Pengujian lokal opsional

Buat OAuth App **terpisah** dengan Homepage dan Callback `http://127.0.0.1:5173/ipds/`. Gunakan alamat persis ini, bukan localhost. Jalankan dari folder worker setelah konfigurasi langkah 2 tersedia.

Buat `worker/.dev.vars` berisi tiga baris berikut dengan nilai aplikasi lokal. File ini sudah diabaikan Git.

```dotenv
SITE="http://127.0.0.1:5173/ipds/"
CLIENT_ID="ID_APLIKASI_LOKAL"
CLIENT_SECRET="RAHASIA_APLIKASI_LOKAL"
```

```powershell
npx.cmd wrangler@4 d1 execute ipds-sessions --local --file=./schema.sql
npx.cmd wrangler@4 dev --ip 127.0.0.1 --port 8787
```

Buat `.env.local` di folder utama proyek dengan isi `VITE_AUTH_WORKER_URL=http://127.0.0.1:8787`. Di terminal kedua dari folder utama jalankan `npm.cmd ci` jika dependensi belum terpasang, lalu mulai ulang Vite dengan `npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort`. Buka [admin lokal](http://127.0.0.1:5173/ipds/#admin).

**D1 lokal hanya memisahkan sesi.** Tombol simpan masih menulis ke repositori produksi. Gunakan `npm.cmd test` untuk simulasi tanpa commit.

## Sesi dan pemecahan masalah

- Sesi berlaku satu jam. Token GitHub disimpan terenkripsi di D1. Kunci acak sesi berada di memori halaman. Tombol Keluar meminta Worker menghapus sesi. Refresh atau meninggalkan admin membuang akses sesi di halaman. Sesi kedaluwarsa ditolak langsung dan dibersihkan setiap jam. Untuk mencabut otorisasi GitHub, gunakan **Settings → Applications → Authorized OAuth Apps → Revoke**.
- Terapkan perubahan ke draf sebelum keluar atau sesi habis. Draf IndexedDB dipisahkan per akun tetapi tidak terenkripsi. Gunakan profil browser pribadi. Semua proyek pada origin GitHub Pages yang sama berbagi penyimpanan browser. Pastikan semua proyek di origin tersebut tepercaya.
- Tombol nonaktif berarti URL Worker belum tersedia saat build. Periksa variable dan jalankan ulang workflow. Untuk lokal, restart Vite.
- Redirect gagal atau permintaan tidak cocok biasanya karena SITE, callback, host, port atau garis miring berbeda. Mulai ulang login di tab yang sama dalam 10 menit.
- HTTP 401 saat login dapat berarti kode kedaluwarsa atau pasangan Client ID dan Secret salah. HTTP 403 dapat berarti Origin tidak cocok, akun hanya bisa membaca, atau OAuth belum disetujui organisasi. HTTP 502/503 dapat berarti secret atau tabel sesi belum siap.
- Jangan mencatat header Authorization, isi permintaan OAuth atau URL callback lengkap di log. Bila secret bocor, rotasi di GitHub lalu perbarui Worker dengan `npx.cmd wrangler@4 secret put CLIENT_SECRET`.

### Kategori panduan

Instalasi baru memakai schema.sql. Untuk database lama yang sudah memiliki private_docs tanpa kategori, periksa PRAGMA table_info(private_docs) dan jalankan satu kali dari folder worker sebelum deploy Worker.

```powershell
npx.cmd wrangler@4 d1 execute ipds-sessions --remote --file=./topics.sql
```

Dokumen lama masuk kategori Umum tanpa subkategori. Nama kategori publik dan privat berasal dari masing-masing daftar dokumen.
