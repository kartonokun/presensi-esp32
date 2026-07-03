# Panduan Perakitan Hardware & Integrasi Pin

Panduan ini berisi daftar komponen dan diagram skema pengkabelan (*wiring*) untuk merakit perangkat presensi IoT menggunakan sensor RFID MFRC522. Sistem ini sekarang mendukung 3 varian mikrokontroler: **ESP32 Biasa**, **NodeMCU ESP8266**, dan **ESP32-CAM**.

---

## 1. Daftar Komponen Umum (Untuk Semua Varian)

| No | Nama Komponen | Spesifikasi / Keterangan | Jumlah |
| :--- | :--- | :--- | :--- |
| 1 | **Mikrokontroler** | ESP32 / ESP8266 / ESP32-CAM | 1 pcs |
| 2 | **RFID Reader MFRC522** | Frekuensi 13.56 MHz (SPI interface) | 1 pcs |
| 3 | **Kartu / Tag RFID** | Mifare Classic 1KB (13.56 MHz) | Sesuai kebutuhan |
| 4 | **Active Buzzer** | Tegangan 3.3V - 5V | 1 pcs |
| 5 | **LED Hijau & Merah** | Ukuran 3mm atau 5mm | 1 pcs tiap warna |
| 6 | **Resistor 220 Ohm** | Pembatas arus untuk LED | 2 pcs |
| 7 | **Kabel Jumper** | Dupont Wires (Male-to-Female / Female-to-Female)| 1 set |
| 8 | **Layar LCD I2C** | Character LCD 16x2 dengan modul I2C (PCF8574/Adafruit Backpack) | 1 pcs |

> [!CAUTION]
> Pin VCC pada modul MFRC522 **WAJIB** dihubungkan ke pin **3.3V**. Menghubungkannya ke pin 5V (VIN) dapat merusak sensor RFID secara permanen.

---

## 2. Skema Pengkabelan (Wiring Diagram) Berdasarkan Board

Pilih skema di bawah ini sesuai dengan board (mikrokontroler) yang Anda gunakan.

### Varian A: ESP32 Biasa (WROOM-32 / DevKit v1)
Gunakan *firmware*: `hardware/esp32_attendance/esp32_attendance.ino`

![ESP32 DevKit V1 Pinout](https://www.espboards.dev/img/Tx3ji4gVje-1000.png)

| Komponen (MFRC522 / LED / Buzzer / LCD) | Pin ESP32 (GPIO) | Label Board (Silkscreen) | Deskripsi |
| :--- | :--- | :--- | :--- |
| **VCC (RFID & LCD)** | **3.3V / 5V** | **3V3 / VIN** | Catu daya (RFID wajib 3.3V, LCD 5V/3.3V) |
| **GND (RFID & LCD)** | **GND** | **GND** | Grounding |
| **SDA (SS - RFID)** | **GPIO 5** | **D5** | Slave Select (SPI) |
| **SCK (RFID)** | **GPIO 18** | **D18** | Serial Clock (SPI) |
| **MOSI (RFID)** | **GPIO 23** | **D23** | Master Out Slave In (SPI) |
| **MISO (RFID)** | **GPIO 19** | **D19** | Master In Slave Out (SPI) |
| **RST (Reset - RFID)** | **GPIO 17** | **TX2** | Pin reset modul RFID (dipindah dari GPIO 22) |
| **IRQ (RFID)** | *Kosongkan* | - | Tidak digunakan |
| **LED Hijau (Positif)** | **GPIO 2** | **D2** | Indikator Sukses (via Resistor) |
| **LED Merah (Positif)** | **GPIO 4** | **D4** | Indikator Gagal (via Resistor) |
| **Buzzer (Positif)** | **GPIO 15** | **D15** | Indikator Suara |
| **SDA (LCD)** | **GPIO 21** | **D21** | Data Line (I2C) |
| **SCL (LCD)** | **GPIO 22** | **D22** | Clock Line (I2C) |

---

### Varian B: NodeMCU ESP8266 (Lolin V3 / D1 Mini)
Gunakan *firmware*: `hardware/esp8266_attendance/esp8266_attendance.ino`

| Komponen (MFRC522 / LED / Buzzer / LCD) | Pin NodeMCU ESP8266 | Deskripsi |
| :--- | :--- | :--- |
| **VCC (RFID & LCD)** | **3.3V / 5V** | Catu daya (RFID wajib 3.3V, LCD 5V/3.3V) |
| **GND (RFID & LCD)** | **GND** | Grounding |
| **SDA (SS - RFID)** | **D8 (GPIO 15)** | Slave Select (SPI) |
| **SCK (RFID)** | **D5 (GPIO 14)** | Serial Clock (SPI) |
| **MOSI (RFID)** | **D7 (GPIO 13)** | Master Out Slave In (SPI) |
| **MISO (RFID)** | **D6 (GPIO 12)** | Master In Slave Out (SPI) |
| **RST (Reset - RFID)** | **D3 (GPIO 0)** | Pin reset modul RFID |
| **IRQ (RFID)** | *Kosongkan* | Tidak digunakan |
| **LED Hijau (Positif)** | **D0 (GPIO 16)** | Indikator Sukses (via Resistor) (dipindah dari D1) |
| **LED Merah (Positif)** | **Ditiadakan** | Digantikan indikator teks LCD & Buzzer |
| **Buzzer (Positif)** | **D4 (GPIO 2)** | Indikator Suara |
| **SDA (LCD)** | **D2 (GPIO 4)** | Data Line (I2C) |
| **SCL (LCD)** | **D1 (GPIO 5)** | Clock Line (I2C) |

---

### Varian C: ESP32-CAM (AI-Thinker)
Gunakan *firmware*: `hardware/esp32_cam_attendance/esp32_cam_attendance.ino`

> [!WARNING]
> Karena sebagian besar GPIO ESP32-CAM digunakan oleh Kamera dan PSRAM, kita "meminjam" jalur SPI yang biasanya dipakai untuk modul MicroSD. **Jangan pasang kartu memori MicroSD** jika menggunakan modul RFID ini agar tidak terjadi *bentrok* data.

| Komponen (MFRC522) | Pin ESP32-CAM | Deskripsi Penting |
| :--- | :--- | :--- |
| **VCC (RFID)** | **3.3V** | Catu daya 3.3 Volt |
| **GND (RFID)** | **GND** | Grounding |
| **SDA (SS)** | **GPIO 13** | Pin Data 3 (SD Card) |
| **SCK** | **GPIO 14** | Pin CLK (SD Card) |
| **MOSI** | **GPIO 15** | Pin CMD (SD Card) |
| **MISO** | **GPIO 2** | Pin Data 0 (SD Card). *Catatan: Hati-hati, ini strapping pin. Jika gagal boot, lepas kabel MISO saat dinyalakan.* |
| **RST (Reset)** | **GPIO 12** | Pin Data 2 (SD Card) |

*(Buzzer & LED tambahan tidak digunakan pada versi ESP32-CAM untuk menghemat pin dan mencegah kerusakan boot. Kamera akan memanfaatkan Flash LED bawaan di GPIO 4 sebagai indikator absensi).*

---

## 3. Integrasi Perangkat Lunak (Software)

Untuk mengunggah kode ke board yang sudah dirakit, pastikan Anda telah mempersiapkan **Arduino IDE**:

1. Tambahkan link Board Manager di *Preferences*: 
   - Untuk ESP32 & ESP32-CAM: `https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json`
   - Untuk ESP8266: `http://arduino.esp8266.com/stable/package_esp8266com_index.json`
2. Install board **esp32** dan/atau **esp8266** dari menu *Boards Manager*.
3. Install library **MFRC522** (oleh GithubCommunity) dari menu *Library Manager*.
4. Install library pendukung LCD I2C: **LiquidCrystal_I2C** (oleh Frank de Brabander) ATAU **Adafruit LiquidCrystal** (oleh Adafruit) via *Library Manager*.
4. Buka file `.ino` yang sesuai dengan board Anda yang ada di dalam folder `hardware/`.
5. **Wajib Diubah di Kode (Line 20-an):**
   - `ssid`: Nama WiFi lokal.
   - `password`: Password WiFi lokal.
   - `serverUrl`: IP Address komputer server (contoh: `http://192.168.X.X:8000/api/attendance/scan`).
   - `deviceToken`: Token akses yang di-generate dari dashboard web (menu Perangkat IoT). 
6. Hubungkan board ke PC dengan kabel USB, pilih port yang sesuai, lalu klik **Upload**.
