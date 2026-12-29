<div align="center">
  <img src="public/6308.png" width="96" alt="Logo 6308">
  <h1>IPDS Digital Hub</h1>
  <p>Portal aplikasi, alat pengolahan data, dan panduan kerja BPS Kabupaten Hulu Sungai Utara.</p>
  <p>
    <a href="https://bps6308.github.io/ipds/"><strong>Buka portal</strong></a> ·
    <a href="https://bps6308.github.io/ipds/#dokumentasi">Dokumentasi</a> ·
    <a href="OAUTH.md">Konfigurasi admin</a>
  </p>
  <a href="https://github.com/bps6308/ipds/actions/workflows/deploy.yml">
    <img src="https://github.com/bps6308/ipds/actions/workflows/deploy.yml/badge.svg?branch=main" alt="Status deployment GitHub Pages">
  </a>
</div>

## Fitur utama

- **Katalog aplikasi** — Temukan layanan BPS lewat pencarian dan simpan favorit di browser.
- **Alat pengolahan data** — Periksa CSV, format JSON, dan bersihkan teks langsung di browser tanpa mengunggah data.
- **Dokumentasi** — Telusuri panduan berdasarkan kategori dan subkategori.
- **Ruang tim** — Editor mengajukan draf untuk ditinjau admin. Pengelola menerbitkan konten publik melalui GitHub.

## Jalankan secara lokal

Gunakan Node.js 24 dan npm.

```sh
git clone https://github.com/bps6308/ipds.git
cd ipds
npm ci
npm run dev
```

Buka [localhost:5173/ipds/](http://localhost:5173/ipds/). Portal publik dapat dijalankan tanpa konfigurasi OAuth.

## Pengujian dan publikasi

Jalankan `npm test` untuk menguji aplikasi dan `npm run build` untuk membuat versi produksi di `dist/`.

Setiap push ke `main` menjalankan [GitHub Actions](.github/workflows/deploy.yml) untuk menguji, membangun, dan menerbitkan portal ke GitHub Pages.
