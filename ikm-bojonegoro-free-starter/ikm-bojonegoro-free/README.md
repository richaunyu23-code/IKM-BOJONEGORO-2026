# Survei IKM Kabupaten Bojonegoro — Starter Hosting Gratis

Starter frontend JavaScript untuk demo Survei IKM, login, desain survei sederhana, pengisian jawaban, dokumentasi foto, dan GPS.

## Teknologi
- HTML, CSS, JavaScript
- Supabase Auth, PostgreSQL, Storage
- Hosting frontend: Vercel (free tier) atau hosting static lain

## Setup Supabase
1. Buat project di https://supabase.com
2. Buka SQL Editor dan jalankan isi `schema.sql`.
3. Authentication > Users: buat akun admin pertama.
4. Jalankan SQL berikut dengan UUID user admin yang dibuat:
   `insert into public.profiles (id,display_name,role) values ('UUID-USER-ADMIN','Admin IKM','admin');`
5. Project Settings > API: salin Project URL dan anon/publishable key.
6. Isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY` di `app.js`.
7. Pasang Supabase CLI, login (`supabase login`), lalu tautkan folder project Supabase (`supabase link --project-ref <PROJECT_REF>`).
8. Di Supabase Dashboard, buka Edge Functions > Secrets dan tambahkan `SUPABASE_SERVICE_ROLE_KEY` dengan service role key project. Nilai ini hanya digunakan server-side oleh Edge Function.
9. Dari folder `ikm-bojonegoro-free`, deploy fungsi: `supabase functions deploy invite-surveyors --no-verify-jwt`. Fungsi memeriksa token sesi dan role admin sendiri; opsi ini memungkinkan preflight CORS dari browser mencapai fungsi.
10. Pastikan Authentication > URL Configuration memiliki Site URL dan Redirect URL website agar tautan undangan mengarah ke aplikasi.

Admin yang login dapat memasukkan hingga 15 email di panel “Undang surveyor”. Fungsi memverifikasi sesi dan role admin, mengundang akun lewat Supabase Auth, lalu membuat profil dengan role `surveyor`. Alamat yang gagal ditampilkan per email dan dapat dicoba ulang. Setelah membuka email undangan, surveyor dapat login melalui tautan tersebut lalu membuka “Atur atau ubah password” untuk membuat password akun.

## Dashboard dan perhitungan IKM
Admin dapat memilih survei untuk melihat jumlah jawaban, nilai IKM, ringkasan hasil per surveyor, tren IKM bulanan, nilai rata-rata 9 unsur, serta hingga 24 foto dokumentasi terbaru. Tombol “Cetak laporan” menyiapkan ringkasan survei terpilih untuk dicetak atau disimpan sebagai PDF melalui dialog browser. Foto privat ditampilkan memakai signed URL yang berlaku satu jam.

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
- Supabase Free memiliki batas dan proyek dapat pause saat tidak aktif; periksa harga dan limit terkini di https://supabase.com/pricing.
