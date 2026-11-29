/**
 * Sistem Presensi IoT ESP32-CAM + RFID MFRC522
 * 
 * Pinout Konfigurasi (ESP32-CAM AI-Thinker):
 * Karena ESP32-CAM memiliki GPIO yang sangat terbatas, kita menggunakan pin SD Card untuk SPI.
 * (JANGAN GUNAKAN SD CARD JIKA MENGGUNAKAN RFID)
 * - MFRC522 SDA (SS) -> GPIO 13
 * - MFRC522 SCK      -> GPIO 14
 * - MFRC522 MOSI     -> GPIO 15
 * - MFRC522 MISO     -> GPIO 2 (Hati-hati: GPIO2 adalah strapping pin, pastikan tidak terpengaruh saat boot)
 * - MFRC522 RST      -> GPIO 12
 * - Flash LED Bawaan -> GPIO 4 (Bisa digunakan sbg indikator/flash)
 */

#include "esp_camera.h"
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <SPI.h>
#include <MFRC522.h>

// --- KONFIGURASI WIFI & SERVER ---
const char* ssid          = "15";
const char* password      = "Kartono@";
const char* serverUrl     = "http://10.242.221.155:8000/api/attendance/scan";
const char* deviceToken   = "TOKEN_DEVICE_ANDA_DI_SINI";
const char* heartbeatUrl  = "http://10.242.221.155:8000/api/devices/online-by-token";

// --- HEARTBEAT ---
unsigned long lastHeartbeat   = 0;
const unsigned long HEARTBEAT_INTERVAL = 60000; // 60 detik

// --- PINOUT KAMERA (AI-THINKER) ---
#define PWDN_GPIO_NUM     32
#define RESET_GPIO_NUM    -1
#define XCLK_GPIO_NUM      0
#define SIOD_GPIO_NUM     26
#define SIOC_GPIO_NUM     27
#define Y9_GPIO_NUM       35
#define Y8_GPIO_NUM       34
#define Y7_GPIO_NUM       39
#define Y6_GPIO_NUM       36
#define Y5_GPIO_NUM       21
#define Y4_GPIO_NUM       19
#define Y3_GPIO_NUM       18
#define Y2_GPIO_NUM        5
#define VSYNC_GPIO_NUM    25
#define HREF_GPIO_NUM     23
#define PCLK_GPIO_NUM     22

// --- PINOUT RFID ---
#define SCK_PIN  14
#define MISO_PIN 2
#define MOSI_PIN 15
#define SS_PIN   13
#define RST_PIN  12

#define FLASH_LED 4

MFRC522 mfrc522(SS_PIN, RST_PIN);
unsigned long lastWifiRetry = 0;
bool wifiConnected = false;

// ── Forward declarations ──────────────────────────────────────────────────────
void connectToWiFi();
void sendDeviceOnline();
void sendAttendanceWithPhoto(String uid, camera_fb_t * fb);
void sendAttendanceNoPhoto(String uid);
void handleAttendanceResponse(int httpCode, String responseBody);
void flashLed(int times, int ms = 100);

// ── Feedback helpers ──────────────────────────────────────────────────────────
void flashLed(int times, int ms) {
  for (int i = 0; i < times; i++) {
    digitalWrite(FLASH_LED, HIGH);
    delay(ms);
    digitalWrite(FLASH_LED, LOW);
    delay(ms);
  }
}

// ── Camera init ───────────────────────────────────────────────────────────────
void initCamera() {
  camera_config_t config;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer   = LEDC_TIMER_0;
  config.pin_d0 = Y2_GPIO_NUM;
  config.pin_d1 = Y3_GPIO_NUM;
  config.pin_d2 = Y4_GPIO_NUM;
  config.pin_d3 = Y5_GPIO_NUM;
  config.pin_d4 = Y6_GPIO_NUM;
  config.pin_d5 = Y7_GPIO_NUM;
  config.pin_d6 = Y8_GPIO_NUM;
  config.pin_d7 = Y9_GPIO_NUM;
  config.pin_xclk     = XCLK_GPIO_NUM;
  config.pin_pclk     = PCLK_GPIO_NUM;
  config.pin_vsync    = VSYNC_GPIO_NUM;
  config.pin_href     = HREF_GPIO_NUM;
  config.pin_sscb_sda = SIOD_GPIO_NUM;
  config.pin_sscb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn     = PWDN_GPIO_NUM;
  config.pin_reset    = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.pixel_format = PIXFORMAT_JPEG;
  
  if (psramFound()) {
    config.frame_size   = FRAMESIZE_VGA;
    config.jpeg_quality = 10;
    config.fb_count     = 2;
  } else {
    config.frame_size   = FRAMESIZE_SVGA;
    config.jpeg_quality = 12;
    config.fb_count     = 1;
  }

  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    Serial.printf("Camera init failed with error 0x%x\n", err);
  }
}

// ── WiFi & heartbeat ──────────────────────────────────────────────────────────
void connectToWiFi() {
  Serial.print("[WiFi] Menghubungkan ke: ");
  Serial.println(ssid);
  WiFi.disconnect(true);
  WiFi.begin(ssid, password);

  int attempt = 0;
  while (WiFi.status() != WL_CONNECTED && attempt < 30) {
    delay(500);
    Serial.print(".");
    attempt++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n[WiFi] Tersambung! IP: " + WiFi.localIP().toString());
    sendDeviceOnline();      // Kirim heartbeat segera setelah konek
  } else {
    Serial.println("\n[WiFi] Gagal terhubung!");
    flashLed(5, 50);         // Cepat 5x = WiFi gagal
  }
}

void sendDeviceOnline() {
  if (WiFi.status() != WL_CONNECTED) return;
  HTTPClient http;
  http.begin(heartbeatUrl);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Token", deviceToken);
  int code = http.POST("{\"status\":\"online\"}");
  Serial.printf("[Heartbeat] POST %s -> %d\n", heartbeatUrl, code);
  http.end();
}

// ── Attendance response handler ───────────────────────────────────────────────
/**
 * Parse response JSON dan berikan feedback LED + Serial yang sesuai.
 * HTTP 200 → status bisa: success / duplicate / warning
 * HTTP 422 → status bisa: face_mismatch
 * HTTP 403 → device inactive
 * HTTP 404 → kartu tidak terdaftar
 */
void handleAttendanceResponse(int httpCode, String body) {
  Serial.printf("[HTTP] Code: %d  Body: %s\n", httpCode, body.c_str());

  if (httpCode <= 0) {
    Serial.println("[HTTP] Koneksi gagal");
    flashLed(4, 150);  // 4x lambat = network error
    return;
  }

  // Parse JSON
  StaticJsonDocument<512> doc;
  DeserializationError err = deserializeJson(doc, body);
  if (err) {
    Serial.println("[JSON] Parse error: " + String(err.c_str()));
    flashLed(3, 200);
    return;
  }

  String status  = doc["status"]  | "";
  String message = doc["message"] | "";
  String student = doc["student"] | "";

  // ── face_mismatch (HTTP 422) ───────────────────────────────────────────────
  if (httpCode == 422 && status == "face_mismatch") {
    Serial.println("[FaceRecog] WAJAH TIDAK COCOK! Siswa: " + student);
    // Flash cepat 6x = wajah tidak cocok
    for (int i = 0; i < 6; i++) {
      digitalWrite(FLASH_LED, HIGH);
      delay(80);
      digitalWrite(FLASH_LED, LOW);
      delay(80);
    }
    // Jeda lalu flash lambat 2x sebagai peringatan final
    delay(300);
    flashLed(2, 300);
    return;
  }

  // ── Sukses ────────────────────────────────────────────────────────────────
  if (httpCode == 200 && status == "success") {
    String type = doc["type"] | "";
    Serial.println("[Absen] Berhasil! " + student + " (" + type + ")");
    flashLed(1, 500);  // 1x lama = sukses
    return;
  }

  // ── Duplikat ──────────────────────────────────────────────────────────────
  if (status == "duplicate") {
    Serial.println("[Absen] Sudah absen: " + message);
    flashLed(2, 200);  // 2x = duplikat
    return;
  }

  // ── Warning ──────────────────────────────────────────────────────────────
  if (status == "warning") {
    Serial.println("[Absen] Warning: " + message);
    flashLed(3, 150);  // 3x = warning
    return;
  }

  // ── Device tidak aktif (403) ──────────────────────────────────────────────
  if (httpCode == 403) {
    Serial.println("[Device] Diblokir: " + message);
    flashLed(5, 100);
    return;
  }

  // ── Kartu tidak terdaftar (404) ───────────────────────────────────────────
  if (httpCode == 404) {
    Serial.println("[Absen] Kartu tidak terdaftar");
    flashLed(3, 300);  // 3x lambat = tidak terdaftar
    return;
  }

  // ── Unknown ───────────────────────────────────────────────────────────────
  Serial.println("[HTTP] Status tidak dikenali: " + status);
  flashLed(4, 100);
}

// ── Attendance senders ────────────────────────────────────────────────────────
void sendAttendanceWithPhoto(String uid, camera_fb_t * fb) {
  HTTPClient http;
  http.begin(serverUrl);
  http.addHeader("X-Device-Token", deviceToken);
  http.setTimeout(15000);

  String boundary = "----PresensiBoundary";
  http.addHeader("Content-Type", "multipart/form-data; boundary=" + boundary);

  String head = "--" + boundary + "\r\n"
              + "Content-Disposition: form-data; name=\"rfid_uid\"\r\n\r\n"
              + uid + "\r\n"
              + "--" + boundary + "\r\n"
              + "Content-Disposition: form-data; name=\"photo\"; filename=\"photo.jpg\"\r\n"
              + "Content-Type: image/jpeg\r\n\r\n";
  String tail = "\r\n--" + boundary + "--\r\n";

  uint32_t totalLength = head.length() + fb->len + tail.length();
  http.addHeader("Content-Length", String(totalLength));

  WiFiClient * client = http.getStreamPtr();
  int res = http.sendRequest("POST", (uint8_t *) NULL, 0);

  if (res > 0) {
    client->print(head);
    client->write(fb->buf, fb->len);
    client->print(tail);
    String response = http.getString();
    handleAttendanceResponse(res, response);
  } else {
    Serial.printf("[HTTP] Gagal kirim: %s\n", HTTPClient::errorToString(res).c_str());
    flashLed(4, 150);
  }
  http.end();
}

void sendAttendanceNoPhoto(String uid) {
  HTTPClient http;
  http.begin(serverUrl);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Token", deviceToken);
  http.setTimeout(10000);

  String payload = "{\"rfid_uid\":\"" + uid + "\"}";
  int res = http.POST(payload);
  if (res > 0) {
    handleAttendanceResponse(res, http.getString());
  } else {
    Serial.printf("[HTTP] Gagal kirim no-photo: %s\n", HTTPClient::errorToString(res).c_str());
    flashLed(4, 150);
  }
  http.end();
}

// ── Setup & Loop ──────────────────────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  pinMode(FLASH_LED, OUTPUT);
  digitalWrite(FLASH_LED, LOW);

  initCamera();

  SPI.begin(SCK_PIN, MISO_PIN, MOSI_PIN, SS_PIN);
  mfrc522.PCD_Init();

  connectToWiFi();
}

void loop() {
  // ── Reconnect WiFi ────────────────────────────────────────────────────────
  if (WiFi.status() != WL_CONNECTED) {
    wifiConnected = false;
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

  // ── Heartbeat berkala ─────────────────────────────────────────────────────
  unsigned long now = millis();
  if (now - lastHeartbeat > HEARTBEAT_INTERVAL) {
    lastHeartbeat = now;
    sendDeviceOnline();
  }

  // ── Scan RFID ─────────────────────────────────────────────────────────────
  if (!mfrc522.PICC_IsNewCardPresent() || !mfrc522.PICC_ReadCardSerial()) {
    return;
  }

  String rfidUid = "";
  for (byte i = 0; i < mfrc522.uid.size; i++) {
    rfidUid += String(mfrc522.uid.uidByte[i] < 0x10 ? "0" : "");
    rfidUid += String(mfrc522.uid.uidByte[i], HEX);
  }
  rfidUid.toUpperCase();
  Serial.println("[RFID] Kartu terdeteksi! UID: " + rfidUid);

  // ── Ambil Foto ────────────────────────────────────────────────────────────
  camera_fb_t * fb = NULL;
  digitalWrite(FLASH_LED, HIGH);
  delay(200);  // Tunggu cahaya stabil
  fb = esp_camera_fb_get();
  digitalWrite(FLASH_LED, LOW);

  if (!fb) {
    Serial.println("[Camera] Capture gagal, kirim tanpa foto");
    sendAttendanceNoPhoto(rfidUid);
  } else {
    sendAttendanceWithPhoto(rfidUid, fb);
    esp_camera_fb_return(fb);
  }

  mfrc522.PICC_HaltA();
  mfrc522.PCD_StopCrypto1();
  delay(2000);  // Anti-debounce: tunggu 2 detik sebelum scan berikutnya
}
