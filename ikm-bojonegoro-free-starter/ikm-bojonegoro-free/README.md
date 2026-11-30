# Survei IKM Kabupaten Bojonegoro — Starter Hosting Gratis

Starter frontend JavaScript untuk demo Survei IKM, login, desain survei sederhana, pengisian jawaban, dokumentasi foto, dan GPS.

## Teknologi
- HTML, CSS, JavaScript
- Supabase Auth, PostgreSQL, Storage
- Hosting frontend: Vercel (free tier) atau hosting static lain

## Setup Supabase
1. Buat project di https://supabase.com
2. Buka SQL Editor dan jalankan isi `schema.sql`.
3. Untuk database yang sudah ada atau target sekitar 400–600 jawaban, jalankan `performance_indexes.sql` di SQL Editor. Skrip ini aman dijalankan berulang dan tidak mengubah atau menghapus data.
4. Untuk project yang sudah ada, jalankan `photo_size_limit.sql` di SQL Editor agar bucket dokumentasi membatasi unggahan baru maksimal 1 MB per foto. Foto lama tidak dihapus.
5. Untuk project yang sudah ada, jalankan `respondent_details.sql` sebelum memakai frontend terbaru. Skrip menambahkan nama dan alamat responden tanpa menghapus jawaban lama; data baru wajib mengisi kedua kolom.
6. Untuk project yang sudah ada, jalankan `survey_response_deletion.sql` di SQL Editor agar admin dapat menghapus satu kiriman beserta foto dokumentasinya.
7. Authentication > Users: buat akun admin pertama.
8. Jalankan SQL berikut dengan UUID user admin yang dibuat:
   `insert into public.profiles (id,display_name,role) values ('UUID-USER-ADMIN','Admin IKM','admin');`
9. Project Settings > API: salin Project URL dan anon/publishable key.
10. Isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY` di `app.js`.
11. Pasang Supabase CLI, login (`supabase login`), lalu tautkan folder project Supabase (`supabase link --project-ref <PROJECT_REF>`).
12. Di Supabase Dashboard, buka Edge Functions > Secrets dan tambahkan `SUPABASE_SERVICE_ROLE_KEY` dengan service role key project. Nilai ini hanya digunakan server-side oleh Edge Function.
13. Dari folder `ikm-bojonegoro-free`, deploy fungsi: `supabase functions deploy register-surveyor --no-verify-jwt`. Fungsi memeriksa token sesi dan role admin sendiri; opsi ini memungkinkan preflight CORS dari browser mencapai fungsi.

Admin yang login dapat mendaftarkan surveyor langsung dari web dengan nama, email, dan password awal. Fungsi memverifikasi sesi serta role admin, membuat atau mengaktifkan akun Supabase Auth tanpa mengirim email, lalu memberi profil role `surveyor`. Admin menyampaikan password awal melalui jalur terpisah; surveyor dapat menggantinya setelah login melalui “Atur atau ubah password”. Jika email sudah memiliki akun aktif, password yang ada tidak diubah. SMTP tidak diperlukan untuk pendaftaran manual ini. Fungsi `invite-surveyors` lama boleh tetap ter-deploy, tetapi tidak dipakai oleh formulir web saat ini.

Saat mengisi survei, surveyor wajib memasukkan nama dan alamat responden. Data identitas disimpan terpisah dari jawaban IKM.

## Dashboard dan perhitungan IKM
Dashboard penelitian IKM admin menyediakan pilihan Semua survei, Multi-stakeholder, dan Penerima manfaat CSR. Ringkasan menggabungkan jawaban seluruh survei atau hanya jenis yang dipilih, lalu menampilkan jumlah jawaban, nilai IKM, hasil per surveyor, tren IKM bulanan, nilai rata-rata 9 unsur, serta hingga 24 foto dokumentasi terbaru. Daftar kiriman mencantumkan survei asal tiap jawaban. Tombol “Cetak laporan” menyiapkan ringkasan pilihan aktif untuk dicetak atau disimpan sebagai PDF melalui dialog browser. Foto privat ditampilkan memakai signed URL yang berlaku satu jam. Foto dokumentasi dikompres di browser menjadi JPEG maksimal 1 MB per foto sebelum diunggah.

Daftar survei admin menyediakan tindakan membatalkan survei aktif. Pembatalan menutup survei untuk kiriman baru dan tetap menyimpan jawaban yang sudah masuk. Daftar kiriman responden juga memungkinkan penghapusan permanen satu kiriman pada survei yang dipilih, termasuk nama, alamat, jawaban, dan foto terkait. Penghapusan khusus admin dan meminta konfirmasi.

Dashboard surveyor menampilkan survei aktif dengan filter jenis Multi-stakeholder atau Penerima manfaat CSR (serta pilihan semua survei), jumlah kiriman milik akun tersebut, rata-rata IKM pribadi, riwayat hingga 50 kiriman, dan hingga 12 foto miliknya. Hasil dan foto surveyor dibatasi oleh kebijakan RLS Supabase ke data akun sendiri.

Admin dapat membuat jenis survei Multi-stakeholder atau Penerima manfaat CSR dengan daftar pertanyaan yang terpisah. Untuk masing-masing jenis, admin mengisi tepat 9 pertanyaan—satu per unsur IKM dan sesuai urutan unsur. Pertanyaan tersimpan pada survei yang dibuat; surveyor memberi nilai 1–4 (Tidak baik hingga Sangat baik). Nilai IKM dihitung dari rata-rata nilai 9 unsur dikalikan 25; hanya jawaban lengkap yang masuk hitungan. Kategori: A (88,31–100), B (76,61–88,30), C (65,00–76,60), dan D (25,00–64,99).

Survei Multi-stakeholder juga memuat satu pertanyaan masukan esai opsional dengan batas maksimal 500 kata. Jawaban disimpan pada kiriman dan dapat dibuka admin dari daftar kiriman responden, tetapi tidak masuk perhitungan IKM.

Jawaban survei lama yang berbentuk teks tetap tersimpan dan bisa dibaca, tetapi tidak dapat dihitung sebagai nilai IKM. Untuk analisis penelitian resmi, pastikan instrumen, pembobotan, dan kategorisasi sesuai pedoman instansi yang berlaku.

Penting: hanya gunakan anon/publishable key di browser. Jangan pernah menaruh `service_role` key di `app.js`, HTML, atau variabel frontend.

## Jalankan lokal
Buka folder di VS Code. Jalankan dengan extension Live Server, atau:
`python -m http.server 8080`
Kemudian buka `http://localhost:8080`.

## Hosting gratis melalui Vercel
1. Buat repository GitHub dan upload file `index.html`, `style.css`, `app.js`.
2. Login ke https://vercel.com dan import repository.
3. Framework preset: Other; Build command kosong; Output directory `.`.
4. Deploy. Vercel memberi alamat website.
5. Pastikan Supabase Auth URL Configuration menambahkan alamat deployment ke Site URL dan Redirect URLs.

## Pasang sebagai aplikasi (PWA)
Website dapat dipasang dari browser pada perangkat yang mendukung PWA. Setelah deployment HTTPS aktif, tombol “Pasang aplikasi” akan muncul jika browser menyediakan prompt pemasangan. Di iPhone/iPad, buka menu Bagikan di Safari lalu pilih “Tambahkan ke Layar Utama”.

Service worker hanya menyediakan halaman pemberitahuan saat perangkat offline; sesi, data survei, login, GPS, dan unggahan foto tetap memerlukan internet. Data responden dan respons Supabase tidak disimpan dalam cache offline.

## Batasan starter
- Form admin menyediakan dua jenis survei dengan pertanyaan yang dapat diedit untuk tiap unsur IKM; pengaturan metode sampling penelitian belum tersedia.
- RLS perlu diperiksa dan disesuaikan sebelum digunakan untuk data publik/produksi.
- Ini starter/demo, bukan sistem IKM production lengkap. Tambahkan versi instrumen, penugasan, ekspor laporan, backup, dan audit log sebelum digunakan secara resmi.
- 400–600 jawaban teks/JSON relatif ringan untuk PostgreSQL. Foto disimpan terpisah di Supabase Storage; ukuran tiap foto dikompres maksimal 1 MB, tetapi total kapasitas tetap bergantung pada jumlah foto dan kuota paket.
- Supabase Free memiliki batas dan proyek dapat pause saat tidak aktif; periksa harga dan limit terkini di https://supabase.com/pricing.
# Survei IKM Kabupaten Bojonegoro — Starter Hosting Gratis

Starter frontend JavaScript untuk demo Survei IKM, login, desain survei sederhana, pengisian jawaban, dokumentasi foto, dan GPS.

## Teknologi
- HTML, CSS, JavaScript
- Supabase Auth, PostgreSQL, Storage
- Hosting frontend: Vercel (free tier) atau hosting static lain

## Setup Supabase
1. Buat project di https://supabase.com
2. Buka SQL Editor dan jalankan isi `schema.sql`.
3. Untuk database yang sudah ada atau target sekitar 400–600 jawaban, jalankan `performance_indexes.sql` di SQL Editor. Skrip ini aman dijalankan berulang dan tidak mengubah atau menghapus data.
4. Untuk project yang sudah ada, jalankan `photo_size_limit.sql` di SQL Editor agar bucket dokumentasi membatasi unggahan baru maksimal 1 MB per foto. Foto lama tidak dihapus.
5. Untuk project yang sudah ada, jalankan `respondent_details.sql` sebelum memakai frontend terbaru. Skrip menambahkan nama dan alamat responden tanpa menghapus jawaban lama; data baru wajib mengisi kedua kolom.
6. Untuk project yang sudah ada, jalankan `survey_response_deletion.sql` di SQL Editor agar admin dapat menghapus satu kiriman beserta foto dokumentasinya.
7. Authentication > Users: buat akun admin pertama.
8. Jalankan SQL berikut dengan UUID user admin yang dibuat:
   `insert into public.profiles (id,display_name,role) values ('UUID-USER-ADMIN','Admin IKM','admin');`
9. Project Settings > API: salin Project URL dan anon/publishable key.
10. Isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY` di `app.js`.
11. Pasang Supabase CLI, login (`supabase login`), lalu tautkan folder project Supabase (`supabase link --project-ref <PROJECT_REF>`).
12. Di Supabase Dashboard, buka Edge Functions > Secrets dan tambahkan `SUPABASE_SERVICE_ROLE_KEY` dengan service role key project. Nilai ini hanya digunakan server-side oleh Edge Function.
13. Dari folder `ikm-bojonegoro-free`, deploy fungsi: `supabase functions deploy register-surveyor --no-verify-jwt`. Fungsi memeriksa token sesi dan role admin sendiri; opsi ini memungkinkan preflight CORS dari browser mencapai fungsi.

Admin yang login dapat mendaftarkan surveyor langsung dari web dengan nama, email, dan password awal. Fungsi memverifikasi sesi serta role admin, membuat atau mengaktifkan akun Supabase Auth tanpa mengirim email, lalu memberi profil role `surveyor`. Admin menyampaikan password awal melalui jalur terpisah; surveyor dapat menggantinya setelah login melalui “Atur atau ubah password”. Jika email sudah memiliki akun aktif, password yang ada tidak diubah. SMTP tidak diperlukan untuk pendaftaran manual ini. Fungsi `invite-surveyors` lama boleh tetap ter-deploy, tetapi tidak dipakai oleh formulir web saat ini.

Saat mengisi survei, surveyor wajib memasukkan nama dan alamat responden. Data identitas disimpan terpisah dari jawaban IKM.

## Dashboard dan perhitungan IKM
Dashboard penelitian IKM admin menyediakan pilihan Semua survei, Multi-stakeholder, dan Penerima manfaat CSR. Ringkasan menggabungkan jawaban seluruh survei atau hanya jenis yang dipilih, lalu menampilkan jumlah jawaban, nilai IKM, hasil per surveyor, tren IKM bulanan, nilai rata-rata 9 unsur, serta hingga 24 foto dokumentasi terbaru. Daftar kiriman mencantumkan survei asal tiap jawaban. Tombol “Cetak laporan” menyiapkan ringkasan pilihan aktif untuk dicetak atau disimpan sebagai PDF melalui dialog browser. Foto privat ditampilkan memakai signed URL yang berlaku satu jam. Foto dokumentasi dikompres di browser menjadi JPEG maksimal 1 MB per foto sebelum diunggah.

Daftar survei admin menyediakan tindakan membatalkan survei aktif. Pembatalan menutup survei untuk kiriman baru dan tetap menyimpan jawaban yang sudah masuk. Daftar kiriman responden juga memungkinkan penghapusan permanen satu kiriman pada survei yang dipilih, termasuk nama, alamat, jawaban, dan foto terkait. Penghapusan khusus admin dan meminta konfirmasi.

Dashboard surveyor menampilkan survei aktif dengan filter jenis Multi-stakeholder atau Penerima manfaat CSR (serta pilihan semua survei), jumlah kiriman milik akun tersebut, rata-rata IKM pribadi, riwayat hingga 50 kiriman, dan hingga 12 foto miliknya. Hasil dan foto surveyor dibatasi oleh kebijakan RLS Supabase ke data akun sendiri.

Admin dapat membuat jenis survei Multi-stakeholder atau Penerima manfaat CSR dengan daftar pertanyaan yang terpisah. Untuk masing-masing jenis, admin mengisi tepat 9 pertanyaan—satu per unsur IKM dan sesuai urutan unsur. Pertanyaan tersimpan pada survei yang dibuat; surveyor memberi nilai 1–4 (Tidak baik hingga Sangat baik). Nilai IKM dihitung dari rata-rata nilai 9 unsur dikalikan 25; hanya jawaban lengkap yang masuk hitungan. Kategori: A (88,31–100), B (76,61–88,30), C (65,00–76,60), dan D (25,00–64,99).

Jawaban survei lama yang berbentuk teks tetap tersimpan dan bisa dibaca, tetapi tidak dapat dihitung sebagai nilai IKM. Untuk analisis penelitian resmi, pastikan instrumen, pembobotan, dan kategorisasi sesuai pedoman instansi yang berlaku.

Penting: hanya gunakan anon/publishable key di browser. Jangan pernah menaruh `service_role` key di `app.js`, HTML, atau variabel frontend.

## Jalankan lokal
Buka folder di VS Code. Jalankan dengan extension Live Server, atau:
`python -m http.server 8080`
Kemudian buka `http://localhost:8080`.

## Hosting gratis melalui Vercel
1. Buat repository GitHub dan upload file `index.html`, `style.css`, `app.js`.
2. Login ke https://vercel.com dan import repository.
3. Framework preset: Other; Build command kosong; Output directory `.`.
4. Deploy. Vercel memberi alamat website.
5. Pastikan Supabase Auth URL Configuration menambahkan alamat deployment ke Site URL dan Redirect URLs.

## Pasang sebagai aplikasi (PWA)
Website dapat dipasang dari browser pada perangkat yang mendukung PWA. Setelah deployment HTTPS aktif, tombol “Pasang aplikasi” akan muncul jika browser menyediakan prompt pemasangan. Di iPhone/iPad, buka menu Bagikan di Safari lalu pilih “Tambahkan ke Layar Utama”.

Service worker hanya menyediakan halaman pemberitahuan saat perangkat offline; sesi, data survei, login, GPS, dan unggahan foto tetap memerlukan internet. Data responden dan respons Supabase tidak disimpan dalam cache offline.

## Batasan starter
- Form admin menyediakan dua jenis survei dengan pertanyaan yang dapat diedit untuk tiap unsur IKM; pengaturan metode sampling penelitian belum tersedia.
- RLS perlu diperiksa dan disesuaikan sebelum digunakan untuk data publik/produksi.
- Ini starter/demo, bukan sistem IKM production lengkap. Tambahkan versi instrumen, penugasan, ekspor laporan, backup, dan audit log sebelum digunakan secara resmi.
- 400–600 jawaban teks/JSON relatif ringan untuk PostgreSQL. Foto disimpan terpisah di Supabase Storage; ukuran tiap foto dikompres maksimal 1 MB, tetapi total kapasitas tetap bergantung pada jumlah foto dan kuota paket.
- Supabase Free memiliki batas dan proyek dapat pause saat tidak aktif; periksa harga dan limit terkini di https://supabase.com/pricing.
