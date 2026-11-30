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
4. Untuk project yang sudah ada, jalankan `photo_size_limit.sql` di SQL Editor agar bucket dokumentasi membatasi unggahan baru maksimal 1 MB per foto. Foto lama tidak dihapus. Jalankan juga `respondent_details.sql` di SQL Editor sebelum memakai frontend terbaru; data lama tetap tersimpan dan data baru wajib mengisi nama serta alamat.
5. Authentication > Users: buat akun admin pertama.
6. Jalankan SQL berikut dengan UUID user admin yang dibuat:
   `insert into public.profiles (id,display_name,role) values ('UUID-USER-ADMIN','Admin IKM','admin');`
7. Project Settings > API: salin Project URL dan anon/publishable key.
8. Isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY` di `app.js`.
9. Pasang Supabase CLI, login (`supabase login`), lalu tautkan folder project Supabase (`supabase link --project-ref <PROJECT_REF>`).
10. Di Supabase Dashboard, buka Edge Functions > Secrets dan tambahkan `SUPABASE_SERVICE_ROLE_KEY` dengan service role key project. Nilai ini hanya digunakan server-side oleh Edge Function.
11. Dari folder `ikm-bojonegoro-free`, deploy fungsi: `supabase functions deploy register-surveyor --no-verify-jwt`. Fungsi memeriksa token sesi dan role admin sendiri; opsi ini memungkinkan preflight CORS dari browser mencapai fungsi.

Admin yang login dapat mendaftarkan surveyor langsung dari web dengan nama, email, dan password awal. Fungsi memverifikasi sesi serta role admin, membuat atau mengaktifkan akun Supabase Auth tanpa mengirim email, lalu memberi profil role `surveyor`. Admin menyampaikan password awal melalui jalur terpisah; surveyor dapat menggantinya setelah login melalui “Atur atau ubah password”. Jika email sudah memiliki akun aktif, password yang ada tidak diubah. SMTP tidak diperlukan untuk pendaftaran manual ini. Fungsi `invite-surveyors` lama boleh tetap ter-deploy, tetapi tidak dipakai oleh formulir web saat ini.

## Dashboard dan perhitungan IKM
Admin dapat memilih survei untuk melihat jumlah jawaban, nilai IKM, ringkasan hasil per surveyor, tren IKM bulanan, nilai rata-rata 9 unsur, serta hingga 24 foto dokumentasi terbaru. Tombol “Cetak laporan” menyiapkan ringkasan survei terpilih untuk dicetak atau disimpan sebagai PDF melalui dialog browser. Foto privat ditampilkan memakai signed URL yang berlaku satu jam. Foto dokumentasi dikompres di browser menjadi JPEG maksimal 1 MB per foto sebelum diunggah.

Dashboard surveyor menampilkan survei aktif, jumlah kiriman milik akun tersebut, rata-rata IKM pribadi, riwayat hingga 50 kiriman, dan hingga 12 foto miliknya. Hasil dan foto surveyor dibatasi oleh kebijakan RLS Supabase ke data akun sendiri.

Survei baru memakai 9 unsur standar: persyaratan; sistem, mekanisme, dan prosedur; waktu penyelesaian; biaya/tarif; produk spesifikasi jenis pelayanan; kompetensi pelaksana; perilaku pelaksana; penanganan pengaduan, saran, dan masukan; serta sarana dan prasarana. Admin mengisi tepat 9 pertanyaan dalam urutan tersebut. Surveyor memberi nilai 1–4 (Tidak baik hingga Sangat baik). Nilai IKM dihitung dari rata-rata nilai 9 unsur dikalikan 25; hanya jawaban lengkap yang masuk hitungan. Kategori: A (88,31–100), B (76,61–88,30), C (65,00–76,60), dan D (25,00–64,99).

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

## Batasan starter
- Form admin menyediakan satu pertanyaan untuk tiap unsur IKM; pengaturan instrumen dan metode sampling penelitian belum tersedia.
- RLS perlu diperiksa dan disesuaikan sebelum digunakan untuk data publik/produksi.
- Ini starter/demo, bukan sistem IKM production lengkap. Tambahkan versi instrumen, penugasan, ekspor laporan, backup, dan audit log sebelum digunakan secara resmi.
- 400–600 jawaban teks/JSON relatif ringan untuk PostgreSQL. Foto disimpan terpisah di Supabase Storage; ukuran tiap foto dikompres maksimal 1 MB, tetapi total kapasitas tetap bergantung pada jumlah foto dan kuota paket.
- Supabase Free memiliki batas dan proyek dapat pause saat tidak aktif; periksa harga dan limit terkini di https://supabase.com/pricing.

Untuk project Supabase yang sudah berjalan, jalankan `survey_response_deletion.sql` sebelum memakai fitur penghapusan. Skrip ini menambahkan kebijakan RLS admin-only dan tidak menghapus data.

Pada dashboard admin, daftar kiriman per survei memungkinkan penghapusan permanen satu kiriman yang tidak sesuai SOP, termasuk nama, alamat, jawaban, dan foto terkait. Penghapusan hanya untuk admin, meminta konfirmasi, dan tidak dapat dipulihkan.
