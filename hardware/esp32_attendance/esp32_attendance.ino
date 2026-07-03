/**
 * Sistem Presensi IoT ESP32 RFID, LED, Buzzer & LCD I2C
 * Panduan Perakitan dan Dokumentasi lengkap ada di: docs/plans/
 * 
 * Pinout Konfigurasi (ESP32):
 * - MFRC522 RFID SDA  -> GPIO 5
 * - MFRC522 RFID SCK  -> GPIO 18
 * - MFRC522 RFID MOSI -> GPIO 23
 * - MFRC522 RFID MISO -> GPIO 19
 * - MFRC522 RFID RST  -> GPIO 17 (Dipindah dari GPIO 22)
 * - LED Hijau (Sukses)-> GPIO 2
 * - LED Merah (Gagal) -> GPIO 4
 * - Buzzer            -> GPIO 15
 * - LCD I2C SDA       -> GPIO 21
 * - LCD I2C SCL       -> GPIO 22
 */

#include <SPI.h>
#include <MFRC522.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
// Jika menggunakan backpack Adafruit, hilangkan komentar baris berikut dan komentari LiquidCrystal_I2C:
// #include <Adafruit_LiquidCrystal.h>

// --- KONFIGURASI WIFI & SERVER ---
const char* ssid = "15";
const char* password = "Kartono@";

// PENTING: Gunakan IP laptop Anda di jaringan lokal (bukan 0.0.0.0 dan bukan localhost).
// Jalankan backend dengan: php artisan serve --host=0.0.0.0 --port=8000
// Contoh: "http://192.168.2.122:8000/api/attendance/scan"
const char* serverUrl = "http://10.114.157.155:8000/api/attendance/scan";
const char* deviceToken = "sLXUM9bOUyegSJllOU0Vaeg2AuAFt6rl"; // Harus sama dengan token Device di DB

// --- ALIAS PIN D-FORMAT (Untuk mempermudah penyesuaian pin) ---
// Sesuaikan angka di sebelah kanan dengan GPIO ESP32 yang Anda pakai
#define D1  5   // Default: MFRC522 SDA (GPIO 5)
#define D2  4   // Default: LED Merah (GPIO 4)
#define D3  17  // Default: MFRC522 RST (GPIO 17)
#define D4  2   // Default: LED Hijau (GPIO 2)
#define D5  18  // Default: MFRC522 SCK (GPIO 18)
#define D6  19  // Default: MFRC522 MISO (GPIO 19)
#define D7  23  // Default: MFRC522 MOSI (GPIO 23)
#define D8  15  // Default: Buzzer (GPIO 15)
#define D9  21  // Default: LCD SDA (GPIO 21)
#define D10 22  // Default: LCD SCL (GPIO 22)

// --- PINOUT HARDWARE ---
#define SS_PIN    D1
#define RST_PIN   D3
#define LED_GREEN D4
#define LED_RED   D2
#define BUZZER    D8

MFRC522 mfrc522(SS_PIN, RST_PIN);

// Set alamat I2C LCD: 0x27 untuk PCF8574 standar, 0x20 untuk Adafruit Backpack
LiquidCrystal_I2C lcd(0x27, 16, 2);
// Adafruit_LiquidCrystal lcd(0x20); // Gunakan ini untuk Adafruit

// Status penyangga layar untuk menghindari flicker (anti-flicker)
String currentLine1 = "";
String currentLine2 = "";

// Untuk mencegah pemblokiran loop saat WiFi terputus
unsigned long lastWifiRetry = 0;
bool wifiConnected = false;

void updateLcd(String line1, String line2) {
  if (line1 != currentLine1 || line2 != currentLine2) {
    currentLine1 = line1;
    currentLine2 = line2;
    lcd.clear();
    lcd.setCursor(0, 0);
    lcd.print(line1.substring(0, 16));
    lcd.setCursor(0, 1);
    lcd.print(line2.substring(0, 16));
  }
}

void setup() {
  Serial.begin(115200);
  SPI.begin();
  mfrc522.PCD_Init();

  pinMode(LED_GREEN, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  pinMode(BUZZER, OUTPUT);

  // Matikan semua output di awal
  digitalWrite(LED_GREEN, LOW);
  digitalWrite(LED_RED, LOW);
  digitalWrite(BUZZER, LOW);

  // Inisialisasi LCD
  lcd.init(); // Gunakan lcd.begin(16, 2) untuk Adafruit_LiquidCrystal
  lcd.backlight();
  updateLcd("Presensi IoT", "Booting...");

  connectToWiFi();
}

void loop() {
  // Cek koneksi WiFi secara non-blocking — coba ulang setiap 10 detik
  if (WiFi.status() != WL_CONNECTED) {
    wifiConnected = false;
    digitalWrite(LED_RED, HIGH);
    updateLcd("WiFi Offline!", "Mencari WiFi...");
    unsigned long now = millis();
    if (now - lastWifiRetry > 10000) {
      lastWifiRetry = now;
      Serial.println("[WiFi] Koneksi terputus, mencoba ulang...");
      connectToWiFi();
    }
    // Tetap return agar RFID scanner tetap responsif secara lokal (tidak hang)
    return;
  }

  if (!wifiConnected) {
    wifiConnected = true;
    Serial.println("[WiFi] Tersambung kembali!");
    digitalWrite(LED_RED, LOW);
  }

  updateLcd("Silakan Tap", "Kartu RFID");

  // Cek apakah ada kartu RFID baru didekatkan
  if (!mfrc522.PICC_IsNewCardPresent() || !mfrc522.PICC_ReadCardSerial()) {
    return;
  }

  // Ambil UID Kartu RFID dan ubah menjadi String Hex
  String rfidUid = "";
  for (byte i = 0; i < mfrc522.uid.size; i++) {
    rfidUid += String(mfrc522.uid.uidByte[i] < 0x10 ? "0" : "");
    rfidUid += String(mfrc522.uid.uidByte[i], HEX);
  }
  rfidUid.toUpperCase();
  
  Serial.println("====================================");
  Serial.print("Kartu RFID terdeteksi! UID: ");
  Serial.println(rfidUid);
  
  updateLcd("Membaca Kartu...", rfidUid);

  // Kirim data absensi ke server Laravel
  sendAttendance(rfidUid);

  // Hentikan pembacaan kartu saat ini dan enkripsi kartu
  mfrc522.PICC_HaltA();
  mfrc522.PCD_StopCrypto1();

  // Delay 2 detik untuk menghindari pemindaian ganda secara tidak sengaja
  delay(2000);
}

// --- FUNGSIONALITAS PENDUKUNG ---

void connectToWiFi() {
  Serial.print("[WiFi] Menghubungkan ke: ");
  Serial.println(ssid);
  WiFi.disconnect(true);
  WiFi.begin(ssid, password);

  // LED Merah berkedip cepat selama percobaan koneksi (maks 20 kali = ~10 detik)
  int maxAttempts = 20;
  int attempt = 0;
  while (WiFi.status() != WL_CONNECTED && attempt < maxAttempts) {
    updateLcd("Hubungkan WiFi...", String(attempt) + "/20");
    digitalWrite(LED_RED, HIGH);
    delay(250);
    digitalWrite(LED_RED, LOW);
    delay(250);
    Serial.print(".");
    attempt++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n[WiFi] Tersambung!");
    Serial.print("[WiFi] IP Address: ");
    Serial.println(WiFi.localIP());
    updateLcd("WiFi Tersambung!", WiFi.localIP().toString());
    // Indikator sukses: LED Hijau berkedip 2 kali
    digitalWrite(LED_RED, LOW);
    for (int i = 0; i < 2; i++) {
      digitalWrite(LED_GREEN, HIGH);
      delay(200);
      digitalWrite(LED_GREEN, LOW);
      delay(200);
    }
  } else {
    // Gagal: LED Merah menyala terus, sistem lanjut (tidak hang)
    Serial.println("\n[WiFi] Gagal terhubung. Akan dicoba ulang 10 detik lagi.");
    updateLcd("WiFi Gagal!", "Sistem Offline");
    digitalWrite(LED_RED, HIGH);
  }
}

void sendAttendance(String uid) {
  HTTPClient http;
  http.begin(serverUrl);
  
  // Tambahkan Header Autentikasi Perangkat dan Tipe Content
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Token", deviceToken);

  // Buat Payload JSON
  String payload = "{\"rfid_uid\":\"" + uid + "\"}";

  Serial.println("Mengirim data ke server...");
  updateLcd("Mengirim Data...", uid);
  int httpResponseCode = http.POST(payload);

  if (httpResponseCode > 0) {
    String response = http.getString();
    Serial.print("HTTP Response Code: ");
    Serial.println(httpResponseCode);
    Serial.print("Response: ");
    Serial.println(response);

    if (httpResponseCode == 200) {
      // Absensi Sukses
      // Parsing sederhana nama siswa dari JSON response
      String studentName = "Siswa";
      int nameIdx = response.indexOf("\"student\":\"");
      if (nameIdx != -1) {
        int start = nameIdx + 11;
        int end = response.indexOf("\"", start);
        if (end != -1) {
          studentName = response.substring(start, end);
        }
      }
      updateLcd(studentName, "ABSEN BERHASIL");
      triggerSuccessFeedback();
    } else {
      // Absensi Ditolak/Error (401, 404, dll)
      String errorMsg = "Absen Gagal";
      int msgIdx = response.indexOf("\"message\":\"");
      if (msgIdx != -1) {
        int start = msgIdx + 11;
        int end = response.indexOf("\"", start);
        if (end != -1) {
          errorMsg = response.substring(start, end);
        }
      }
      updateLcd("ABSEN GAGAL!", errorMsg);
      triggerErrorFeedback();
    }
  } else {
    // Gagal menghubungi server (Network Error)
    Serial.print("Error saat mengirim POST: ");
    Serial.println(http.errorToString(httpResponseCode).c_str());
    updateLcd("ERROR NET!", "Gagal Server");
    triggerErrorFeedback();
  }

  http.end();
}

void triggerSuccessFeedback() {
  Serial.println("Hasil: ABSENSI SUKSES!");
  digitalWrite(LED_GREEN, HIGH);
  
  // Buzzer berbunyi 1 kali panjang (150ms)
  digitalWrite(BUZZER, HIGH);
  delay(150);
  digitalWrite(BUZZER, LOW);
  
  delay(1350); // Sisa delay agar LED menyala total 1.5 detik
  digitalWrite(LED_GREEN, LOW);
}

void triggerErrorFeedback() {
  Serial.println("Hasil: ABSENSI GAGAL / ERROR!");
  digitalWrite(LED_RED, HIGH);

  // Buzzer berbunyi 3 kali cepat
  for (int i = 0; i < 3; i++) {
    digitalWrite(BUZZER, HIGH);
    delay(80);
    digitalWrite(BUZZER, LOW);
    delay(60);
  }

  delay(1080); // Sisa delay agar LED menyala total 1.5 detik
  digitalWrite(LED_RED, LOW);
}
