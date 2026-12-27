# Checklist sebelum mengolah data

Pemeriksaan awal membantu mencegah kesalahan yang terbawa sampai hasil akhir. Sesuaikan checklist ini dengan rancangan dan aturan validasi kegiatan Anda.

## 1. Simpan sumber asli

Simpan berkas masukan tanpa perubahan. Kerjakan salinannya dan gunakan nama berkas yang membedakan sumber, tahap proses, serta tanggal versi.

## 2. Kenali struktur

- Pastikan nama dan jumlah kolom sesuai spesifikasi.
- Periksa delimiter serta encoding untuk berkas CSV.
- Simpan kode wilayah, nomor telepon, dan identitas yang memiliki nol di depan sebagai teks.
- Pastikan format tanggal dan pemisah desimal konsisten.

## 3. Periksa isi

Hitung baris, cari nilai kosong, dan periksa duplikasi pada kunci yang seharusnya unik. Bedakan nol, kosong, dan kode khusus sesuai konsep kegiatan. Jangan otomatis menghapus baris duplikat sebelum memahami unit observasinya.

CSV Inspector pada portal memeriksa duplikasi **seluruh isi baris**, bukan keunikan kunci tertentu. Hasilnya merupakan pemeriksaan awal, bukan keputusan validitas data.

## 4. Catat perubahan

Dokumentasikan aturan pembersihan, jumlah baris sebelum dan sesudah proses, serta alasan koreksi. Gunakan script untuk proses berulang agar langkahnya bisa ditelusuri.

## 5. Bandingkan hasil

Periksa total, distribusi, serta kasus ekstrem. Konfirmasikan perbedaan yang tidak dapat dijelaskan sebelum menggunakan hasil untuk publikasi atau diseminasi.
