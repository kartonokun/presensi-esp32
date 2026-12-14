/**
 * Sistem Presensi IoT ESP32 RFID, LED, Buzzer & LCD I2C
 *
 * ============================================================================
 * PANDUAN PIN WIRING (ESP32 DevKit V1 / WROOM-32)
 * ============================================================================
 * 1. RFID MFRC522 (SPI):
 *    - 3.3V      -> 3V3 (WAJIB 3.3V! Jangan ke VIN/5V)
 *    - GND       -> GND
 *    - SDA (SS)  -> GPIO 5  (D5)
 *    - SCK       -> GPIO 18 (D18)
 *    - MOSI      -> GPIO 23 (D23)
 *    - MISO      -> GPIO 19 (D19)
 *    - RST       -> GPIO 17 (TX2)
 *    - IRQ       -> Kosongkan
 *
 * 2. LCD 16x2 I2C (Alamat 0x27):
 *    - VCC       -> VIN (5V) atau 3V3
 *    - GND       -> GND
 *    - SDA       -> GPIO 21 (D21)
 *    - SCL       -> GPIO 22 (D22)
 *
 * 3. LED & Buzzer:
 *    - LED Hijau (+) -> GPIO 2  (D2)  via Resistor 220 Ohm -> GND
 *    - LED Merah (+) -> GPIO 4  (D4)  via Resistor 220 Ohm -> GND
 *    - Buzzer (+)    -> GPIO 15 (D15), Buzzer (-) -> GND
 * ============================================================================
 */

#include <HTTPClient.h>
#include <LiquidCrystal_I2C.h>
#include <MFRC522.h>
#include <SPI.h>
#include <WebSocketsClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <Wire.h>

// --- KONFIGURASI WIFI & SERVER ---
const char *ssid = "15";
const char *password = "Kartono@";
const char *serverUrl = "https://presensi-smkn3pdg.kartono.my.id/api/attendance/scan";
const char *deviceToken = "fhpKlAB9uuUQeOreL4PPChk38oE7dh6q";

// --- DEVICE STATUS URLS ---
const char *deviceOnlineUrl =
    "https://presensi-smkn3pdg.kartono.my.id/api/devices/online-by-token";
const char *deviceOfflineUrl =
    "https://presensi-smkn3pdg.kartono.my.id/api/devices/offline-by-token";

// --- WEBSOCKET CONFIG ---
const char *websocketServer = "presensi-smkn3pdg.kartono.my.id";

bool beginHttpRequest(HTTPClient &http, WiFiClientSecure &secureClient,
                      const char *url) {
  if (strncmp(url, "https://", 8) == 0) {
    secureClient.setInsecure();
    return http.begin(secureClient, url);
  }
  return http.begin(url);
}
const int websocketPort = 8080;
const char *websocketPath =
    "/app/a7f3c8e2b9d1f4a6c5e7b2d8f1a3c6e9?protocol=7"; // Pusher-compatible
                                                        // Reverb path
WebSocketsClient webSocket;

// --- TIMING CONSTANTS ---
const unsigned long WIFI_RETRY_INTERVAL = 10000;  // 10 seconds
const unsigned long WS_RECONNECT_INTERVAL = 5000; // 5 seconds
const unsigned long FEEDBACK_DELAY = 1350;        // LED/Buzzer feedback timing
const unsigned long RFID_DEBOUNCE = 2000;         // RFID scan debounce

// --- HARDWARE PINS ---
const int SS_PIN = 5;
const int RST_PIN = 17;
const int LED_GREEN = 2;
const int LED_RED = 4;
const int BUZZER = 15;

MFRC522 mfrc522(SS_PIN, RST_PIN);
LiquidCrystal_I2C lcd(0x27, 16, 2);

String currentLine1 = "";
String currentLine2 = "";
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

void sendDeviceOnline() {
  WiFiClientSecure secureClient;
  HTTPClient http;
  beginHttpRequest(http, secureClient, deviceOnlineUrl);
  http.setTimeout(5000); // 5 second timeout
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Token", deviceToken);

  Serial.println("[Device] Marking device online...");

  int httpResponseCode = http.POST("{}");
  if (httpResponseCode > 0) {
    Serial.print("[Device] Marked online - Response: ");
    Serial.println(http.getString());
  } else {
    Serial.print("[Device] Failed to mark online: ");
    Serial.println(http.errorToString(httpResponseCode));
  }
  http.end();
}

void sendDeviceOffline() {
  WiFiClientSecure secureClient;
  HTTPClient http;
  beginHttpRequest(http, secureClient, deviceOfflineUrl);
  http.setTimeout(5000); // 5 second timeout
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Token", deviceToken);

  Serial.println("[Device] Marking device offline...");

  int httpResponseCode = http.POST("{}");
  if (httpResponseCode > 0) {
    Serial.print("[Device] Marked offline - Response: ");
    Serial.println(http.getString());
  } else {
    Serial.print("[Device] Failed to mark offline: ");
    Serial.println(http.errorToString(httpResponseCode));
  }
  http.end();
}

void webSocketEvent(WStype_t type, uint8_t *payload, size_t length) {
  switch (type) {
  case WStype_DISCONNECTED:
    Serial.println("[WebSocket] Disconnected - kanal real-time saja");
    updateLcd("WebSocket OFF", "Reconnecting...");
    break;

  case WStype_CONNECTED:
    Serial.println("[WebSocket] Connected!");
    updateLcd("WebSocket OK!", "Device Online");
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

void setup() {
  Serial.begin(115200);
  SPI.begin();
  mfrc522.PCD_Init();

  pinMode(LED_GREEN, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  pinMode(BUZZER, OUTPUT);

  digitalWrite(LED_GREEN, LOW);
  digitalWrite(LED_RED, LOW);
  digitalWrite(BUZZER, LOW);

  lcd.init();
  lcd.backlight();
  updateLcd("Presensi IoT", "Booting...");

  webSocket.begin(websocketServer, websocketPort, websocketPath);
  webSocket.onEvent(webSocketEvent);
  webSocket.setReconnectInterval(5000);

  connectToWiFi();
}

void loop() {
  handleWiFiConnection();
  if (WiFi.status() != WL_CONNECTED) {
    return;
  }

  // Handle HTTP Heartbeat (set to 60 seconds)
  static unsigned long lastHeartbeat = 0;
  if (millis() - lastHeartbeat > 60000) {
    lastHeartbeat = millis();
    sendDeviceOnline();
  }

  webSocket.loop();
  updateLcd("Silakan Tap", "Kartu RFID");
  handleRFIDScan();
}

void handleWiFiConnection() {
  if (WiFi.status() != WL_CONNECTED) {
    if (wifiConnected) {
      wifiConnected = false;
      digitalWrite(LED_RED, HIGH);
      updateLcd("WiFi Offline!", "Mencari WiFi...");
    }

    if (millis() - lastWifiRetry > WIFI_RETRY_INTERVAL) {
      lastWifiRetry = millis();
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
}

void handleRFIDScan() {
  if (!mfrc522.PICC_IsNewCardPresent() || !mfrc522.PICC_ReadCardSerial()) {
    return;
  }

  String rfidUid = getRFIDUid();
  Serial.println("====================================");
  Serial.print("Kartu RFID terdeteksi! UID: ");
  Serial.println(rfidUid);

  updateLcd("Membaca Kartu...", rfidUid);
  sendAttendance(rfidUid);

  mfrc522.PICC_HaltA();
  mfrc522.PCD_StopCrypto1();
  delay(RFID_DEBOUNCE);
}

String getRFIDUid() {
  String uid = "";
  for (byte i = 0; i < mfrc522.uid.size; i++) {
    uid += String(mfrc522.uid.uidByte[i] < 0x10 ? "0" : "");
    uid += String(mfrc522.uid.uidByte[i], HEX);
  }
  uid.toUpperCase();
  return uid;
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
    digitalWrite(LED_RED, HIGH);
    delay(250);
    digitalWrite(LED_RED, LOW);
    delay(250);
    Serial.print(".");
    attempt++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    wifiConnected = true;
    Serial.println("\n[WiFi] Tersambung!");
    Serial.print("[WiFi] IP Address: ");
    Serial.println(WiFi.localIP());
    updateLcd("WiFi Tersambung!", WiFi.localIP().toString());
    digitalWrite(LED_RED, LOW);
    for (int i = 0; i < 2; i++) {
      digitalWrite(LED_GREEN, HIGH);
      delay(200);
      digitalWrite(LED_GREEN, LOW);
      delay(200);
    }
    // Langsung kirim heartbeat online setelah WiFi terhubung
    sendDeviceOnline();
  } else {
    wifiConnected = false;
    Serial.println(
        "\n[WiFi] Gagal terhubung. Akan dicoba ulang 10 detik lagi.");
    updateLcd("WiFi Gagal!", "Sistem Offline");
    digitalWrite(LED_RED, HIGH);
  }
}

void sendAttendance(String uid) {
  WiFiClientSecure secureClient;
  HTTPClient http;
  beginHttpRequest(http, secureClient, serverUrl);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Token", deviceToken);

  String payload = "{\"rfid_uid\":\"" + uid + "\"}";
  Serial.println("Mengirim data ke server...");
  updateLcd("Mengirim Data...", uid);

  int httpResponseCode = http.POST(payload);
  if (httpResponseCode > 0) {
    handleAttendanceResponse(http.getString(), httpResponseCode);
  } else {
    Serial.print("Error saat mengirim POST: ");
    Serial.println(http.errorToString(httpResponseCode).c_str());
    updateLcd("ERROR NET!", "Gagal Server");
    triggerErrorFeedback();
  }
  http.end();
}

void handleAttendanceResponse(String response, int code) {
  Serial.print("HTTP Response Code: ");
  Serial.println(code);
  Serial.print("Response: ");
  Serial.println(response);

  if (code == 200) {
    // Extract status from response (success, duplicate, warning)
    String status = extractJsonValue(response, "\"status\":\"");
    String message = extractJsonValue(response, "\"message\":\"");
    String studentName = extractJsonValue(response, "\"student\":\"");

    if (studentName.length() == 0)
      studentName = "Murid";

    if (status == "success") {
      // Normal successful attendance
      String type = extractJsonValue(response, "\"type\":\"");
      String displayMsg = (type == "in") ? "MASUK OK" : "PULANG OK";
      updateLcd(studentName, displayMsg);
      triggerSuccessFeedback();
    } else if (status == "duplicate") {
      // Already checked in/out today with same type
      updateLcd(studentName, message.length() > 0 ? message : "SUDAH PRESENSI");
      triggerWarningFeedback(); // Different beep pattern
    } else if (status == "warning") {
      // Warning: belum masuk hari ini
      updateLcd(studentName, message.length() > 0 ? message : "BELUM MASUK");
      triggerWarningFeedback(); // Different beep pattern
    } else {
      // Fallback: respons HTTP 200 tanpa status valid dianggap gagal/error
      String errMsg =
          message.length() > 0 ? mapErrorMessage(message) : "Resp Tdk Valid";
      updateLcd("PRESENSI GAGAL!", errMsg);
      triggerErrorFeedback();
    }
  } else {
    String errorMsg = extractJsonValue(response, "\"message\":\"");
    String displayMsg = mapErrorMessage(errorMsg);
    updateLcd("PRESENSI GAGAL!", displayMsg);
    triggerErrorFeedback();
  }
}

String extractJsonValue(String json, String key) {
  int idx = json.indexOf(key);
  if (idx == -1)
    return "";

  int start = idx + key.length();
  int end = json.indexOf("\"", start);
  if (end == -1)
    return "";

  return json.substring(start, end);
}

String mapErrorMessage(String msg) {
  // Device-related errors
  if (msg.indexOf("Device not found") != -1 ||
      msg.indexOf("Device tidak ditemukan") != -1)
    return "Device Error";
  if (msg.indexOf("Device token") != -1)
    return "Token Error";

  // Student-related errors
  if (msg.indexOf("tidak terdaftar") != -1)
    return "Tdk Terdaftar";

  // Generic errors
  if (msg.indexOf("token") != -1)
    return "Token Invalid";
  if (msg.indexOf("tidak aktif") != -1)
    return "Device Off";

  // Truncate if too long
  if (msg.length() > 16)
    return msg.substring(0, 16);

  // Default fallback
  return msg.length() > 0 ? msg : "Error Server";
}

void triggerSuccessFeedback() {
  Serial.println("Hasil: ABSENSI SUKSES!");
  digitalWrite(LED_GREEN, HIGH);

  digitalWrite(BUZZER, HIGH);
  delay(150);
  digitalWrite(BUZZER, LOW);

  delay(1350);
  digitalWrite(LED_GREEN, LOW);
}

void triggerErrorFeedback() {
  Serial.println("Hasil: ABSENSI GAGAL / ERROR!");
  digitalWrite(LED_RED, HIGH);

  for (int i = 0; i < 3; i++) {
    digitalWrite(BUZZER, HIGH);
    delay(80);
    digitalWrite(BUZZER, LOW);
    delay(60);
  }

  delay(1080);
  digitalWrite(LED_RED, LOW);
}

void triggerWarningFeedback() {
  // Pattern untuk duplicate/warning - 2 beep pendek dengan LED kuning
  Serial.println("Hasil: SUDAH ABSEN / WARNING!");

  // Turn on yellow light (bisa juga kombinasi GREEN + RED = YELLOW di beberapa
  // hardware)
  digitalWrite(LED_RED, HIGH);
  digitalWrite(LED_GREEN, HIGH);

  // 2 beep pendek
  for (int i = 0; i < 2; i++) {
    digitalWrite(BUZZER, HIGH);
    delay(100);
    digitalWrite(BUZZER, LOW);
    delay(100);
  }

  delay(500);
  digitalWrite(LED_RED, LOW);
  digitalWrite(LED_GREEN, LOW);
}
