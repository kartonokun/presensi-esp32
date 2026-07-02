# Product Requirement Document (PRD) & Technical Design Document (TTD)
## Project: Sistem Presensi IoT Berbasis RFID, Web Laravel + React (Vite) & AI Wrapper
**Tanggal**: 2026-07-02
**Status**: Draf Desain Final (Disetujui)

---

# BAGIAN A: PRODUCT REQUIREMENT DOCUMENT (PRD)

## 1. Pendahuluan & Latar Belakang
Sistem Presensi IoT ini dirancang untuk mendigitalisasi pencatatan kehadiran siswa di sekolah secara real-time. Dengan mengintegrasikan perangkat keras (ESP32 + RFID MFRC522) di gerbang/pintu kelas dan aplikasi web (Laravel + React), sekolah dapat memantau kehadiran siswa secara instan. Fitur utama sistem ini adalah pengiriman notifikasi otomatis langsung ke WhatsApp dan Telegram orang tua saat siswa melakukan tap kartu, serta dashboard analitik bertenaga AI untuk memberikan rekomendasi keputusan bagi pihak sekolah terkait siswa yang bermasalah dalam kehadiran.

## 2. Tujuan (Objectives)
*   **Akurasi Kehadiran**: Mengeliminasi titip absen manual menggunakan kartu RFID unik per siswa.
*   **Ketenangan Orang Tua**: Mengirim notifikasi kehadiran (masuk & pulang) secara real-time langsung ke WhatsApp/Telegram orang tua.
*   **Efisiensi Manajemen**: Menyediakan dashboard real-time yang memperbarui data secara otomatis tanpa reload halaman.
*   **Keputusan Cerdas Berbasis AI**: Membantu wali kelas/guru BK mendeteksi siswa yang berisiko drop-out atau memerlukan bimbingan konseling melalui analisis pola kehadiran bertenaga AI (Gemini).

## 3. Cakupan MVP (Minimum Viable Product Scope)
*   Pendaftaran kartu RFID siswa oleh Administrator.
*   Pemindaian kartu RFID oleh perangkat ESP32 untuk absensi Masuk dan Pulang.
*   Dashboard real-time yang menampilkan daftar kehadiran terkini menggunakan WebSocket (Laravel Reverb).
*   Pengiriman notifikasi otomatis (WhatsApp via Fonnte & Telegram Bot API) ke orang tua.
*   Analitik kehadiran mingguan/bulanan dan panel rekomendasi keputusan AI (Gemini Wrapper) di dashboard admin.
*   Desain UI/UX web bertema **Neobrutalisme** yang responsif dan mobile-friendly.

## 4. Kebutuhan Fungsional (Functional Requirements)

### 4.1. Modul IoT & Hardware (ESP32)
*   **FR-HW-01**: ESP32 harus dapat terhubung ke WiFi lokal.
*   **FR-HW-02**: Perangkat harus dapat membaca UID unik dari kartu RFID 13.56 MHz (MFRC522).
*   **FR-HW-03**: Setelah membaca kartu, ESP32 harus mengirim data tersebut ke Laravel API.
*   **FR-HW-04**: Perangkat harus memberikan respons visual dan suara:
    *   **Sukses**: LED Hijau menyala 1 detik & Buzzer berbunyi bip pendek 1x.
    *   **Gagal / Tidak Terdaftar**: LED Merah menyala 1.5 detik & Buzzer berbunyi bip pendek 2x.
    *   **Error Jaringan / Offline**: LED Merah berkedip cepat secara terus-menerus.
*   **FR-HW-05**: Sistem memiliki jeda (*cooldown*) 3 detik setelah tap kartu berhasil agar tidak terjadi pemindaian ganda.

### 4.2. Backend Web (Laravel API & Services)
*   **FR-BE-01**: Menyediakan endpoint API untuk menerima data kartu RFID dari ESP32 dengan pengamanan token otorisasi perangkat (`X-Device-Token`).
*   **FR-BE-02**: Memproses data absensi siswa dan menentukan status kehadiran (`present` / `late` / `excused`) berdasarkan jam sekolah yang ditentukan.
*   **FR-BE-03**: Mem-broadcast event absensi secara real-time ke saluran WebSocket.
*   **FR-BE-04**: Memasukkan job pengiriman notifikasi orang tua ke dalam Laravel Queue untuk diproses secara asinkron.
*   **FR-BE-05**: Mengintegrasikan API Fonnte untuk mengirim notifikasi WhatsApp.
*   **FR-BE-06**: Mengintegrasikan Telegram Bot API untuk mengirim notifikasi Telegram.
*   **FR-BE-07**: Mengintegrasikan SDK Gemini API untuk menghasilkan analisis tren kehadiran dan rekomendasi keputusan bimbingan bagi guru.

### 4.3. Frontend Web (React + Vite Dashboard)
*   **FR-FE-01**: Menampilkan dashboard real-time dengan update instan saat siswa tap kartu di sekolah.
*   **FR-FE-02**: Menyediakan antarmuka manajemen siswa (CRUD) dan pemetaan (*binding*) kartu RFID ke siswa.
*   **FR-FE-03**: Menampilkan tabel riwayat absensi lengkap dengan filter kelas, tanggal, dan pencarian nama.
*   **FR-FE-04**: Menampilkan widget rekomendasi AI Gemini yang dapat dieksekusi langsung (misal: tombol klik-untuk-kirim WhatsApp tindak lanjut).
*   **FR-FE-05**: Antarmuka web harus responsive, mobile-friendly, dan mengusung gaya desain **Neobrutalisme**.

## 5. Kebutuhan Non-Fungsional (Non-Functional Requirements)
*   **NFR-UX-01**: Desain UI menggunakan gaya **Neobrutalisme** (warna kontras tinggi, border tebal hitam `3px`, bayangan datar tanpa blur, font besar dan bold).
*   **NFR-PERF-01**: Kecepatan respons API absensi dari ESP32 ke Laravel harus < 500ms agar respon lampu & buzzer pada perangkat terasa instan.
*   **NFR-SEC-01**: Endpoint absensi IoT harus diamankan menggunakan header `X-Device-Token` unik untuk tiap perangkat ESP32 yang terdaftar.
*   **NFR-SEC-02**: Dashboard admin harus dilindungi oleh sistem autentikasi (login) dan kontrol akses berbasis peran (*Role-Based Access Control* - Admin dan Guru).

---

# BAGIAN B: TECHNICAL DESIGN DOCUMENT (TTD)

## 1. Arsitektur Sistem & Alur Data (System Architecture)
Sistem menggunakan pendekatan **REST API** untuk komunikasi IoT dan **Laravel Reverb (WebSocket)** untuk sinkronisasi real-time ke web dashboard. Sistem antrean (*Laravel Queue*) digunakan untuk memastikan proses absensi di perangkat fisik tidak terhambat oleh overhead pengiriman API pihak ketiga (Fonnte & Telegram).

```mermaid
graph TD
    ESP32[ESP32 Perangkat Absensi] -- HTTP POST /api/attendance/scan --> Laravel[Laravel Backend]
    Laravel -- Response HTTP 200/400 --> ESP32
    
    Laravel -- Save --> DB[(MySQL / PostgreSQL)]
    Laravel -- Broadcast Event --> Reverb[Laravel Reverb WebSocket]
    Reverb -- Realtime Push --> React[React Vite Dashboard]
    
    Laravel -- Dispatch Job --> Queue[Laravel Queue Worker]
    Queue -- API Request --> Fonnte[Fonnte WA Gateway]
    Queue -- API Request --> Telegram[Telegram Bot API]
    
    Fonnte --> ParentWA[WhatsApp Orang Tua]
    Telegram --> ParentTG[Telegram Orang Tua]
    
    React -- Request Analysis --> Laravel
    Laravel -- Prompt Data --> Gemini[Gemini API Wrapper]
    Gemini -- AI Recommendations --> Laravel
```

## 2. Spesifikasi Perangkat Keras & Firmware ESP32
*   **Mikrokontroler**: ESP32 DevKit v1.
*   **RFID Reader**: MFRC522 (Koneksi Bus SPI).
*   **Indikator**: 1x LED Hijau, 1x LED Merah, 1x Active Buzzer.

### 2.1. Hubungan Pin (Pinout):
*   `MFRC522 SDA (SS)` -> `GPIO 5`
*   `MFRC522 SCK` -> `GPIO 18`
*   `MFRC522 MOSI` -> `GPIO 23`
*   `MFRC522 MISO` -> `GPIO 19`
*   `MFRC522 RST` -> `GPIO 22`
*   `LED Hijau` -> `GPIO 12`
*   `LED Merah` -> `GPIO 13`
*   `Buzzer` -> `GPIO 21`

### 2.2. Logika Firmware ESP32 (Arduino C++):
```cpp
// Pseudocode Logika Utama ESP32
#include <SPI.h>
#include <MFRC522.h>
#include <WiFi.h>
#include <HTTPClient.h>

void setup() {
  // Inisialisasi Pin LED & Buzzer
  // Inisialisasi SPI & MFRC522
  // Koneksi ke WiFi
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    handleWiFiDisconnectVisuals();
    reconnectWiFi();
    return;
  }
  
  // Cek apakah ada kartu RFID baru didekatkan
  if ( ! mfrc522.PICC_IsNewCardPresent() || ! mfrc522.PICC_ReadCardSerial() ) {
    return;
  }
  
  // Konversi UID ke String
  String cardUID = getCardUIDString();
  triggerLocalBeep(); // Bip pendek menandakan kartu terbaca
  
  // Kirim HTTP POST ke Server
  HTTPClient http;
  http.begin(serverEndpoint);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Token", deviceToken);
  
  String jsonPayload = "{\"rfid_uid\":\"" + cardUID + "\"}";
  int httpResponseCode = http.POST(jsonPayload);
  
  if (httpResponseCode == 200) {
    triggerSuccessFeedback(); // LED Hijau ON 1 detik & Buzzer bip sedang 1x
  } else {
    triggerFailFeedback(); // LED Merah ON 1.5 detik & Buzzer bip pendek 2x
  }
  
  http.end();
  delay(3000); // Cooldown delay 3 detik
}
```

## 3. Desain Database & Skema Tabel
Database menggunakan mesin relasional MySQL atau PostgreSQL dengan skema tabel utama sebagai berikut:

### 3.1. Tabel `students`
```sql
CREATE TABLE students (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    nisn VARCHAR(50) UNIQUE NOT NULL,
    class_name VARCHAR(50) NOT NULL,
    rfid_uid VARCHAR(100) UNIQUE NOT NULL,
    parent_whatsapp VARCHAR(20) NOT NULL, -- Format: 628xxxxxxxx
    parent_telegram_chat_id VARCHAR(50) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
```

### 3.2. Tabel `devices`
```sql
CREATE TABLE devices (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    device_token VARCHAR(100) UNIQUE NOT NULL,
    location VARCHAR(255) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
```

### 3.3. Tabel `attendances`
```sql
CREATE TABLE attendances (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    student_id BIGINT NOT NULL,
    device_id BIGINT NOT NULL,
    type ENUM('in', 'out') NOT NULL,
    status ENUM('present', 'late', 'excused') NOT NULL DEFAULT 'present',
    scanned_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
);
```

### 3.4. Tabel `ai_recommendations`
```sql
CREATE TABLE ai_recommendations (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    category VARCHAR(50) NOT NULL, -- e.g., 'counseling', 'absenteeism'
    recommendation TEXT NOT NULL, -- Markdown text dari AI
    raw_data JSON NOT NULL, -- Data absensi ringkas yang dikirim ke AI
    generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

## 4. Desain Backend Laravel

### 4.1. REST API Endpoint:
*   `POST /api/attendance/scan`
    *   **Header**: `X-Device-Token: <token>`
    *   **Request Body**: `{"rfid_uid": "A1B2C3D4"}`
    *   **Response (200)**: `{"status": "success", "student": "Budi Santoso", "type": "in", "scanned_at": "12:05:00"}`
    *   **Response (400/404)**: `{"status": "failed", "message": "Kartu tidak terdaftar atau perangkat tidak aktif"}`

### 4.2. Event & Broadcasting (Laravel Reverb):
*   Saat data absen tersimpan, backend men-trigger event `AttendanceScanned` yang mengimplementasikan `ShouldBroadcast`.
*   Data disiarkan ke channel privat `private-attendance-updates`.
*   Payload broadcast menyertakan detail siswa, kelas, waktu tap, dan tipe absensi.

### 4.3. Antrean Job Notifikasi (Laravel Queue):
*   Job `SendParentNotification` menampung logika pengiriman ke API Fonnte dan Telegram.
*   **Integrasi Fonnte (WhatsApp)**: Mengirimkan HTTP POST request ke `https://api.fonnte.com/send` menggunakan library HTTP Guzzle Laravel.
*   **Integrasi Telegram**: Mengirimkan request ke `https://api.telegram.org/bot<TOKEN>/sendMessage`.

## 5. Desain Frontend React & Gaya Neobrutalisme
Frontend dibangun menggunakan React + Vite, terintegrasi dengan **Laravel Echo** untuk menangani WebSocket. Untuk styling, digunakan CSS modern dengan variabel CSS Neobrutalisme untuk mempermudah konsistensi UI.

### 5.1. Token Gaya Neobrutalisme (CSS Variables):
```css
:root {
  --bg-color: #F4F0EA;       /* Krem netral brutalist */
  --primary-color: #FFDE4D;  /* Kuning neon kontras */
  --secondary-color: #FF5F9E;/* Pink neon */
  --accent-color: #38E54D;   /* Hijau sukses */
  --error-color: #FF0060;    /* Merah gagal */
  --dark-color: #000000;
  
  --brutalist-border: 3px solid #000000;
  --brutalist-shadow: 5px 5px 0px #000000;
  --brutalist-shadow-hover: 7px 7px 0px #000000;
  --brutalist-shadow-active: 0px 0px 0px #000000;
}
```

### 5.2. Desain Komponen Neobrutalisme (React Component Example):
```jsx
// Tombol Neobrutalisme
export const BrutalistButton = ({ children, onClick, colorClass = 'bg-primary' }) => {
  return (
    <button 
      onClick={onClick}
      className={`px-6 py-3 font-bold border-3 border-black rounded-none shadow-[5px_5px_0px_0px_rgba(0,0,0,1)] 
                  transition-all duration-100 hover:translate-x-[-2px] hover:translate-y-[-2px] 
                  hover:shadow-[7px_7px_0px_0px_rgba(0,0,0,1)] active:translate-x-[5px] 
                  active:translate-y-[5px] active:shadow-none ${colorClass}`}
    >
      {children}
    </button>
  );
};
```

## 6. Integrasi AI Wrapper (Gemini API)
Dashboard menyertakan tombol **"Analisis Tren & Rekomendasi AI"**. Ketika diklik, frontend memanggil endpoint backend Laravel `GET /api/analytics/recommendations`.

### 6.1. Alur Prompts ke Gemini:
Backend Laravel mengambil data agregat absensi 30 hari terakhir untuk siswa dengan persentase kehadiran di bawah 85%. Data ini disusun menjadi format JSON terstruktur sebagai berikut:
```json
{
  "summary_period": "30_days",
  "at_risk_students": [
    {
      "student_id": 12,
      "name": "Budi Santoso",
      "class": "10-A",
      "attendance_rate": "72%",
      "absent_count": 6,
      "late_count": 4,
      "consecutive_lateness": 3
    }
  ]
}
```
Laravel membungkus data tersebut dengan System Prompt berikut ke Gemini API:
> *"Anda adalah Asisten Bimbingan Konseling Sekolah yang ahli. Menganalisis data kehadiran siswa di bawah ini dan berikan output dalam format JSON terstruktur. Berikan analisis tren dan rekomendasi aksi konkret (misal: panggil orang tua, konseling, atau kirim peringatan khusus) untuk masing-masing siswa yang masuk dalam daftar risiko tinggi. Respon harus menggunakan Bahasa Indonesia yang ramah namun formal."*

Respon dari Gemini akan disimpan di tabel `ai_recommendations` sebagai cache, lalu ditampilkan di dashboard React menggunakan kartu Neobrutalisme yang mencolok.

---

# BAGIAN C: RENCANA VERIFIKASI (VERIFICATION PLAN)

## 1. Pengujian Hardware & API IoT
*   **Metode**: Menggunakan simulator ESP32 (Wokwi) atau board fisik secara langsung, serta menggunakan Postman untuk memicu endpoint REST API absensi.
*   **Kasus Uji**:
    1. Kirim scan kartu dengan UID yang terdaftar -> Pastikan HTTP Response 200, LED Hijau ON, Buzzer berbunyi 1x.
    2. Kirim scan kartu dengan UID tidak terdaftar -> Pastikan HTTP Response 404/400, LED Merah ON, Buzzer berbunyi 2x.

## 2. Pengujian Real-Time WebSocket (Laravel Reverb)
*   **Metode**: Buka dashboard React di dua browser berbeda secara bersamaan. Lakukan tap kartu RFID di ESP32.
*   **Kriteria Keberhasilan**: Baris data absen baru langsung muncul di daftar dashboard pada kedua browser secara instan (real-time) tanpa memuat ulang halaman (*non-reload page*).

## 3. Pengujian Notifikasi Orang Tua
*   **Metode**: Lakukan absensi untuk siswa simulasi yang terhubung ke nomor WhatsApp pengujian (Fonnte API) dan akun Telegram pengujian.
*   **Kriteria Keberhasilan**: Notifikasi bertuliskan *"Ananda [Nama Siswa] telah hadir/pulang pada pukul [Waktu Scan]"* masuk ke WhatsApp HP pengujian dan chat Telegram pengujian dalam waktu kurang dari 5 detik setelah kartu di-tap.
