# Sistem Presensi IoT RFID & AI Dashboard Implementation Plan

> **For Antigravity:** REQUIRED WORKFLOW: Use `.agent/workflows/execute-plan.md` to execute this plan in single-flow mode.

**Goal:** Membangun sistem absensi RFID berbasis ESP32 secara real-time dengan backend Laravel 11, frontend React + Vite bertema Neobrutalisme, notifikasi asinkron ke WhatsApp/Telegram, dan analitik AI menggunakan Gemini API.

**Architecture:** ESP32 mengirimkan scan RFID ke Laravel REST API dengan pengamanan token perangkat. Laravel menyiarkan event absensi secara real-time melalui Laravel Reverb ke React, serta mengantrekan Job pengiriman notifikasi ke WhatsApp (Fonnte) dan Telegram orang tua di latar belakang. Guru BK/Wali Kelas dapat melihat analisis kehadiran mingguan dan rekomendasi aksi otomatis dari Gemini AI Wrapper di dashboard.

**Tech Stack:** Laravel 11, Laravel Reverb (WebSockets), MySQL/PostgreSQL, React 18, Vite, Vanilla CSS (Neobrutalism UI), Gemini API SDK, Fonnte API Gateway, Telegram Bot API, Arduino IDE C++ (ESP32).

---

## RENCANA STRUKTUR DIREKTORI
```text
web-presensi-esp32/
├── backend/            # Laravel 11 Backend
├── frontend/           # React + Vite Frontend
├── hardware/           # Arduino Sketch (.ino) untuk ESP32
└── docs/               # Dokumentasi dan Rencana Tugas
```

---

## TAHAP 1: STRUKTUR DASAR & INTEGRASI BACKEND LARAVEL

### Task 1: Inisialisasi Proyek Laravel 11
**Files:**
*   Create: `backend/` (Laravel Project Directory)
*   Modify: `backend/.env`

**Step 1: Inisialisasi Proyek Laravel**
Run: `composer create-project laravel/laravel backend`
Expected: Folder `backend/` dibuat dengan berkas Laravel lengkap.

**Step 2: Jalankan server pengembangan untuk memverifikasi**
Run: `cd backend && php artisan serve --port=8000`
Expected: Server menyala di `http://127.0.0.1:8000`. Membuka URL ini menampilkan halaman selamat datang Laravel.

**Step 3: Commit**
```bash
git add backend/
git commit -m "chore: initialize Laravel 11 backend"
```

---

### Task 2: Skema Database, Migrasi & Model
**Files:**
*   Create: `backend/database/migrations/xxxx_create_students_table.php`
*   Create: `backend/database/migrations/xxxx_create_devices_table.php`
*   Create: `backend/database/migrations/xxxx_create_attendances_table.php`
*   Create: `backend/database/migrations/xxxx_create_ai_recommendations_table.php`
*   Create: `backend/app/Models/Student.php`
*   Create: `backend/app/Models/Device.php`
*   Create: `backend/app/Models/Attendance.php`
*   Create: `backend/app/Models/AiRecommendation.php`

**Step 1: Buat Migrasi dan Model**
Run:
```bash
php artisan make:model Student -m
php artisan make:model Device -m
php artisan make:model Attendance -m
php artisan make:model AiRecommendation -m
```

**Step 2: Tulis skema migrasi**
Edit berkas migrasi sesuai spesifikasi di TTD.
*   `students`: name, nisn (unique), class_name, rfid_uid (unique), parent_whatsapp, parent_telegram_chat_id.
*   `devices`: name, device_token (unique), location, is_active (default: true).
*   `attendances`: student_id (FK), device_id (FK), type (enum: in, out), status (enum: present, late, excused), scanned_at (timestamp).
*   `ai_recommendations`: category, recommendation (text), raw_data (json), generated_at (timestamp).

**Step 3: Jalankan migrasi database**
Jalankan SQLite/MySQL lalu jalankan:
Run: `php artisan migrate`
Expected: Tabel-tabel berhasil terbuat di database.

**Step 4: Commit**
```bash
git add backend/database/migrations backend/app/Models
git commit -m "feat: add models and database migrations"
```

---

### Task 3: REST API Absensi & Autentikasi Device
**Files:**
*   Create: `backend/app/Http/Controllers/Api/AttendanceController.php`
*   Create: `backend/app/Http/Middleware/VerifyDeviceToken.php`
*   Modify: `backend/routes/api.php`
*   Create: `backend/tests/Feature/AttendanceApiTest.php`

**Step 1: Tulis unit test untuk API Absensi**
Tulis pengujian di `tests/Feature/AttendanceApiTest.php` untuk memvalidasi:
1. Request tanpa token ditolak (401 Unauthorized).
2. Request dengan token valid & kartu terdaftar menghasilkan (200 Success + absensi masuk/pulang tercatat).
3. Request dengan kartu tidak terdaftar menghasilkan (404 Not Found).

**Step 2: Run test untuk memverifikasi kegagalan**
Run: `php artisan test --filter=AttendanceApiTest`
Expected: FAIL

**Step 3: Tulis Middleware & Controller untuk meluluskan test**
*   Middleware mengecek header `X-Device-Token` terhadap tabel `devices`.
*   Controller memproses request `rfid_uid`, mencocokkan siswa, menentukan tipe (`in`/`out`), mencatat log ke `attendances`, dan mengembalikan JSON.

**Step 4: Run test untuk memverifikasi keberhasilan**
Run: `php artisan test --filter=AttendanceApiTest`
Expected: PASS

**Step 5: Commit**
```bash
git add backend/app/Http/Controllers backend/app/Http/Middleware backend/routes/api.php backend/tests/Feature
git commit -m "feat: implement REST API attendance endpoint with device token authentication"
```

---

## TAHAP 2: REAL-TIME BROADCAST & ANTRIAN NOTIFIKASI

### Task 4: Konfigurasi Laravel Reverb (WebSockets)
**Files:**
*   Modify: `backend/config/broadcasting.php`
*   Create: `backend/app/Events/AttendanceScanned.php`

**Step 1: Install Laravel Reverb**
Run: `php artisan install:broadcasting` (Pilih Reverb saat diminta)
Expected: Package Laravel Reverb terinstal dan konfigurasi broadcast siap.

**Step 2: Buat Event `AttendanceScanned`**
Buat event untuk men-broadcast data absensi ke channel publik/privat.
Implementasikan `ShouldBroadcast` dan definisikan channel `attendance-updates`.

**Step 3: Integrasikan Trigger Event ke Controller**
Di `AttendanceController.php`, trigger `event(new AttendanceScanned($attendance))` sesaat setelah absensi berhasil disimpan.

**Step 4: Jalankan Server Reverb untuk Memverifikasi**
Run: `php artisan reverb:start`
Expected: Server WebSocket Reverb berjalan tanpa error di port default (8080).

**Step 5: Commit**
```bash
git add backend/app/Events
git commit -m "feat: configure Laravel Reverb and create AttendanceScanned event"
```

---

### Task 5: Antrean Job Notifikasi (Fonnte & Telegram Bot)
**Files:**
*   Create: `backend/app/Jobs/SendParentNotification.php`
*   Modify: `backend/.env` (tambahkan token FONNTE_API_KEY, TELEGRAM_BOT_TOKEN)

**Step 1: Buat Job Antrean**
Run: `php artisan make:job SendParentNotification`

**Step 2: Implementasi Logika Notifikasi**
Di dalam Job `SendParentNotification`, panggil API Fonnte via HTTP POST ke `https://api.fonnte.com/send` dan panggil API Telegram Bot ke `https://api.telegram.org/bot<token>/sendMessage`.

**Step 3: Trigger Job di Controller**
Di `AttendanceController.php`, kirimkan Job ke antrean setelah data absensi disimpan:
`SendParentNotification::dispatch($attendance);`

**Step 4: Verifikasi dengan memproses Antrean**
Jalankan queue listener:
Run: `php artisan queue:work`
Expected: Job terpanggil saat absensi masuk dan mengirim notifikasi dengan sukses.

**Step 5: Commit**
```bash
git add backend/app/Jobs
git commit -m "feat: add SendParentNotification queue job for WhatsApp and Telegram"
```

---

## TAHAP 3: FRONTEND REACT VITE & NEOBRUTALISM UI

### Task 6: Inisialisasi React + Vite & Konfigurasi CSS Neobrutalisme
**Files:**
*   Create: `frontend/` (React Project via Vite)
*   Create: `frontend/src/index.css` (Tulis custom style Neobrutalisme)
*   Modify: `frontend/src/App.jsx`

**Step 1: Buat Proyek React Vite**
Run: `npx -y create-vite@latest frontend --template react`
Expected: Folder `frontend/` terisi template React + Vite.

**Step 2: Tulis Variabel CSS Neobrutalisme**
Edit `frontend/src/index.css` dengan mendefinisikan skema warna brutalist kontras tinggi, border hitam tebal, dan flat drop shadows.

**Step 3: Jalankan server pengembangan React**
Run: `cd frontend && npm install && npm run dev`
Expected: React menyala di `http://localhost:5173`.

**Step 4: Commit**
```bash
git add frontend/
git commit -m "chore: initialize React Vite frontend and define Neobrutalism CSS tokens"
```

---

### Task 7: Integrasi WebSocket (Laravel Echo) & Dashboard Real-Time
**Files:**
*   Create: `frontend/src/context/WebSocketContext.jsx`
*   Create: `frontend/src/components/Dashboard.jsx`
*   Modify: `frontend/src/App.jsx`

**Step 1: Install Laravel Echo & Pusher-JS**
Di dalam folder frontend:
Run: `npm install --save laravel-echo pusher-js`

**Step 2: Hubungkan Laravel Echo ke Reverb**
Konfigurasikan instance Echo di `WebSocketContext.jsx` agar mengarah ke WebSocket host Laravel Reverb (port 8080).

**Step 3: Implementasikan Live Feed Absensi**
Di `Dashboard.jsx`, gunakan Echo untuk mendengarkan channel `attendance-updates` dan tambahkan data absensi baru ke state React secara instan saat event diterima. Tampilkan menggunakan kartu-kartu bergaya Neobrutalisme.

**Step 4: Commit**
```bash
git add frontend/src
git commit -m "feat: integrate Laravel Echo for real-time WebSocket attendance feed"
```

---

## TAHAP 4: INTEGRASI AI WRAPPER (GEMINI API)

### Task 8: Backend Wrapper Gemini API
**Files:**
*   Create: `backend/app/Services/GeminiService.php`
*   Create: `backend/app/Http/Controllers/Api/AiAnalyticsController.php`
*   Modify: `backend/routes/api.php`

**Step 1: Buat Service Gemini**
Buat `GeminiService.php` menggunakan Guzzle HTTP client untuk mengirim payload ringkasan absensi ke Gemini API (`https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent`).

**Step 2: Implementasi Controller Analitik**
`AiAnalyticsController.php` bertugas mengumpulkan statistik kehadiran siswa (misal siswa dengan kehadiran < 85%), menyusun Prompt JSON, mengirimkannya ke `GeminiService`, lalu menyimpan respon rekomendasi keputusan ke tabel `ai_recommendations`.

**Step 3: Commit**
```bash
git add backend/app/Services backend/app/Http/Controllers/Api
git commit -m "feat: implement Gemini AI Wrapper backend service and controller"
```

---

### Task 9: AI Recommendation Panel di Dashboard React
**Files:**
*   Create: `frontend/src/components/AiRecommendations.jsx`
*   Modify: `frontend/src/components/Dashboard.jsx`

**Step 1: Buat Komponen Rekomendasi AI**
Buat UI Neobrutalisme berbentuk daftar kartu peringatan siswa berisiko tinggi. Sertakan deskripsi masalah, solusi rekomendasi AI, dan tombol interaktif "Kirim WA Orang Tua".

**Step 2: Hubungkan ke Endpoint Laravel API**
Tarik data analitik keputusan dari `/api/analytics/recommendations` menggunakan `fetch`/`axios` di React dan tampilkan di Dashboard.

**Step 3: Commit**
```bash
git add frontend/src/components
git commit -m "feat: build AI Recommendation UI Panel in frontend dashboard"
```

---

## TAHAP 5: FIRMWARE ESP32 & PENGUJIAN AKHIR

### Task 10: Firmware Arduino ESP32 + MFRC522 + LEDs & Buzzer
**Files:**
*   Create: `hardware/attendance_esp32/attendance_esp32.ino`

**Step 1: Tulis Kode Arduino Lengkap**
Implementasikan pembacaan RFID MFRC522 menggunakan bus SPI.
Tulis fungsi pengiriman HTTP POST dengan data payload JSON `rfid_uid` ke REST API Laravel.
Kendalikan output GPIO 12 (LED Hijau), GPIO 13 (LED Merah), dan GPIO 21 (Buzzer) berdasarkan kode HTTP Response (200 = Sukses, Lainnya = Gagal).

**Step 2: Commit**
```bash
git add hardware/
git commit -m "feat: add ESP32 Arduino firmware sketch with RFID, LED, and Buzzer controls"
```

---

## VERIFIKASI AKHIR
1. Jalankan `php artisan serve` (port 8000), `php artisan reverb:start`, dan `php artisan queue:work` secara bersamaan di backend.
2. Jalankan `npm run dev` di frontend.
3. Gunakan Postman/cURL untuk mensimulasikan scan RFID dari ESP32. Pastikan log masuk database, browser React ter-update secara real-time, dan notifikasi simulasi terkirim via antrean.
