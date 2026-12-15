/**
 * Sistem Presensi IoT ESP32-CAM (AI-Thinker) + RFID MFRC522 + LCD 16x2 I2C
 * + Active Buzzer & LED Indikator
 *
 * ============================================================================
 * PANDUAN PIN WIRING LENGKAP (KHUSUS ESP32-CAM AI-THINKER)
 * ============================================================================
 * Karena sebagian besar GPIO ESP32-CAM dipakai Kamera & PSRAM, jalur SPI RFID
 * menggunakan pin slot MicroSD. JANGAN pasang MicroSD saat menggunakan RFID!
 *
 * 1. Wiring Modul RFID MFRC522 -> ESP32-CAM:
 *    - MFRC522 3.3V      -> 3.3V (WAJIB 3.3V! Jangan sambung ke 5V, bisa rusak)
 *    - MFRC522 GND       -> GND
 *    - MFRC522 SDA (SS)  -> GPIO 13
 *    - MFRC522 SCK       -> GPIO 14
 *    - MFRC522 MOSI      -> GPIO 15
 *    - MFRC522 MISO      -> GPIO 2   (Strapping pin! Jika gagal boot, cek
 * wiring)
 *    - MFRC522 RST       -> 3.3V     (JANGAN ke GPIO 12! Pakai Soft Reset SPI
 *                                     agar GPIO 12 kosong & tidak gagal boot)
 *    - MFRC522 IRQ       -> Tidak dihubungkan (kosongkan)
 *
 * 2. Wiring LCD 16x2 I2C (PCF8574, alamat 0x27) -> ESP32-CAM:
 *    - LCD VCC           -> 5V  (paralel dengan catu daya 5V)
 *    - LCD GND           -> GND
 *    - LCD SDA           -> GPIO 3 (U0R / RX)
 *    - LCD SCL           -> GPIO 1 (U0T / TX)
 *    * PENTING: Lepas kabel LCD SDA/SCL (GPIO 3 & GPIO 1) saat upload via FTDI!
 *
 * 3. Wiring Buzzer & LED Indikator (terpisah pin):
 *    - Active Buzzer (+) -> GPIO 12 (Buzzer (-) wajib ke GND agar boot aman)
 *    - LED Indikator (+) -> GPIO 4 -> Resistor 220 Ohm -> LED (+) -> GND
 *    * Catatan: Flash LED putih bawaan di board tersambung permanen ke GPIO 4
 *      di PCB, sehingga ikut berkedip saat LED indikator menyala. Flash tidak
 *      dinyalakan saat kamera memotret.
 *
 * 4. Catu Daya (Power Supply) ESP32-CAM:
 *    - Adaptor / PSU 5V  -> Pin 5V (minimal 2A agar kamera, LCD & WiFi stabil)
 *    - Adaptor GND       -> Pin GND
 *
 * 5. Wiring Upload Program via USB-to-TTL (FTDI) / ESP32-CAM-MB:
 *    - FTDI 5V           -> 5V
 *    - FTDI GND          -> GND
 *    - FTDI TX           -> U0R (GPIO 3 / RX)
 *    - FTDI RX           -> U0T (GPIO 1 / TX)
 *    - Mode Flash/Upload : Hubungkan GPIO 0 ke GND sebelum tekan Reset/colok
 * USB.
 *    - Mode Normal/Run   : Lepas jumper GPIO 0 <-> GND, pasang LCD, lalu Reset.
 *
 * 6. Catatan Penting Boot / Upload (Strapping Pins):
 *    - GPIO 2 (MISO) & GPIO 12 (RST) adalah strapping pin saat boot.
 *    - Jika gagal upload atau gagal boot (brownout/flash error), lepas
 * sementara kabel GPIO 2 & GPIO 12 (atau cabut VCC RFID) saat upload, lalu
 * pasang lagi.
 *
 * 7. Pola Indikator Buzzer + LED (GPIO 4) & Tampilan LCD 16x2:
 *    - 1x panjang (500ms)    : Absen berhasil (LCD: nama siswa & Masuk/Pulang)
 *    - 2x pendek             : Sudah absen / duplikat
 *    - 6x cepat + 2x lambat  : Wajah tidak cocok (face_mismatch)
 *    - 3x pendek             : Warning (belum absen masuk)
 *    - 3x lambat             : Kartu RFID tidak terdaftar
 *    - 4x lambat             : Error koneksi / HTTP gagal
 *    - 5x cepat              : Gagal terhubung WiFi
 * ============================================================================
 */

#include "esp_camera.h"
#include "esp_http_server.h"
#include <HTTPClient.h>
#include <LiquidCrystal_I2C.h>
#include <MFRC522.h>
#include <SPI.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <Wire.h>

// Set 1 untuk aktifkan LCD I2C di GPIO 3 (SDA) & GPIO 1 (SCL) (Serial
// dimatikan) Set 0 untuk testing/debugging lewat Serial Monitor 115200 baud
// (LCD dimatikan)
#define USE_LCD_I2C 1

#if USE_LCD_I2C
#define LOG_PRINT(x)
#define LOG_PRINTLN(x)
#define LOG_PRINTF(...)
#else
#define LOG_PRINT(x) Serial.print(x)
#define LOG_PRINTLN(x) Serial.println(x)
#define LOG_PRINTF(...) Serial.printf(__VA_ARGS__)
#endif

// --- KONFIGURASI WIFI & SERVER ---
const char *ssid = "15";
const char *password = "Kartono@";
const char *serverUrl =
    "https://presensi-smkn3pdg.kartono.my.id/api/attendance/scan";
const char *deviceToken = "DONwlOgrT8ILI1gI168Uc5YCqrdjiHWi";
const char *heartbeatUrl =
    "https://presensi-smkn3pdg.kartono.my.id/api/devices/online-by-token";

bool beginHttpRequest(HTTPClient &http, WiFiClientSecure &secureClient,
                      const char *url) {
  if (strncmp(url, "https://", 8) == 0) {
    secureClient.setInsecure();
    return http.begin(secureClient, url);
  }
  return http.begin(url);
}

// --- HEARTBEAT ---
unsigned long lastHeartbeat = 0;
const unsigned long HEARTBEAT_INTERVAL = 60000; // 60 detik saat online
const unsigned long HEARTBEAT_RETRY_INTERVAL =
    10000; // 10 detik saat server terputus
bool serverOnline = false;
uint8_t heartbeatFailCount = 0;

// --- PINOUT KAMERA (AI-THINKER) ---
#define PWDN_GPIO_NUM 32
#define RESET_GPIO_NUM -1
#define XCLK_GPIO_NUM 0
#define SIOD_GPIO_NUM 26
#define SIOC_GPIO_NUM 27
#define Y9_GPIO_NUM 35
#define Y8_GPIO_NUM 34
#define Y7_GPIO_NUM 39
#define Y6_GPIO_NUM 36
#define Y5_GPIO_NUM 21
#define Y4_GPIO_NUM 19
#define Y3_GPIO_NUM 18
#define Y2_GPIO_NUM 5
#define VSYNC_GPIO_NUM 25
#define HREF_GPIO_NUM 23
#define PCLK_GPIO_NUM 22

// --- PINOUT RFID ---
#define SCK_PIN 14
#define MISO_PIN 2
#define MOSI_PIN 15
#define SS_PIN 13
// Gunakan UINT8_MAX (255 = Soft Reset SPI) agar GPIO 12 tidak perlu dipakai.
// GPIO 12 adalah strapping pin MTDI; jika tertarik HIGH oleh modul MFRC522 saat
// boot, tegangan flash turun ke 1.8V dan ESP32-CAM gagal boot.
#define RST_PIN UINT8_MAX

// --- PINOUT INDIKATOR LED (GPIO 4) & BUZZER (GPIO 12) ---
#define INDICATOR_PIN 4
#define BUZZER_PIN 12

// --- PINOUT LCD 16x2 I2C (menggunakan U0R=GPIO3 & U0T=GPIO1) ---
#define LCD_SDA 3
#define LCD_SCL 1

MFRC522 mfrc522(SS_PIN, RST_PIN);
#if USE_LCD_I2C
LiquidCrystal_I2C lcd(0x27, 16, 2);
String currentLine1 = "";
String currentLine2 = "";
#endif
unsigned long lastWifiRetry = 0;
bool wifiConnected = false;

// ── Forward declarations
// ──────────────────────────────────────────────────────
void connectToWiFi();
bool sendDeviceOnline();
void sendAttendanceWithPhoto(String uid, camera_fb_t *fb);
void sendAttendanceNoPhoto(String uid);
void handleAttendanceResponse(int httpCode, String responseBody);
void flashLed(int times, int ms = 100);
void beepBuzzer(int times, int ms = 80);
void updateLcd(String line1, String line2);

// ── Feedback helpers
// ──────────────────────────────────────────────────────────
void updateLcd(String line1, String line2) {
#if USE_LCD_I2C
  if (line1 != currentLine1 || line2 != currentLine2) {
    currentLine1 = line1;
    currentLine2 = line2;
    lcd.clear();
    lcd.setCursor(0, 0);
    lcd.print(line1.substring(0, 16));
    lcd.setCursor(0, 1);
    lcd.print(line2.substring(0, 16));
  }
#endif
}

void beepBuzzer(int times, int ms) {
  for (int i = 0; i < times; i++) {
    digitalWrite(BUZZER_PIN, HIGH);
    delay(ms);
    digitalWrite(BUZZER_PIN, LOW);
    if (i + 1 < times)
      delay(ms);
  }
}

void flashLed(int times, int ms) {
  for (int i = 0; i < times; i++) {
    digitalWrite(INDICATOR_PIN, HIGH);
    digitalWrite(BUZZER_PIN, HIGH);
    delay(ms);
    digitalWrite(INDICATOR_PIN, LOW);
    digitalWrite(BUZZER_PIN, LOW);
    delay(ms);
  }
}

// ── Camera init
// ───────────────────────────────────────────────────────────────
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

  // Gunakan CIF (352x288) dengan quality 12: tajam untuk face recognition,
  // ringan (~12-18KB) untuk upload cepat & stream lancar tanpa perlu switch
  // resolusi.
  if (psramFound()) {
    config.frame_size =
        FRAMESIZE_CIF; // 352x288 – seimbang untuk stream & absen
    config.jpeg_quality = 12;
    config.fb_count =
        1; // 1 buffer agar tidak pernah menyimpan foto orang sebelumnya
    config.grab_mode = CAMERA_GRAB_WHEN_EMPTY;
  } else {
    config.frame_size = FRAMESIZE_QVGA;
    config.jpeg_quality = 15;
    config.fb_count = 1;
    config.grab_mode = CAMERA_GRAB_WHEN_EMPTY;
  }

  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    LOG_PRINTF("Camera init failed with error 0x%x\n", err);
    updateLcd("Kamera Error!", "Cek Modul Kam");
    flashLed(4, 100);
    return;
  }

  // Tuning sensor OV2640 untuk eksposur & kecerahan otomatis yang lebih stabil
  sensor_t *s = esp_camera_sensor_get();
  if (s != NULL) {
    s->set_brightness(s, 0);    // -2 s/d 2
    s->set_contrast(s, 0);      // -2 s/d 2
    s->set_saturation(s, 0);    // -2 s/d 2
    s->set_whitebal(s, 1);      // Auto white balance ON
    s->set_awb_gain(s, 1);      // AWB gain ON
    s->set_exposure_ctrl(s, 1); // Auto exposure ON
    s->set_aec2(s, 1);          // AEC DSP ON
    s->set_ae_level(s, 1);      // Sedikit lebih terang (+1) untuk wajah indoor
    s->set_gain_ctrl(s, 1);     // Auto gain ON
    s->set_vflip(s, 1);   // Rotasi 180 derajat (flip vertikal karena kamera
                          // terpasang terbalik)
    s->set_hmirror(s, 1); // Rotasi 180 derajat (mirror horizontal agar
                          // teks/seragam tidak terbalik)
  }
}

// ── MJPEG Live Stream Server (port 81: http://<IP>:81/stream)
// ─────────────────
#define PART_BOUNDARY "123456789000000000000987654321"
static const char *_STREAM_CONTENT_TYPE =
    "multipart/x-mixed-replace;boundary=" PART_BOUNDARY;
static const char *_STREAM_BOUNDARY = "\r\n--" PART_BOUNDARY "\r\n";
static const char *_STREAM_PART =
    "Content-Type: image/jpeg\r\nContent-Length: %u\r\n\r\n";

httpd_handle_t stream_httpd = NULL;
bool streamStarted = false;
volatile bool isCapturing =
    false; // Jeda stream sejenak saat tap RFID agar tidak berebut kamera & WiFi

// ── Handler MJPEG stream: http://<IP>:81/stream
// ───────────────────────────────
static esp_err_t stream_handler(httpd_req_t *req) {
  camera_fb_t *fb = NULL;
  esp_err_t res = ESP_OK;
  char part_buf[64];

  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Methods", "GET, OPTIONS");
  res = httpd_resp_set_type(req, _STREAM_CONTENT_TYPE);
  if (res != ESP_OK)
    return res;

  while (true) {
    // Jika sedang proses tap RFID + upload foto, jeda stream sementara
    if (isCapturing) {
      vTaskDelay(pdMS_TO_TICKS(50));
      continue;
    }

    fb = esp_camera_fb_get();
    if (!fb) {
      res = ESP_FAIL;
    } else {
      size_t hlen = snprintf(part_buf, 64, _STREAM_PART, fb->len);
      res = httpd_resp_send_chunk(req, _STREAM_BOUNDARY,
                                  strlen(_STREAM_BOUNDARY));
      if (res == ESP_OK)
        res = httpd_resp_send_chunk(req, part_buf, hlen);
      if (res == ESP_OK)
        res = httpd_resp_send_chunk(req, (const char *)fb->buf, fb->len);
      esp_camera_fb_return(fb);
      fb = NULL;
    }
    if (res != ESP_OK)
      break;
    // Batasi ~15 fps agar WiFi tidak jenuh & tetap responsif untuk scan RFID
    vTaskDelay(pdMS_TO_TICKS(60));
  }
  return res;
}

// ── Handler single-frame JPEG: http://<IP>:81/capture ────────────────────────
// Digunakan oleh frontend untuk "Ambil Snapshot" tanpa perlu tap kartu RFID
static esp_err_t capture_handler(httpd_req_t *req) {
  camera_fb_t *fb = esp_camera_fb_get();
  if (!fb) {
    httpd_resp_send_500(req);
    return ESP_FAIL;
  }

  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Methods", "GET, OPTIONS");
  httpd_resp_set_hdr(req, "Cache-Control",
                     "no-cache, no-store, must-revalidate");
  httpd_resp_set_type(req, "image/jpeg");
  httpd_resp_set_hdr(req, "Content-Disposition",
                     "inline; filename=capture.jpg");
  httpd_resp_send(req, (const char *)fb->buf, fb->len);

  esp_camera_fb_return(fb);
  return ESP_OK;
}

void startCameraServer() {
  if (streamStarted)
    return;
  httpd_config_t config = HTTPD_DEFAULT_CONFIG();
  config.server_port = 81;
  config.ctrl_port = 32769;
  config.max_uri_handlers = 4; // Tambah slot untuk /capture

  httpd_uri_t stream_uri = {.uri = "/stream",
                            .method = HTTP_GET,
                            .handler = stream_handler,
                            .user_ctx = NULL};

  httpd_uri_t capture_uri = {.uri = "/capture",
                             .method = HTTP_GET,
                             .handler = capture_handler,
                             .user_ctx = NULL};

  if (httpd_start(&stream_httpd, &config) == ESP_OK) {
    httpd_register_uri_handler(stream_httpd, &stream_uri);
    httpd_register_uri_handler(stream_httpd, &capture_uri);
    streamStarted = true;
    LOG_PRINTLN("[Stream] Live MJPEG aktif di http://" +
                WiFi.localIP().toString() + ":81/stream");
    LOG_PRINTLN("[Capture] Snapshot aktif di http://" +
                WiFi.localIP().toString() + ":81/capture");
  }
}

// ── WiFi & heartbeat
// ──────────────────────────────────────────────────────────
void connectToWiFi() {
  LOG_PRINT("[WiFi] Menghubungkan ke: ");
  LOG_PRINTLN(ssid);
  updateLcd("Presensi IoT CAM", "Konek WiFi...");
  WiFi.mode(WIFI_STA);
  WiFi.disconnect(true);
  WiFi.setSleep(false);
  WiFi.begin(ssid, password);

  int attempt = 0;
  while (WiFi.status() != WL_CONNECTED && attempt < 30) {
    delay(500);
    LOG_PRINT(".");
    attempt++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    LOG_PRINTLN("\n[WiFi] Tersambung! IP: " + WiFi.localIP().toString());
    startCameraServer();
    if (sendDeviceOnline()) { // Kirim heartbeat + IP segera setelah konek
      updateLcd("Siap Scan Kartu", "Tempelkan RFID..");
      beepBuzzer(2, 70); // 2x bip singkat = sistem siap
    }
  } else {
    LOG_PRINTLN("\n[WiFi] Gagal terhubung!");
    updateLcd("WiFi Gagal!", "Cek Koneksi...");
    flashLed(5, 50); // Cepat 5x = WiFi gagal
  }
}

String extractHost(const char *url) {
  String s = String(url);
  int schemeEnd = s.indexOf("://");
  int start = (schemeEnd >= 0) ? schemeEnd + 3 : 0;
  int slash = s.indexOf('/', start);
  String hostPort =
      (slash >= 0) ? s.substring(start, slash) : s.substring(start);
  int colon = hostPort.indexOf(':');
  String host = (colon >= 0) ? hostPort.substring(0, colon) : hostPort;
  if (host.length() > 16)
    host = host.substring(0, 16);
  return host;
}

bool sendDeviceOnline() {
  if (WiFi.status() != WL_CONNECTED) {
    serverOnline = false;
    return false;
  }

  String scanHost = extractHost(serverUrl);
  String hbHost = extractHost(heartbeatUrl);
  if (scanHost != hbHost) {
    serverOnline = false;
    updateLcd("IP/Domain Beda!", hbHost);
    flashLed(3, 120);
    return false;
  }

  int code = -1;
  for (int attempt = 0; attempt < 2; attempt++) {
    WiFiClientSecure secureClient;
    HTTPClient http;
    beginHttpRequest(http, secureClient, heartbeatUrl);
    http.setReuse(false);
    http.setTimeout(10000);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("X-Device-Token", deviceToken);
    String payload = "{\"status\":\"online\",\"ip_address\":\"" +
                     WiFi.localIP().toString() + "\"}";
    code = http.POST(payload);
    LOG_PRINTF("[Heartbeat] POST %s -> %d (ESP IP: %s)\n", heartbeatUrl, code,
               WiFi.localIP().toString().c_str());
    http.end();
    if (code > 0)
      break;
    delay(250);
  }

  if (code == 200) {
    heartbeatFailCount = 0;
    serverOnline = true;
    return true;
  } else if (code <= 0) {
    if (heartbeatFailCount < 255)
      heartbeatFailCount++;
    // Jangan langsung ubah LCD & bunyi bip pada gangguan jaringan sesaat
    if (heartbeatFailCount >= 3) {
      serverOnline = false;
      updateLcd("Koneksi Terputus", "Menghubungkan...");
    }
  } else {
    heartbeatFailCount = 0;
    serverOnline = false;
    updateLcd("Server Error!", "HTTP Code: " + String(code));
  }
  return false;
}

// ── Simple JSON string extractor (tanpa library ArduinoJson) ────────────────
String extractJsonString(const String &json, const String &key) {
  String pattern = "\"" + key + "\"";
  int idx = json.indexOf(pattern);
  if (idx < 0)
    return "";
  int colon = json.indexOf(':', idx + pattern.length());
  if (colon < 0)
    return "";
  int firstQuote = json.indexOf('"', colon + 1);
  if (firstQuote < 0)
    return "";
  int secondQuote = json.indexOf('"', firstQuote + 1);
  if (secondQuote < 0)
    return "";
  return json.substring(firstQuote + 1, secondQuote);
}

// ── Attendance response handler ──────────────────────────────────────────────
/**
 * Parse response JSON dan berikan feedback LED + Serial yang sesuai.
 * HTTP 200 → status bisa: success / duplicate / warning
 * HTTP 422 → status bisa: face_mismatch
 * HTTP 403 → device inactive
 * HTTP 404 → kartu tidak terdaftar
 */
void handleAttendanceResponse(int httpCode, String body) {
  LOG_PRINTF("[HTTP] Code: %d  Body: %s\n", httpCode, body.c_str());

  if (httpCode <= 0) {
    LOG_PRINTLN("[HTTP] Koneksi gagal");
    updateLcd("Koneksi Gagal!", "Coba Lagi...");
    flashLed(4, 150); // 4x lambat = network error
    return;
  }

  String status = extractJsonString(body, "status");
  String message = extractJsonString(body, "message");
  String student = extractJsonString(body, "student");

  // ── face_mismatch (HTTP 422) ───────────────────────────────────────────────
  if (httpCode == 422 && status == "face_mismatch") {
    LOG_PRINTLN("[FaceRecog] WAJAH TIDAK COCOK! Siswa: " + student);
    updateLcd("Wajah Tdk Cocok!", student);
    // Buzzer + LED cepat 6x = wajah tidak cocok
    for (int i = 0; i < 6; i++) {
      digitalWrite(INDICATOR_PIN, HIGH);
      digitalWrite(BUZZER_PIN, HIGH);
      delay(80);
      digitalWrite(INDICATOR_PIN, LOW);
      digitalWrite(BUZZER_PIN, LOW);
      delay(80);
    }
    // Jeda lalu flash lambat 2x sebagai peringatan final
    delay(300);
    flashLed(2, 300);
    return;
  }

  // ── Mode Daftar Kartu (Tambah Siswa) ──────────────────────────────────────
  if (httpCode == 200 && status == "card_captured") {
    String uid = extractJsonString(body, "rfid_uid");
    LOG_PRINTLN("[Daftar] Kartu terbaca! UID: " + uid);
    updateLcd("Kartu Terbaca!", "UID:" + uid);
    flashLed(1, 200); // 1x bip + kedip tanda kartu terbaca
    return;
  }

  if (httpCode == 200 && status == "card_exists") {
    LOG_PRINTLN("[Daftar] Kartu sudah terdaftar: " + student);
    updateLcd("Kartu Terpakai!", student);
    flashLed(2, 150);
    return;
  }

  // ── Mode Enroll Foto Wajah ────────────────────────────────────────────────
  if (httpCode == 200 && status == "enroll_success") {
    LOG_PRINTLN("[Enroll] Foto wajah berhasil diambil");
    updateLcd("Foto Wajah OK!", "Cek Dashboard");
    flashLed(1, 200);
    return;
  }

  // ── Sukses ────────────────────────────────────────────────────────────────
  if (httpCode == 200 && status == "success") {
    String type = extractJsonString(body, "type");
    LOG_PRINTLN("[Absen] Berhasil! " + student + " (" + type + ")");
    updateLcd(type == "out" ? "Presensi Plg OK!" : "Presensi Msk OK!", student);
    flashLed(1, 500); // 1x lama = sukses
    return;
  }

  // ── Duplikat ──────────────────────────────────────────────────────────────
  if (status == "duplicate") {
    LOG_PRINTLN("[Absen] Sudah absen: " + message);
    updateLcd("Sudah Presensi!", student.length() > 0 ? student : message);
    flashLed(2, 200); // 2x = duplikat
    return;
  }

  // ── Warning ──────────────────────────────────────────────────────────────
  if (status == "warning") {
    LOG_PRINTLN("[Absen] Warning: " + message);
    updateLcd("Peringatan!", message);
    flashLed(3, 150); // 3x = warning
    return;
  }

  // ── Device tidak aktif (403) ──────────────────────────────────────────────
  if (httpCode == 403) {
    LOG_PRINTLN("[Device] Diblokir: " + message);
    updateLcd("Device Nonaktif", "Hubungi Admin");
    flashLed(5, 100);
    return;
  }

  // ── Kartu tidak terdaftar (404) ───────────────────────────────────────────
  if (httpCode == 404) {
    LOG_PRINTLN("[Absen] Kartu tidak terdaftar");
    updateLcd("Kartu Tdk Ada!", "Hubungi Admin");
    flashLed(3, 300); // 3x lambat = tidak terdaftar
    return;
  }

  // ── Unknown ───────────────────────────────────────────────────────────────
  LOG_PRINTLN("[HTTP] Status tidak dikenali: " + status);
  updateLcd("Error Server", status);
  flashLed(4, 100);
}

// ── Attendance senders
// ────────────────────────────────────────────────────────
void sendAttendanceWithPhoto(String uid, camera_fb_t *fb) {
  String boundary = "----PresensiBoundary";
  String head = "--" + boundary + "\r\n" +
                "Content-Disposition: form-data; name=\"rfid_uid\"\r\n\r\n" +
                uid + "\r\n" + "--" + boundary + "\r\n" +
                "Content-Disposition: form-data; name=\"photo\"; "
                "filename=\"photo.jpg\"\r\n" +
                "Content-Type: image/jpeg\r\n\r\n";
  String tail = "\r\n--" + boundary + "--\r\n";

  uint32_t totalLength = head.length() + fb->len + tail.length();
  uint8_t *postBuf = (uint8_t *)malloc(totalLength);
  if (!postBuf) {
    LOG_PRINTLN(
        "[HTTP] Memori tidak cukup untuk buffer foto, kirim tanpa foto");
    sendAttendanceNoPhoto(uid);
    return;
  }

  memcpy(postBuf, head.c_str(), head.length());
  memcpy(postBuf + head.length(), fb->buf, fb->len);
  memcpy(postBuf + head.length() + fb->len, tail.c_str(), tail.length());

  int res = -1;
  String response = "";
  for (int attempt = 0; attempt < 2; attempt++) {
    WiFiClientSecure secureClient;
    HTTPClient http;
    beginHttpRequest(http, secureClient, serverUrl);
    http.setReuse(false);
    http.addHeader("Accept", "application/json");
    http.addHeader("X-Device-Token", deviceToken);
    http.addHeader("Content-Type", "multipart/form-data; boundary=" + boundary);
    http.setTimeout(10000);

    res = http.POST(postBuf, totalLength);
    if (res > 0) {
      response = http.getString();
      http.end();
      break;
    }
    http.end();
    delay(250);
  }
  free(postBuf);

  if (res > 0) {
    heartbeatFailCount = 0;
    serverOnline = true;
    handleAttendanceResponse(res, response);
  } else {
    serverOnline = false;
    LOG_PRINTF("[HTTP] Gagal kirim: %s (%d)\n",
               HTTPClient::errorToString(res).c_str(), res);
    updateLcd("Gagal Terhubung!", extractHost(serverUrl));
    flashLed(4, 150);
  }
}

void sendAttendanceNoPhoto(String uid) {
  String payload = "{\"rfid_uid\":\"" + uid + "\"}";
  int res = -1;
  String response = "";
  for (int attempt = 0; attempt < 2; attempt++) {
    WiFiClientSecure secureClient;
    HTTPClient http;
    beginHttpRequest(http, secureClient, serverUrl);
    http.setReuse(false);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("X-Device-Token", deviceToken);
    http.setTimeout(8000);

    res = http.POST(payload);
    if (res > 0) {
      response = http.getString();
      http.end();
      break;
    }
    http.end();
    delay(250);
  }
  if (res > 0) {
    heartbeatFailCount = 0;
    serverOnline = true;
    handleAttendanceResponse(res, response);
  } else {
    serverOnline = false;
    LOG_PRINTF("[HTTP] Gagal kirim no-photo: %s\n",
               HTTPClient::errorToString(res).c_str());
    updateLcd("Gagal Terhubung!", extractHost(serverUrl));
    flashLed(4, 150);
  }
}

// ── Setup & Loop
// ──────────────────────────────────────────────────────────────
void setup() {
#if USE_LCD_I2C
  Wire.begin(LCD_SDA, LCD_SCL);
  lcd.init();
  // Penting di ESP32: lcd.init() memanggil Wire.begin() tanpa parameter
  // sehingga pin I2C ter-reset ke GPIO 21/22. Set ulang ke GPIO 3/1 lalu
  // panggil begin().
  Wire.begin(LCD_SDA, LCD_SCL);
  lcd.begin(16, 2);
  lcd.backlight();
  updateLcd("Presensi IoT CAM", "Memulai Sistem..");
#else
  Serial.begin(115200);
  delay(300);
  LOG_PRINTLN("\n[BOOT] Setup dimulai...");
#endif

  pinMode(INDICATOR_PIN, OUTPUT);
  digitalWrite(INDICATOR_PIN, LOW);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);
  beepBuzzer(1, 80); // 1x bip singkat saat perangkat dihidupkan

  LOG_PRINTLN("[Cam] Inisialisasi kamera...");
  initCamera();

  SPI.begin(SCK_PIN, MISO_PIN, MOSI_PIN, SS_PIN);
  mfrc522.PCD_Init();
  byte rfidVer = mfrc522.PCD_ReadRegister(MFRC522::VersionReg);
  LOG_PRINTF("[RFID] Firmware Version: 0x%02X\n", rfidVer);
  if (rfidVer == 0x00 || rfidVer == 0xFF) {
    LOG_PRINTLN("[RFID] GAGAL! Cek kabel SPI & RST->3.3V");
    updateLcd("RFID Error!", "Cek SPI/RST->3V3");
    flashLed(3, 250);
    delay(2500);
  }

  connectToWiFi();
}

void loop() {
  // ── Reconnect WiFi ────────────────────────────────────────────────────────
  if (WiFi.status() != WL_CONNECTED) {
    if (wifiConnected) {
      wifiConnected = false;
      updateLcd("WiFi Terputus!", "Menghubungkan..");
      flashLed(2, 100);
    }
    unsigned long now = millis();
    if (now - lastWifiRetry > 10000) {
      lastWifiRetry = now;
      LOG_PRINTLN("[WiFi] Koneksi terputus, mencoba ulang...");
      connectToWiFi();
    }
    return;
  }

  if (!wifiConnected) {
    wifiConnected = true;
    LOG_PRINTLN("[WiFi] Tersambung kembali!");
    if (sendDeviceOnline()) {
      updateLcd("Siap Scan Kartu", "Tempelkan RFID..");
    }
  }

  // ── Heartbeat berkala ─────────────────────────────────────────────────────
  unsigned long now = millis();
  unsigned long interval =
      serverOnline ? HEARTBEAT_INTERVAL : HEARTBEAT_RETRY_INTERVAL;
  if (now - lastHeartbeat > interval) {
    lastHeartbeat = now;
    bool wasOffline = !serverOnline;
    if (sendDeviceOnline() && wasOffline) {
      updateLcd("Siap Scan Kartu", "Tempelkan RFID..");
    }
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
  LOG_PRINTLN("[RFID] Kartu terdeteksi! UID: " + rfidUid);
  updateLcd("Memproses...", "Lihat ke Kamera");

  // ── Ambil Foto & Kirim (jeda stream sementara agar cepat & tidak bentrok) ─
  isCapturing = true;
  // Beri waktu stream_handler melepas buffer kamera jika sedang mengirim frame
  delay(60);
  // Buang 1 frame lama di buffer, lalu ambil frame terbaru untuk dikirim
  camera_fb_t *flush_fb = esp_camera_fb_get();
  if (flush_fb) {
    esp_camera_fb_return(flush_fb);
  }
  delay(80);

  camera_fb_t *fb = esp_camera_fb_get();

  if (!fb) {
    LOG_PRINTLN("[Camera] Capture gagal, kirim tanpa foto");
    sendAttendanceNoPhoto(rfidUid);
  } else {
    sendAttendanceWithPhoto(rfidUid, fb);
    esp_camera_fb_return(fb);
  }
  isCapturing = false; // Lanjutkan stream segera setelah upload selesai

  mfrc522.PICC_HaltA();
  mfrc522.PCD_StopCrypto1();
  delay(2000); // Tampilkan hasil di LCD selama 2 detik sebelum siap scan lagi
  if (serverOnline) {
    updateLcd("Siap Scan Kartu", "Tempelkan RFID..");
  } else {
    updateLcd("Server Offline", "Menghubungkan...");
  }
}
