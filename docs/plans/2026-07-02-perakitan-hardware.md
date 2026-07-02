# Panduan Perakitan Hardware & Persiapan Alat
## Project: Sistem Presensi IoT ESP32 RFID, LED, & Buzzer
**Tanggal**: 2026-07-02

Panduan ini berisi daftar komponen yang perlu dibeli/disiapkan serta diagram skema pengkabelan (*wiring*) untuk merakit perangkat presensi IoT menggunakan ESP32 dan RFID MFRC522.

---

## 1. Daftar Komponen & Alat yang Diperlukan

Untuk merakit 1 (satu) unit perangkat presensi, siapkan komponen-komponen berikut:

| No | Nama Komponen | Spesifikasi / Keterangan | Jumlah | Perkiraan Fungsi |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **ESP32 Development Board** | DevKit v1 (30 Pin / 38 Pin) | 1 pcs | Otak pengontrol utama & modul WiFi. |
| 2 | **RFID Reader MFRC522** | Frekuensi 13.56 MHz (SPI interface) | 1 pcs | Sensor pembaca kartu/keyfob RFID. |
| 3 | **Kartu / Tag RFID** | Mifare Classic 1KB (13.56 MHz) | Sesuai kebutuhan | Kartu absen untuk siswa. |
| 4 | **Active Buzzer** | Tegangan 3.3V - 5V | 1 pcs | Indikator suara (*beep*). |
| 5 | **LED Hijau** | Ukuran 3mm atau 5mm | 1 pcs | Indikator visual absen sukses. |
| 6 | **LED Merah** | Ukuran 3mm atau 5mm | 1 pcs | Indikator visual absen gagal / offline. |
| 7 | **Resistor 220 Ohm** | Resistor pembatas arus untuk LED | 2 pcs | Melindungi LED agar tidak putus/rusak. |
| 8 | **Breadboard (830 point)** | Papan proyek uji coba | 1 pcs | Tempat merakit tanpa perlu menyolder. |
| 9 | **Kabel Jumper** | Dupont Wires (Male-to-Female & Male-to-Male)| 1 set | Penghubung antar kaki komponen. |
| 10| **Kabel Micro USB** | Kabel data berkualitas baik (bukan hanya kabel charger) | 1 pcs | Upload program & suplai daya awal dari PC. |

> [!IMPORTANT]
> Pastikan kartu RFID yang Anda beli menggunakan frekuensi **13.56 MHz** (Mifare), karena modul MFRC522 **tidak bisa** membaca kartu RFID frekuensi 125 kHz (Proximity/EM4100).

---

## 2. Skema Pengkabelan (Wiring Diagram)

Hubungkan kaki-kaki komponen ke pin ESP32 sesuai tabel pemetaan berikut:

### 2.1. Tabel Koneksi Pin ESP32 ke MFRC522 (RFID Reader):
> [!CAUTION]
> Pin VCC pada modul MFRC522 **WAJIB** dihubungkan ke pin **3.3V** pada ESP32. Menghubungkannya ke pin 5V (VIN) dapat merusak sensor RFID secara permanen.

| Pin MFRC522 RFID | Pin ESP32 | Warna Kabel (Saran) | Deskripsi |
| :--- | :--- | :--- | :--- |
| **VCC** | **3.3V** | Merah | Catu daya 3.3 Volt |
| **RST (Reset)** | **GPIO 22** | Abu-abu | Pin reset modul RFID |
| **GND** | **GND** | Hitam | Grounding |
| **MISO** | **GPIO 19** | Hijau | Master In Slave Out (SPI) |
| **MOSI** | **GPIO 23** | Kuning | Master Out Slave In (SPI) |
| **SCK** | **GPIO 18** | Biru | Serial Clock (SPI) |
| **SDA (SS)** | **GPIO 5** | Orange | Slave Select (SPI) |
| **IRQ** | *Tidak Dihubungkan* | - | Interrupt Request (Kosongkan) |

### 2.2. Tabel Koneksi LED & Buzzer:
Setiap LED membutuhkan resistor pembatas arus (220 Ohm) yang dihubungkan secara seri sebelum masuk ke pin ESP32.

| Komponen | Pin Positif (Anoda / Kaki Panjang) | Pin Negatif (Katoda / Kaki Pendek) |
| :--- | :--- | :--- |
| **LED Hijau (Success)**| **GPIO 12** (Melalui Resistor 220 Ohm) | **GND** |
| **LED Merah (Fail/Offline)**| **GPIO 13** (Melalui Resistor 220 Ohm) | **GND** |
| **Active Buzzer** | **GPIO 21** | **GND** |

---

## 3. Langkah-Langkah Perakitan Fisik (Menggunakan Breadboard)

1.  **Pasang ESP32 di Breadboard**: Tancapkan board ESP32 di tengah-tengah breadboard secara horizontal, pastikan kaki-kakinya menancap dengan kuat dan membagi baris atas & bawah agar tidak korsleting.
2.  **Hubungkan Jalur Daya**:
    *   Tarik kabel jumper dari pin **3.3V** ESP32 ke jalur positif (+) breadboard.
    *   Tarik kabel jumper dari pin **GND** ESP32 ke jalur negatif (-) breadboard.
3.  **Hubungkan Modul RFID**: Pasang kabel *jumper Male-to-Female* dari kaki modul MFRC522 ke pin-pin ESP32 sesuai tabel **Tabel 2.1** di atas.
4.  **Pasang LED**:
    *   Tancapkan LED Hijau dan Merah ke breadboard.
    *   Hubungkan kaki pendek (katoda/negatif) masing-masing LED langsung ke jalur GND (-) breadboard menggunakan kabel jumper.
    *   Pasang resistor 220 Ohm pada kaki panjang (anoda/positif) masing-masing LED, lalu hubungkan ujung resistor lainnya ke pin **GPIO 12** (untuk LED Hijau) dan **GPIO 13** (untuk LED Merah).
5.  **Pasang Buzzer**:
    *   Tancapkan Active Buzzer ke breadboard. (Perhatikan tanda '+' di bagian atas buzzer).
    *   Hubungkan kaki positif buzzer ke pin **GPIO 21** ESP32.
    *   Hubungkan kaki negatif buzzer ke jalur GND (-) breadboard.

---

## 4. Persiapan Perangkat Lunak (Software)

Sebelum mengunggah kode ke ESP32, Anda perlu mengonfigurasi Arduino IDE di komputer Anda:

### 4.1. Instalasi Arduino IDE & Board Manager ESP32:
1.  Unduh dan instal **Arduino IDE** versi terbaru dari website resmi Arduino.
2.  Buka Arduino IDE, masuk ke **File** -> **Preferences**.
3.  Pada kolom *Additional Boards Manager URLs*, masukkan tautan berikut:
    `https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json`
4.  Buka **Tools** -> **Board** -> **Boards Manager...**, cari **esp32** oleh Espressif Systems, lalu klik **Install**.

### 4.2. Instalasi Library Pendukung:
Sistem ini menggunakan library RFID bawaan Arduino. Anda harus menginstalnya terlebih dahulu:
1.  Masuk ke **Sketch** -> **Include Library** -> **Manage Libraries...**
2.  Ketik **MFRC522** di kotak pencarian (dibuat oleh *GithubCommunity / Miguel Balboa*).
3.  Klik **Install**.
