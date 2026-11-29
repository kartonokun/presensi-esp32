# Transformasi Digital Pendidikan: Sistem Presensi IoT Cerdas Berbasis ESP32

## Pendahuluan
Di era digital yang berkembang pesat, efisiensi dalam manajemen data kehadiran siswa menjadi kunci kedisiplinan dan keamanan di lingkungan sekolah. Proyek ini menghadirkan solusi presensi otomatis berbasis IoT (Internet of Things) yang menggabungkan perangkat keras ESP32, kecerdasan buatan (AI), dan dashboard berbasis web real-time.

## 1. Penjelasan Sistem
Sistem presensi cerdas ini dirancang untuk otomasi pendataan kehadiran siswa menggunakan perangkat keras IoT (ESP32/ESP8266) yang terintegrasi dengan web dashboard berbasis Laravel dan React. Sistem ini mengutamakan kecepatan, akurasi, dan kemudahan bagi pihak sekolah dalam memantau kehadiran secara real-time.

### Komponen Utama:
- **Backend (Laravel):** API tangguh untuk manajemen database, enkripsi data sensitif, dan integrasi AI.
- **Frontend (React):** Single Page Application (SPA) dengan antarmuka yang modern, responsif, dan interaktif.
- **AI Analytics:** Integrasi Gemini AI untuk memberikan insight proaktif terhadap pola kehadiran siswa.

## 2. Daftar Perangkat Keras (Hardware)
Sistem ini menggunakan ekosistem perangkat keras terjangkau namun andal:
- **ESP32 / ESP8266:** Mikrokontroler sebagai pengolah data dan jembatan ke jaringan internet.
- **RFID Reader (MFRC522):** Sensor untuk pembacaan kartu identitas siswa.
- **ESP32-CAM:** Kamera embedded untuk dokumentasi foto siswa.
- **Kartu RFID (Mifare):** Media identitas unik setiap siswa.

## 3. Alur Proses Sistem
Sistem bekerja dalam siklus yang efisien:
1. **Pemindaian:** Siswa melakukan tap kartu pada perangkat ESP32.
2. **Pengolahan:** Perangkat mengirim UID ke server via API.
3. **Validasi:** Server memvalidasi kartu di database.
4. **Notifikasi:** Sistem otomatis mengirim notifikasi ke orang tua via WhatsApp/Telegram.
5. **Analisis:** Data kehadiran dianalisis oleh AI untuk memberikan laporan proaktif.

## 4. Keunggulan Teknis
- **Reliabilitas:** Implementasi HTTP Polling yang stabil menggantikan WebSocket yang rentan.
- **Keamanan:** Data sensitif dienkripsi di database.
- **Ketahanan:** Fitur auto-fallback AI memastikan analisis tetap jalan meski salah satu provider AI mengalami gangguan.


## 5. Diagram Alur Aktivitas (Activity Diagram)

Berikut adalah diagram alur proses absensi dari siswa hingga analisis AI:

`mermaid
graph TD
    A[Siswa Tap Kartu RFID] --> B{Valid?}
    B -- Ya --> C[ESP32 Kirim Data ke Server]
    B -- Tidak --> D[Buzzer Bunyi - Gagal]
    C --> E[Backend Simpan Absensi & Foto]
    E --> F[Kirim Notifikasi WA/Telegram]
    E --> G[Update Dashboard Real-time]
    E --> H[Sistem AI Analisis Data]
    H --> I[Hasil Analisis di Dashboard]
`

### Penjelasan Diagram:
1. **Pemindaian:** Siswa menempelkan kartu. Jika kartu valid (terdaftar), sistem memproses. Jika tidak, sistem memberi tanda gagal.
2. **Pengolahan Backend:** Data absensi dan foto disimpan.
3. **Notifikasi & Real-time:** Notifikasi dikirim ke orang tua, dan layar monitor (*display*) langsung memperbarui data kehadiran.
4. **Analisis:** AI secara berkala membaca data kehadiran untuk memberikan *insight* proaktif bagi guru.


## 6. Class Diagram Sistem
Berikut adalah struktur dasar hubungan antar kelas/model dalam sistem ini:

`mermaid
classDiagram
    class Student {
        +int id
        +string name
        +string nisn
        +string rfid_uid
        +string class_name
    }
    class Attendance {
        +int id
        +int student_id
        +int device_id
        +string type
        +string status
        +timestamp scanned_at
    }
    class Device {
        +int id
        +string name
        +string location
        +string token
    }
    class AiRecommendation {
        +int id
        +string category
        +text recommendation
        +json raw_data
        +timestamp generated_at
    }

    Student  1 -- * Attendance : memiliki
    Device 1 -- * Attendance : mencatat
    Student -- AiRecommendation : dianalisis
`

### Penjelasan Class Diagram:
- **Student:** Entitas pusat yang menyimpan data identitas siswa.
- **Attendance:** Entitas yang mencatat setiap kejadian absensi, terhubung dengan *Student* (siapa yang absen) dan *Device* (di mana absen dilakukan).
- **Device:** Mewakili perangkat ESP32/ESP8266 yang terdaftar.
- **AiRecommendation:** Menyimpan hasil analisis dari Gemini AI terkait pola kehadiran siswa.


## 7. Sequence Diagram Proses Absensi
Berikut adalah urutan komunikasi antara perangkat, backend, dan layanan eksternal saat proses absensi terjadi:

`mermaid
sequenceDiagram
    participant Hardware as ESP32/CAM
    participant Server as Backend (Laravel)
    participant DB as Database
    participant AI as AI Engine (Gemini)
    participant Fonnte as Notifikasi (WA/Telegram)

    Hardware->>Server: POST /attendance/scan (UID + Foto)
    Server->>DB: Validasi Kartu Siswa
    DB-->>Server: Data Siswa Ditemukan
    Server->>DB: Simpan Absensi
    Server->>Fonnte: Kirim Notifikasi Orang Tua
    Server->>AI: Analisis Data (Jika AI Aktif)
    AI-->>Server: Hasil Analisis
    Server-->>Hardware: Respon Status Berhasil
`

### Penjelasan Sequence Diagram:
- **Hardware ke Server:** Mengirimkan data hasil pemindaian kartu dan foto.
- **Server ke Database:** Melakukan pengecekan validitas dan menyimpan record kehadiran.
- **Server ke Notifikasi:** Menghubungkan ke API Fonnte untuk mengirim pesan ke orang tua.
- **Server ke AI:** Jika fitur diaktifkan, backend meminta analisis pola kehadiran dari AI Engine.
- **Server ke Hardware:** Mengirim konfirmasi balik ke perangkat untuk memberi tanda (misal: bunyi buzzer).


## 8. Product Requirements Document (PRD)

### Latar Belakang
Kebutuhan akan sistem presensi sekolah yang otomatis, akurat, dan transparan untuk meminimalisir kecurangan tanda tangan manual dan meningkatkan komunikasi antara sekolah dan orang tua.

### Tujuan Proyek
Membangun sistem presensi IoT yang terintegrasi dengan dashboard web untuk monitoring kehadiran siswa secara real-time dan analisis kehadiran berbasis AI.

### Fitur Utama (MVP)
1. **IoT Hardware Integration:** Pendaftaran kartu RFID siswa ke perangkat ESP32/ESP8266.
2. **Real-time Monitoring:** Dashboard display yang memperbarui data secara instan tanpa WebSocket (HTTP Polling).
3. **Automated Notification:** Integrasi WhatsApp/Telegram untuk notifikasi kehadiran orang tua.
4. **AI-Powered Analytics:** Analisis pola kehadiran siswa untuk deteksi dini siswa berisiko (absensi rendah/terlambat).
5. **Data Management:** CRUD data siswa, manajemen perangkat, dan pengaturan sistem (jam sekolah, API key).
6. **Timezone Accuracy:** Sinkronisasi waktu sistem yang konsisten (Asia/Jakarta).

### Target Pengguna
- **Admin/Guru:** Mengelola data siswa, perangkat, dan memantau analitik.
- **Siswa:** Melakukan presensi dengan kartu RFID.
- **Orang Tua:** Menerima notifikasi kehadiran secara otomatis.

### Kebutuhan Teknis (Non-Functional)
- **Reliabilitas:** Sistem harus tahan terhadap fluktuasi jaringan (implementasi polling).
- **Keamanan:** Data sensitif (API Key) terenkripsi di database.
- **Skalabilitas:** Mendukung penambahan perangkat ESP32 baru dengan mudah via token.


## 9. Wiring Diagram & Konfigurasi Hardware

Berikut adalah panduan koneksi fisik untuk modul ESP32/ESP8266 dengan RFID Reader MFRC522:

### Tabel Koneksi (ESP32 ke RFID MFRC522)

| Pin MFRC522 | Pin ESP32 (GPIO) |
| :--- | :--- |
| SDA (SS) | GPIO 5 |
| SCK | GPIO 18 |
| MOSI | GPIO 23 |
| MISO | GPIO 19 |
| IRQ | (Tidak dipakai) |
| GND | GND |
| RST | GPIO 22 |
| 3.3V | 3.3V |

### Penjelasan Wiring:
- **SPI Interface:** Modul RFID berkomunikasi via protokol SPI, sehingga pin SCK, MOSI, MISO harus terhubung ke pin SPI default pada ESP32.
- **Power:** Wajib menggunakan pin 3.3V. Penggunaan 5V pada pin VCC MFRC522 dapat merusak modul.
- **ESP32-CAM:** Jika menggunakan ESP32-CAM, pinout berbeda karena keterbatasan GPIO. Pastikan untuk menyesuaikan pin SS dan RST di dalam *code* (.ino) sesuai dengan pin yang tersedia pada ESP32-CAM (misal: GPIO 13, 12, dll).
