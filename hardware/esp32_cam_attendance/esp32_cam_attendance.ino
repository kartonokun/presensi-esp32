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
#include <WebSocketsClient.h>
#include <SPI.h>
#include <MFRC522.h>

// --- KONFIGURASI WIFI & SERVER ---
const char* ssid = "15";
const char* password = "Kartono@";
const char* serverUrl = "http://10.114.157.155:8000/api/attendance/scan";
const char* deviceToken = "TOKEN_DEVICE_ANDA_DI_SINI"; 

// --- WEBSOCKET CONFIG ---
const char* websocketServer = "10.114.157.155"; // IP server (tanpa http://)
const int websocketPort = 8080; // Port Reverb WebSocket
const char* websocketPath = "/app/a7f3c8e2b9d1f4a6c5e7b2d8f1a3c6e9?protocol=7"; // Pusher-compatible Reverb path
WebSocketsClient webSocket; 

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
      digitalWrite(FLASH_LED, HIGH);
      delay(200);
      digitalWrite(FLASH_LED, LOW);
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

void initCamera() {
  camera_config_t config;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer = LEDC_TIMER_0;
  config.pin_d0 = Y2_GPIO_NUM;
  config.pin_d1 = Y3_GPIO_NUM;
  config.pin_d2 = Y4_GPIO_NUM;
  config.pin_d3 = Y5_GPIO_NUM;
  config.pin_d4 = Y6_GPIO_NUM;
  config.pin_d5 = Y7_GPIO_NUM;
  config.pin_d6 = Y8_GPIO_NUM;
  config.pin_d7 = Y9_GPIO_NUM;
  config.pin_xclk = XCLK_GPIO_NUM;
  config.pin_pclk = PCLK_GPIO_NUM;
  config.pin_vsync = VSYNC_GPIO_NUM;
  config.pin_href = HREF_GPIO_NUM;
  config.pin_sscb_sda = SIOD_GPIO_NUM;
  config.pin_sscb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn = PWDN_GPIO_NUM;
  config.pin_reset = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.pixel_format = PIXFORMAT_JPEG;
  
  if(psramFound()){
    config.frame_size = FRAMESIZE_VGA;
    config.jpeg_quality = 10;
    config.fb_count = 2;
  } else {
    config.frame_size = FRAMESIZE_SVGA;
    config.jpeg_quality = 12;
    config.fb_count = 1;
  }

  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    Serial.printf("Camera init failed with error 0x%x", err);
    return;
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(FLASH_LED, OUTPUT);
  digitalWrite(FLASH_LED, LOW);

  // Inisialisasi Kamera
  initCamera();

  // Inisialisasi SPI kustom
  SPI.begin(SCK_PIN, MISO_PIN, MOSI_PIN, SS_PIN);
  mfrc522.PCD_Init();
  
  // Inisialisasi WebSocket
  webSocket.begin(websocketServer, websocketPort, websocketPath);
  webSocket.onEvent(webSocketEvent);
  webSocket.setReconnectInterval(5000); // Reconnect setiap 5 detik jika terputus
  
  connectToWiFi();
}

void loop() {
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

  // Handle WebSocket connection
  webSocket.loop();

  if (!mfrc522.PICC_IsNewCardPresent() || !mfrc522.PICC_ReadCardSerial()) {
    return;
  }

  String rfidUid = "";
  for (byte i = 0; i < mfrc522.uid.size; i++) {
    rfidUid += String(mfrc522.uid.uidByte[i] < 0x10 ? "0" : "");
    rfidUid += String(mfrc522.uid.uidByte[i], HEX);
  }
  rfidUid.toUpperCase();
  
  Serial.println("Kartu RFID terdeteksi! UID: " + rfidUid);

  // Ambil Foto
  camera_fb_t * fb = null;
  digitalWrite(FLASH_LED, HIGH);
  delay(200); // Tunggu cahaya stabil
  fb = esp_camera_fb_get();
  digitalWrite(FLASH_LED, LOW);

  if(!fb) {
    Serial.println("Camera capture failed");
    // Tetap kirim absen walaupun gagal foto
    sendAttendanceNoPhoto(rfidUid);
  } else {
    sendAttendanceWithPhoto(rfidUid, fb);
    esp_camera_fb_return(fb);
  }

  mfrc522.PICC_HaltA();
  mfrc522.PCD_StopCrypto1();
  delay(2000);
}

void connectToWiFi() {
  Serial.print("[WiFi] Menghubungkan ke: ");
  Serial.println(ssid);
  WiFi.disconnect(true);
  WiFi.begin(ssid, password);

  int attempt = 0;
  while (WiFi.status() != WL_CONNECTED && attempt < 20) {
    delay(500);
    Serial.print(".");
    attempt++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n[WiFi] Tersambung!");
  }
}

void sendAttendanceWithPhoto(String uid, camera_fb_t * fb) {
  HTTPClient http;
  http.begin(serverUrl);
  http.addHeader("X-Device-Token", deviceToken);

  String boundary = "----PresensiBoundary";
  http.addHeader("Content-Type", "multipart/form-data; boundary=" + boundary);

  String head = "--" + boundary + "\r\n"
              + "Content-Disposition: form-data; name=\"rfid_uid\"\r\n\r\n"
              + uid + "\r\n"
              + "--" + boundary + "\r\n"
              + "Content-Disposition: form-data; name=\"photo\"; filename=\"photo.jpg\"\r\n"
              + "Content-Type: image/jpeg\r\n\r\n";
  String tail = "\r\n--" + boundary + "--\r\n";

  uint32_t extraLength = head.length() + tail.length();
  uint32_t totalLength = fb->len + extraLength;

  WiFiClient * client = http.getStreamPtr();
  http.addHeader("Content-Length", String(totalLength));
  int res = http.sendRequest("POST", (uint8_t *) NULL, 0);

  if(res > 0) {
    client->print(head);
    client->write(fb->buf, fb->len);
    client->print(tail);

    String response = http.getString();
    Serial.println("Response: " + response);
  } else {
    Serial.print("Error sending POST: ");
    Serial.println(http.errorToString(res));
  }
  http.end();
}

void sendAttendanceNoPhoto(String uid) {
  HTTPClient http;
  http.begin(serverUrl);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Token", deviceToken);
  
  String payload = "{\"rfid_uid\":\"" + uid + "\"}";
  int res = http.POST(payload);
  if(res > 0) {
    Serial.println("Response: " + http.getString());
  }
  http.end();
}
