/**
 * Sistem Presensi IoT NodeMCU ESP8266 + RFID MFRC522
 * 
 * Pinout Konfigurasi (NodeMCU ESP8266):
 * - MFRC522 RFID SDA (SS)-> D8 (GPIO 15)
 * - MFRC522 RFID SCK     -> D5 (GPIO 14)
 * - MFRC522 RFID MOSI    -> D7 (GPIO 13)
 * - MFRC522 RFID MISO    -> D6 (GPIO 12)
 * - MFRC522 RFID RST     -> D3 (GPIO 0)
 * - LED Hijau (Sukses)   -> D1 (GPIO 5)
 * - LED Merah (Gagal)    -> D2 (GPIO 4)
 * - Buzzer               -> D4 (GPIO 2)
 */

#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <SPI.h>
#include <MFRC522.h>
#include <WiFiClient.h>

// --- KONFIGURASI WIFI & SERVER ---
const char* ssid = "15";
const char* password = "Kartono@";

// Ganti IP dengan IP lokal laptop/server (bukan 0.0.0.0 atau localhost)
const char* serverUrl = "http://10.114.157.155:8000/api/attendance/scan";
const char* deviceToken = "TOKEN_DEVICE_ANDA_DI_SINI"; // Masukkan token device ber-tipe esp8266 dari DB

// --- PINOUT HARDWARE ---
#define SS_PIN    15 // D8
#define RST_PIN   0  // D3
#define LED_GREEN 5  // D1
#define LED_RED   4  // D2
#define BUZZER    2  // D4

MFRC522 mfrc522(SS_PIN, RST_PIN);

unsigned long lastWifiRetry = 0;
bool wifiConnected = false;

void setup() {
  Serial.begin(115200);
  SPI.begin();
  mfrc522.PCD_Init();
  delay(4);

  pinMode(LED_GREEN, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  pinMode(BUZZER, OUTPUT);

  // Pastikan semua mati pada awalnya
  digitalWrite(LED_GREEN, LOW);
  digitalWrite(LED_RED, LOW);
  digitalWrite(BUZZER, LOW);

  connectToWiFi();
}

void loop() {
  // Non-blocking WiFi reconnect
  if (WiFi.status() != WL_CONNECTED) {
    wifiConnected = false;
    digitalWrite(LED_RED, HIGH);
    unsigned long now = millis();
    if (now - lastWifiRetry > 10000) {
      lastWifiRetry = now;
      Serial.println("[WiFi] Koneksi terputus, mencoba ulang...");
      connectToWiFi();
    }
    return;
  }

  if (!wifiConnected) {
    wifiConnected = true;
    Serial.println("[WiFi] Tersambung kembali!");
    digitalWrite(LED_RED, LOW);
  }

  // Cek kartu baru
  if (!mfrc522.PICC_IsNewCardPresent() || !mfrc522.PICC_ReadCardSerial()) {
    return;
  }

  String rfidUid = "";
  for (byte i = 0; i < mfrc522.uid.size; i++) {
    rfidUid += String(mfrc522.uid.uidByte[i] < 0x10 ? "0" : "");
    rfidUid += String(mfrc522.uid.uidByte[i], HEX);
  }
  rfidUid.toUpperCase();
  
  Serial.println("====================================");
  Serial.print("Kartu RFID terdeteksi! UID: ");
  Serial.println(rfidUid);

  sendAttendance(rfidUid);

  mfrc522.PICC_HaltA();
  mfrc522.PCD_StopCrypto1();
  delay(2000);
}

void connectToWiFi() {
  Serial.print("[WiFi] Menghubungkan ke: ");
  Serial.println(ssid);
  WiFi.disconnect(true);
  WiFi.begin(ssid, password);

  int maxAttempts = 20;
  int attempt = 0;
  while (WiFi.status() != WL_CONNECTED && attempt < maxAttempts) {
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
    digitalWrite(LED_RED, LOW);
    for (int i = 0; i < 2; i++) {
      digitalWrite(LED_GREEN, HIGH);
      delay(200);
      digitalWrite(LED_GREEN, LOW);
      delay(200);
    }
  } else {
    Serial.println("\n[WiFi] Gagal terhubung. Akan dicoba ulang 10 detik lagi.");
    digitalWrite(LED_RED, HIGH);
  }
}

void sendAttendance(String uid) {
  WiFiClient client;
  HTTPClient http;
  http.begin(client, serverUrl);

  http.addHeader("Content-Type", "application/json");
  http.addHeader("Accept", "application/json");
  http.addHeader("X-Device-Token", deviceToken);

  String payload = "{\"rfid_uid\":\"" + uid + "\"}";
  
  Serial.println("[HTTP] Mengirim data...");
  int httpResponseCode = http.POST(payload);

  if (httpResponseCode > 0) {
    Serial.print("[HTTP] Respons code: ");
    Serial.println(httpResponseCode);
    String response = http.getString();
    Serial.println(response);

    if (httpResponseCode == 200) {
      digitalWrite(LED_GREEN, HIGH);
      beep(100); delay(100); beep(100);
      delay(1000);
      digitalWrite(LED_GREEN, LOW);
    } else {
      digitalWrite(LED_RED, HIGH);
      beep(1000);
      delay(1000);
      digitalWrite(LED_RED, LOW);
    }
  } else {
    Serial.print("[HTTP] Error pada saat pengiriman: ");
    Serial.println(http.errorToString(httpResponseCode).c_str());
    digitalWrite(LED_RED, HIGH);
    beep(500); delay(200); beep(500);
    delay(1000);
    digitalWrite(LED_RED, LOW);
  }

  http.end();
}

void beep(int duration) {
  digitalWrite(BUZZER, HIGH);
  delay(duration);
  digitalWrite(BUZZER, LOW);
}
