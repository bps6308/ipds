# IPDS Digital Hub

Portal aplikasi, tools, dan dokumentasi untuk IPDS BPS Kabupaten Hulu Sungai Utara.

Status: **prototipe lokal**, belum dipublikasikan. Target repositori `bps6308/ipds`, target alamat `https://bps6308.github.io/ipds/`.

## Menjalankan

Gunakan Node.js 24 LTS atau lebih baru.

```powershell
cd 'D:\Ariq\2026\Me!\Projects\ipds-pages'
npm ci
npm run dev
```

Buka alamat yang ditampilkan Vite, misalnya `http://localhost:5173/ipds/`.

```powershell
npm run lint
npm test
npm run build
npm run preview
```

Build produksi berada di `dist/`. Jangan membuka `index.html` langsung dengan `file://`; gunakan server Vite.

## Fitur

- Beranda dengan akses cepat dan navigasi responsif.
- Katalog 6 aplikasi/layanan publik BPS, filter kategori, serta pencarian.
- Favorit aplikasi yang tersimpan di browser.
- Pencarian aplikasi, tools, dan judul/deskripsi panduan melalui Ctrl+K atau Cmd+K.
- Tema terang dan gelap dengan preferensi tersimpan di browser.
- JSON Formatter: validasi, format, salin, dan unduh. Angka di luar batas aman JavaScript ditolak; gunakan string untuk kode/identitas dan bilangan sangat besar.
- CSV Inspector: header, jumlah baris/kolom, sel kosong, duplikasi seluruh baris, ketidaksesuaian jumlah kolom, serta pratinjau. Mendukung koma, titik koma, tab, kutip ganda, BOM, dan baris di dalam sel berkutip.
- Text Cleaner: spasi, tab, baris kosong berlebih, dan normalisasi Unicode.
- Empat artikel Markdown awal.

Tools memproses masukan di browser, tanpa unggah ke server. Batas CSV adalah 2 MB; masukan teks maksimal 2 juta karakter. Pemeriksaan CSV merupakan pemeriksaan struktur awal, bukan validasi seluruh aturan statistik. Sel kosong dihitung pada sel yang ada; kolom yang hilang dilaporkan sebagai ketidaksesuaian struktur. Baris kosong di tengah berkas turut dihitung. Duplikasi tidak berarti baris harus dihapus.

## Mengubah konten

| Berkas                             | Fungsi                                          |
| ---------------------------------- | ----------------------------------------------- |
| `src/data/applications.json`       | Katalog aplikasi yang dapat dikelola admin      |
| `src/data/documents.json`          | Metadata dokumentasi yang dapat dikelola admin  |
| `src/data/catalog.ts`              | Penghubung konten dan katalog tools             |
| `src/admin/Admin.tsx`              | Form, draf, gambar, preview, dan koneksi GitHub |
| `src/lib/github-content.ts`        | Pembacaan dan commit konten melalui GitHub API  |
| `public/media/`                    | Gambar artikel yang diterbitkan admin           |
| `src/content/*.md`                 | Isi artikel dokumentasi                         |
| `src/Hub.tsx`                      | Halaman dan navigasi portal                     |
| `src/Hub.css`                      | Warna, layout, dan breakpoint responsif         |
| `src/components/ui/`               | Komponen shadcn/ui berbasis Base UI             |
| `src/components/ToolWorkbench.tsx` | Antarmuka tools                                 |
| `src/lib/tools.ts`                 | Pemrosesan JSON, CSV, dan teks                  |
| `vite.config.ts`                   | Base path `/ipds/` dan alias                    |
| `.github/workflows/deploy.yml`     | Build dan deployment GitHub Pages               |

Gunakan menu **Kelola konten** pada footer atau buka `/#admin`. Jika mengedit manual, tambahkan Markdown di `src/content/` dan metadata di `src/data/documents.json` dengan `id` yang sama seperti nama berkas tanpa ekstensi. Waktu baca pada katalog adalah estimasi editorial.

## Admin sederhana

Alamat lokal: `http://127.0.0.1:5173/ipds/#admin`.

Ikuti [panduan setup GitHub OAuth dan Cloudflare Workers](OAUTH.md). Klik **Masuk dengan GitHub** memakai akun dengan akses tulis ke bps6308/ipds. Sesi berlaku satu jam. Terapkan draf sebelum sesi berakhir.

1. Pilih **Aplikasi** atau **Dokumentasi**, lalu klik **Tambah** atau **Edit**.
2. Untuk dokumentasi, tulis Markdown atau pilih **Gunakan template**. Klik **Sisipkan gambar** untuk PNG/JPEG/WebP/GIF, maksimal 2 MB per gambar dan 12 MB gambar baru per draf. Deskripsi gambar menjadi teks alternatif. Gambar disisipkan pada posisi kursor dan bisa dilihat pada tab **Preview konten**.
3. Klik **Terapkan ke draf**. Draf disimpan di IndexedDB browser, bukan ke repositori. Berpindah halaman tidak menghapus draf yang sudah diterapkan. Perubahan formulir yang belum diterapkan belum menjadi bagian draf.
4. Setelah login, admin memuat data GitHub otomatis. Gunakan **Muat ulang GitHub** untuk menyegarkan data, atau **Coba hubungkan kembali** jika koneksi gagal.
5. **Penting untuk pemasangan pertama:** unggah versi proyek yang sudah memiliki admin ini ke repositori sebelum menghubungkan. Admin membaca katalog JSON dan Markdown pada versi proyek ini, bukan struktur portal lama. Tidak ada inisialisasi atau penimpaan source otomatis.
6. Klik **Preview perubahan**, periksa daftar tambah/edit/hapus dan artikel beserta gambarnya. Centang konfirmasi pemeriksaan, isi pesan commit, lalu klik **Simpan ke GitHub**. Tombol simpan tetap nonaktif sebelum repositori terhubung dan preview dikonfirmasi.

Semua perubahan katalog, artikel, dan gambar baru masuk dalam satu commit. File lain tetap dipertahankan. Branch tidak pernah diperbarui dengan force push. Jika branch berubah dari versi dasar, penyimpanan ditolak agar perubahan orang lain tidak tertimpa. Ekspor draf sebelum memuat versi GitHub yang berbeda; impor dapat digunakan untuk menerapkan kembali draf dengan peninjauan ulang.

Jika koneksi terputus saat memperbarui branch, admin menyimpan SHA commit yang sedang diproses dan mengunci pengeditan. Klik **Periksa status simpan** untuk memastikan hasil sebelum mencoba kembali. Setelah reload, hubungkan repositori asal terlebih dahulu untuk melanjutkan pemeriksaan.

**Hapus** menghapus entri dari draf setelah konfirmasi; penghapusan situs baru berlaku setelah commit dan deployment. Saat dokumen dihapus, gambar lokal yang tidak dirujuk oleh artikel tersisa ikut dihapus dalam commit yang sama. Periksa daftar gambar di preview. File pada riwayat Git tetap ada. Gambar baru yang tidak dirujuk artikel tidak ikut diterbitkan. Gunakan **Batalkan perubahan draf** untuk kembali ke versi dasar, atau **Ekspor draf** untuk cadangan JSON termasuk gambar.

GitHub memvalidasi identitas dan izin tulis akun. GitHub juga memeriksa izin token saat commit. Halaman statis dan kode tetap publik. Draf lokal dipisah per ID GitHub, tetapi tidak terenkripsi. Gunakan profil browser pribadi. Draf lama tanpa akun tetap di IndexedDB dan tidak dibuka otomatis. Tombol Keluar, pindah halaman atau refresh mengakhiri sesi tanpa mencabut token di GitHub. Keberhasilan commit belum berarti deployment telah selesai.

Dokumentasi memakai renderer Markdown yang sama untuk halaman publik dan preview, termasuk gambar responsif. Referensi gambar hasil unggah berbentuk `![Deskripsi](media/nama-unik.png)`, berkasnya disimpan di `public/media/`. HTML mentah tidak dijalankan.

Implementasi GitHub mengikuti [Git trees](https://docs.github.com/en/rest/git/trees), [Git blobs](https://docs.github.com/en/rest/git/blobs), dan [Git references](https://docs.github.com/en/rest/git/refs). Penyimpanan nyata ke repositori memerlukan akun GitHub yang telah diotorisasi; pengujian otomatis memakai GitHub API simulasi agar tidak menerbitkan konten uji.

Tautan awal adalah layanan publik BPS; daftar aplikasi internal dapat ditambahkan setelah URL dan hak akses ditentukan. Isi panduan awal merupakan materi umum yang perlu direview pengelola sebelum publikasi institusional. Simbol portal adalah identitas ilustratif, bukan logo resmi BPS.

## Publikasi ke GitHub Pages

1. Buat atau gunakan repositori `bps6308/ipds`.
2. Unggah sumber proyek beserta `package-lock.json` ke branch `main`; jangan sertakan `node_modules/` atau `dist/`.
3. Pada **Settings → Pages → Build and deployment**, pilih **GitHub Actions** sebagai source.
4. Workflow `Deploy IPDS to GitHub Pages` akan menjalankan lint, tes, build, dan deployment.
5. Buka `https://bps6308.github.io/ipds/` setelah workflow berhasil.

Navigasi menggunakan hash agar halaman dalam dapat dimuat ulang pada hosting statis. Bila nama repositori berubah, sesuaikan `base` di `vite.config.ts`.

## Arah visual

Referensi: [Tekun](https://tekun.app/). Diterapkan sebagai palet kertas/krem, aksen terakota, judul besar, navigasi ringkas, border lembut, dan jarak konten yang lega. Teks, ilustrasi ruang kerja, dan fitur dibuat untuk kebutuhan IPDS; tidak ada aset Tekun yang diunduh.

Teknologi: React, TypeScript, Vite, Tailwind CSS, shadcn/ui, Lucide, dan React Markdown. Integrasi AI belum termasuk tahap ini.

Referensi konfigurasi: [shadcn/ui untuk Vite](https://ui.shadcn.com/docs/installation/vite) dan [deployment Vite](https://vite.dev/guide/static-deploy).


## Ruang khusus admin

- Daftar aplikasi dan dokumentasi menampilkan 10 entri per halaman sesudah penyaringan.
- Dokumen privat dibuat terpisah sejak awal. API Worker memeriksa izin tulis setiap kali membaca atau mengubah isi. Dokumen, judul, dan lampirannya berada di tabel D1 private_docs. Pengelola database juga dapat mengaksesnya. Tidak ada salinan dalam Git, draf publik, atau ekspor JSON publik. Menyalin dokumen publik ke ruang ini tidak menghapus riwayat publik. Gambar disimpan per dokumen, total 1 MB. Gunakan tombol Simpan privat setelah preview sebelum pindah tab admin.
- Brankas per ID GitHub tersinkron lewat D1 saat dibuka dan disimpan. Browser mengenkripsi seluruh daftar dengan AES-GCM dengan kunci dari PBKDF2-SHA256, 600.000 iterasi, garam acak per brankas dan IV baru setiap kali menyimpan. Cadangan JSON terenkripsi bisa dibuka di profil browser baru dengan kata sandi utama. Tidak tersedia pemulihan tanpa kata sandi atau audit independen. Semua proyek di origin yang sama harus tepercaya. Gunakan pengelola kredensial khusus untuk akun penting.


## Sinkronisasi brankas

Di perangkat awal, masuk ke **Kata sandi**. Jika ada data lokal lama, unduh cadangannya lalu pilih **Buka dan sinkronkan ke D1**. Salinan lokal lama tidak dihapus dan tidak diperbarui. Jika D1 telah berisi brankas, data lokal tidak digabung otomatis. Di perangkat kedua gunakan akun GitHub dan kata sandi utama yang sama. Diperlukan koneksi internet. Kunci lalu buka ulang untuk memuat pembaruan dari perangkat lain. Penyimpanan berbasis revisi menolak konflik. Jika ada konflik, pertahankan perubahan Anda dan masukkan kembali sesudah memuat versi baru.

Worker hanya menerima paket terenkripsi beserta versi, salt dan IV. D1 menyimpan ID GitHub, nomor revisi, dan paket tersebut (maksimal 1,5 MB). Jangan gunakan akun GitHub bersama untuk brankas pribadi. Pengelola kode portal dapat mengubah JavaScript yang dijalankan di browser. Batasi hak tulis repositori dan gunakan pengelola sandi teruji untuk akses kritis.
