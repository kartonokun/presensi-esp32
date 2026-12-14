/**
 * Sistem Presensi IoT NodeMCU ESP8266 + RFID MFRC522 & LCD I2C
 * 
 * Pinout Konfigurasi (NodeMCU ESP8266):
 * - MFRC522 RFID SDA (SS)-> D8 (GPIO 15)
 * - MFRC522 RFID SCK     -> D5 (GPIO 14)
 * - MFRC522 RFID MOSI    -> D7 (GPIO 13)
 * - MFRC522 RFID MISO    -> D6 (GPIO 12)
 * - MFRC522 RFID RST     -> D3 (GPIO 0)
 * - LED Hijau (Sukses)   -> D0 (GPIO 16) (Dipindah dari D1)
 * - LED Merah (Gagal)    -> Ditiadakan (diganti info visual layar LCD & Buzzer)
 * - Buzzer               -> D4 (GPIO 2)
 * - LCD I2C SDA          -> D2 (GPIO 4)
 * - LCD I2C SCL          -> D1 (GPIO 5)
 */

#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WebSocketsClient.h>
#include <SPI.h>
#include <MFRC522.h>
#include <WiFiClient.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
// Jika menggunakan backpack Adafruit, hilangkan komentar baris berikut dan komentari LiquidCrystal_I2C:
// #include <Adafruit_LiquidCrystal.h>

// --- KONFIGURASI WIFI & SERVER ---
const char* ssid = "15";
const char* password = "Kartono@";

// Ganti IP dengan IP lokal laptop/server (bukan 0.0.0.0 atau localhost)
const char* serverUrl = "http://10.114.157.155:8000/api/attendance/scan";
const char* deviceToken = "TOKEN_DEVICE_ANDA_DI_SINI"; // Masukkan token device dari DB

// --- WEBSOCKET CONFIG ---
const char* websocketServer = "10.114.157.155"; // IP server (tanpa http://)
const int websocketPort = 8080; // Port Reverb WebSocket
const char* websocketPath = "/app/a7f3c8e2b9d1f4a6c5e7b2d8f1a3c6e9?protocol=7&client=cpp&version=1.0"; // Channel & auth
WebSocketsClient webSocket;

// --- PINOUT HARDWARE ---
#define SS_PIN    15 // D8
#define RST_PIN   0  // D3
#define LED_GREEN 16 // D0 (Dipindah dari D1)
#define BUZZER    2  // D4

MFRC522 mfrc522(SS_PIN, RST_PIN);

// Set alamat I2C LCD: 0x27 untuk PCF8574 standar, 0x20 untuk Adafruit Backpack
LiquidCrystal_I2C lcd(0x27, 16, 2);
// Adafruit_LiquidCrystal lcd(0x20); // Gunakan ini untuk Adafruit

// Status penyangga layar untuk menghindari flicker (anti-flicker)
String currentLine1 = "";
String currentLine2 = "";

unsigned long lastWifiRetry = 0;
bool wifiConnected = false;

void webSocketEvent(WStype_t type, uint8_t * payload, size_t length) {
  switch(type) {
    case WStype_DISCONNECTED:
      Serial.println("[WebSocket] Disconnected");
      break;
      
    case WStype_CONNECTED:
      Serial.println("[WebSocket] Connected to Reverb!");
      Serial.print("[WebSocket] Payload: ");
      Serial.write(payload, length);
      Serial.println();
      digitalWrite(LED_GREEN, HIGH);
      delay(200);
      digitalWrite(LED_GREEN, LOW);
      break;
      
    case WStype_TEXT:
      Serial.print("[WebSocket] Message: ");
      Serial.write(payload, length);
      Serial.println();
      break;
      
    case WStype_ERROR:
      Serial.println("[WebSocket] Error!");
      break;
  }
}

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
  delay(4);

  pinMode(LED_GREEN, OUTPUT);
  pinMode(BUZZER, OUTPUT);

  // Pastikan output mati pada awalnya
  digitalWrite(LED_GREEN, LOW);
  digitalWrite(BUZZER, LOW);

  // Inisialisasi LCD
  lcd.init(); // Gunakan lcd.begin(16, 2) untuk Adafruit_LiquidCrystal
  lcd.backlight();
  updateLcd("Presensi IoT", "Booting...");

  // Inisialisasi WebSocket
  webSocket.begin(websocketServer, websocketPort, websocketPath);
  webSocket.onEvent(webSocketEvent);
  webSocket.setReconnectInterval(5000); // Reconnect setiap 5 detik jika terputus

  connectToWiFi();
}

void loop() {
  // Non-blocking WiFi reconnect
  if (WiFi.status() != WL_CONNECTED) {
    wifiConnected = false;
    updateLcd("WiFi Offline!", "Mencari WiFi...");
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
  }

  // Handle WebSocket connection
  webSocket.loop();

  updateLcd("Silakan Tap", "Kartu RFID");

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
  
  updateLcd("Membaca Kartu...", rfidUid);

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
    updateLcd("Hubungkan WiFi...", String(attempt) + "/20");
    delay(500);
    Serial.print(".");
    attempt++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n[WiFi] Tersambung!");
    Serial.print("[WiFi] IP Address: ");
    Serial.println(WiFi.localIP());
    updateLcd("WiFi Tersambung!", WiFi.localIP().toString());
    for (int i = 0; i < 2; i++) {
      digitalWrite(LED_GREEN, HIGH);
      delay(200);
      digitalWrite(LED_GREEN, LOW);
      delay(200);
    }
  } else {
    Serial.println("\n[WiFi] Gagal terhubung. Akan dicoba ulang 10 detik lagi.");
    updateLcd("WiFi Gagal!", "Sistem Offline");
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
  updateLcd("Mengirim Data...", uid);
  int httpResponseCode = http.POST(payload);

  if (httpResponseCode > 0) {
    Serial.print("[HTTP] Respons code: ");
    Serial.println(httpResponseCode);
    String response = http.getString();
    Serial.println(response);

    if (httpResponseCode == 200) {
      // Parsing sederhana nama siswa dari JSON response
      String studentName = "Murid";
      int nameIdx = response.indexOf("\"student\":\"");
      if (nameIdx != -1) {
        int start = nameIdx + 11;
        int end = response.indexOf("\"", start);
        if (end != -1) {
          studentName = response.substring(start, end);
        }
      }
      updateLcd(studentName, "PRESENSI SUKSES");
      digitalWrite(LED_GREEN, HIGH);
      beep(100); delay(100); beep(100);
      delay(1000);
      digitalWrite(LED_GREEN, LOW);
    } else {
      String errorMsg = "Presensi Gagal";
      int msgIdx = response.indexOf("\"message\":\"");
      if (msgIdx != -1) {
        int start = msgIdx + 11;
        int end = response.indexOf("\"", start);
        if (end != -1) {
          errorMsg = response.substring(start, end);
        }
      }
      updateLcd("PRESENSI GAGAL!", errorMsg);
      beep(1000);
      delay(1000);
    }
  } else {
    Serial.print("[HTTP] Error pada saat pengiriman: ");
    Serial.println(http.errorToString(httpResponseCode).c_str());
    updateLcd("ERROR NET!", "Gagal Server");
    beep(500); delay(200); beep(500);
    delay(1000);
  }

  http.end();
}

void beep(int duration) {
  digitalWrite(BUZZER, HIGH);
  delay(duration);
  digitalWrite(BUZZER, LOW);
}
