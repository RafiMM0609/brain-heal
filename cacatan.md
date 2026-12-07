# Catatan Setup Web Push (iOS PWA & Vercel)

Dokumen ini merangkum semua environment variable dan langkah setup supaya Web Push Notification di **NeuralFlow** (`https://heal.zeroman.my.id`) jalan di **Vercel** dan **iPhone (iOS PWA)**.

---

## 1. Ringkasan Environment Variables di Vercel

Pastikan semua variable berikut sudah ada di **Vercel → Project Settings → Environment Variables** (centang **Production** dan **Preview** jika perlu):

| Variable | Sumber | Fungsi |
| :--- | :--- | :--- |
| `UPSTASH_REDIS_REST_URL` | Upstash Console → Redis | Menyimpan tasks, focus session, dan push subscription |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Console → Redis | Token autentikasi Upstash Redis |
| `VAPID_PUBLIC_KEY` | Generate via `web-push` | Kunci publik identitas server untuk browser push |
| `VAPID_PRIVATE_KEY` | Generate via `web-push` | Kunci privat untuk menandatangani payload push |
| `VAPID_SUBJECT` | Isi `https://heal.zeroman.my.id` | Identitas kontak wajib untuk Apple Push (`web.push.apple.com`) |
| `QSTASH_URL` | Upstash Console → QStash | Endpoint regional QStash (EU / US) |
| `QSTASH_TOKEN` | Upstash Console → QStash | Token untuk menjadwalkan delayed push saat timer mulai |
| `QSTASH_CURRENT_SIGNING_KEY` | Upstash Console → QStash | Verifikasi signature webhook `/api/push/dispatch` |
| `QSTASH_NEXT_SIGNING_KEY` | Upstash Console → QStash | Kunci cadangan saat rotasi signing key QStash |

> Jangan commit nilai key/token ke git. Untuk lokal development, taruh di `.env` (sudah di-ignore di `.gitignore`).

---

## 2. Generate VAPID Keys (Sekali Saja)

VAPID key dibuat sendiri (bukan dari dashboard Apple/Google/Upstash). Jalankan perintah berikut di terminal folder project:

```bash
npx web-push generate-vapid-keys
```

Outputnya berupa 2 string:
- `Public Key` → masukkan ke `VAPID_PUBLIC_KEY`
- `Private Key` → masukkan ke `VAPID_PRIVATE_KEY`
- Untuk `VAPID_SUBJECT`, isi dengan URL production: `https://heal.zeroman.my.id` (atau `mailto:email-aktif-kamu@domain.com`, hindari `example.com` karena ditolak Apple).

> Jika nanti VAPID key diganti, user lama harus mengaktifkan ulang izin notifikasi.

---

## 3. Ambil Kredensial Upstash QStash

Di Vercel (serverless), `setTimeout` mati setelah HTTP request selesai. **QStash** dipakai untuk membangunkan endpoint `/api/push/dispatch` tepat saat timer 25 menit selesai meskipun layar HP terkunci.

Langkah mengambilnya (pakai akun Upstash yang sama dengan Redis):

1. Login ke **https://console.upstash.com/**.
2. Di menu navigasi atas, klik tab **QStash** (di sebelah **Redis**).
3. Pilih **region** yang diinginkan (misal **EU** `https://qstash.upstash.io` atau **US** `https://qstash-us-east-1.upstash.io`).
4. Scroll ke bagian **Quickstart** / **Signing Keys**.
5. Copy nilai berikut untuk dipasang ke Vercel:
   - `QSTASH_URL`
   - `QSTASH_TOKEN`
   - `QSTASH_CURRENT_SIGNING_KEY`
   - `QSTASH_NEXT_SIGNING_KEY`

---

## 4. Pasang di Vercel & Redeploy

1. Buka project **brain-heal** di dashboard Vercel.
2. Masuk ke **Settings → Environment Variables**.
3. Tambahkan seluruh variable di atas (VAPID + QStash + Upstash Redis).
4. Buka tab **Deployments** → klik menu `⋯` pada deployment terbaru → pilih **Redeploy** agar environment variables terbaca oleh build & serverless functions.

---

## 5. Cara Pasang & Tes di iPhone (iOS 16.4+)

Di iOS, Web Push **tidak berjalan di tab Safari biasa**. Aplikasi wajib dibuka sebagai PWA dari Home Screen:

1. Buka `https://heal.zeroman.my.id` menggunakan **Safari** di iPhone.
2. Jika sebelumnya sudah pernah install ikon lama, hapus dulu ikon lama dari Home Screen supaya icon PNG (`icon-192.png` / `apple-touch-icon.png`) dan `sw.js` versi terbaru terambil.
3. Tap tombol **Share** (ikon kotak + panah ke atas) → pilih **Add to Home Screen** → **Add**.
4. Tutup Safari, lalu **buka NeuralFlow dari ikon Home Screen**.
5. Login / masuk ke aplikasi, tap **Avatar di kanan atas** → pilih **Test Push Notification**.
6. Saat muncul popup izin notifikasi dari iOS, tap **Allow**.
7. Notifikasi tes seharusnya langsung muncul. Jika sudah sukses, coba jalankan timer di tab **Execute** lalu kunci layar / minimize app untuk memastikan push terjadwal dari QStash ikut masuk saat waktu habis.

---

## 6. Troubleshooting Singkat

- **Pesan "QSTASH_TOKEN belum diset di Vercel"**: Test push langsung berhasil, tapi push timer background saat layar mati belum jalan. Pastikan `QSTASH_TOKEN`, `QSTASH_URL`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` sudah diset dan sudah **Redeploy**.
- **Pesan "VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY belum diset"**: Key VAPID belum masuk ke environment Vercel atau belum redeploy setelah disimpan.
- **Notifikasi masih tidak muncul di iPhone**:
  - Pastikan aplikasi dibuka dari **ikon Home Screen**, bukan dari browser Safari/Chrome iOS.
  - Cek di **iPhone Settings → Notifications → NeuralFlow** pastikan **Allow Notifications** aktif dan **Focus / Do Not Disturb** tidak memblokir banner.
  - Cek status backend dari browser saat sudah login dengan membuka `/api/push/status` — pastikan `vapidConfigured: true`, `qstashConfigured: true`, dan `subscriptionCount >= 1`.
