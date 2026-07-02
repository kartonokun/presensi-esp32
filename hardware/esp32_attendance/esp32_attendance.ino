/**
 * Sistem Presensi IoT ESP32 RFID, LED, & Buzzer
 * Panduan Perakitan dan Dokumentasi lengkap ada di: docs/plans/
 * 
 * Pinout Konfigurasi (ESP32):
 * - MFRC522 RFID SDA  -> GPIO 5
 * - MFRC522 RFID SCK  -> GPIO 18
 * - MFRC522 RFID MOSI -> GPIO 23
 * - MFRC522 RFID MISO -> GPIO 19
 * - MFRC522 RFID RST  -> GPIO 22
 * - LED Hijau (Sukses)-> GPIO 2
 * - LED Merah (Gagal) -> GPIO 4
 * - Buzzer            -> GPIO 15
 */

#include <SPI.h>
#include <MFRC522.h>
#include <WiFi.h>
#include <HTTPClient.h>

// --- KONFIGURASI WIFI & SERVER ---
const char* ssid = "15";
const char* password = "Kartono@";

// PENTING: Gunakan IP laptop Anda di jaringan lokal (bukan 0.0.0.0 dan bukan localhost).
// Jalankan backend dengan: php artisan serve --host=0.0.0.0 --port=8000
// Lalu ganti IP di bawah dengan IP laptop Anda (cek dengan: ipconfig | findstr IPv4)
// Contoh: "http://192.168.2.122:8000/api/attendance/scan"
const char* serverUrl = "http://10.114.157.155:8000/api/attendance/scan";
const char* deviceToken = "sLXUM9bOUyegSJllOU0Vaeg2AuAFt6rl"; // Harus sama dengan token Device di DB

// --- PINOUT HARDWARE ---
#define SS_PIN    5
#define RST_PIN   22
#define LED_GREEN 2
#define LED_RED   4
#define BUZZER    15

MFRC522 mfrc522(SS_PIN, RST_PIN);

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

  connectToWiFi();
}

void loop() {
  // Pastikan koneksi WiFi tetap terjaga
  if (WiFi.status() != WL_CONNECTED) {
    connectToWiFi();
    return;
  }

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
  Serial.print("Menghubungkan ke WiFi: ");
  Serial.println(ssid);
  WiFi.begin(ssid, password);

  // LED Merah berkedip lambat selama proses menyambung WiFi
  while (WiFi.status() != WL_CONNECTED) {
    digitalWrite(LED_RED, HIGH);
    delay(500);
    digitalWrite(LED_RED, LOW);
    delay(500);
    Serial.print(".");
  }

  Serial.println("\nWiFi Tersambung!");
  Serial.print("IP Address: ");
  Serial.println(WiFi.localIP());

  // Indikator WiFi Tersambung: LED Hijau berkedip 2 kali, LED Merah mati
  digitalWrite(LED_RED, LOW);
  for (int i = 0; i < 2; i++) {
    digitalWrite(LED_GREEN, HIGH);
    delay(200);
    digitalWrite(LED_GREEN, LOW);
    delay(200);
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
  int httpResponseCode = http.POST(payload);

  if (httpResponseCode > 0) {
    String response = http.getString();
    Serial.print("HTTP Response Code: ");
    Serial.println(httpResponseCode);
    Serial.print("Response: ");
    Serial.println(response);

    if (httpResponseCode == 200) {
      // Absensi Sukses
      triggerSuccessFeedback();
    } else {
      // Absensi Ditolak/Error (401, 404, dll)
      triggerErrorFeedback();
    }
  } else {
    // Gagal menghubungi server (Network Error)
    Serial.print("Error saat mengirim POST: ");
    Serial.println(http.errorToString(httpResponseCode).c_str());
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
