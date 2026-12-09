# Panduan CI/CD ZIP Cepat & Deploy ke cPanel (`presensi.smkn3pandeglang.kartono.my.id`)

Proyek ini **100% bisa berjalan di shared hosting cPanel tanpa Node.js**, karena React + Vite di-build menjadi file statis (`index.html`, CSS, JS) di GitHub Actions lalu dikemas menjadi **1 file `deploy.zip`** agar proses upload ke cPanel hanya hitungan detik.

---

## 1. Persiapan Pertama Kali di cPanel

1. **Buat Database MySQL** di cPanel → *MySQL Databases* (catat nama database, username, dan password).
2. **Arahkan Document Root** subdomain `presensi.smkn3pandeglang.kartono.my.id` ke folder `.../public` (contoh: `/home/username/presensi-app/public`).
3. **Upload / buat file `.env`** di folder root aplikasi (`/home/username/presensi-app/.env`) — contoh siap pakai sudah ada di `.env.production.example` dalam ZIP:
   ```env
   APP_NAME="Presensi IoT SMKN 3 Pandeglang"
   APP_ENV=production
   APP_KEY=base64:ToIsUa8kBfzZju6vNcA8HCp0NPhIQOB8sm7tjHsG6FQ=
   APP_DEBUG=false
   APP_URL=https://presensi.smkn3pandeglang.kartono.my.id

   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=nama_db_cpanel
   DB_USERNAME=user_db_cpanel
   DB_PASSWORD=password_db_cpanel

   QUEUE_CONNECTION=sync
   SESSION_DRIVER=database
   CACHE_STORE=database
   ```
4. **Jalankan sekali via cPanel Terminal**:
   ```bash
   cd ~/presensi-app
   php artisan migrate --force
   php artisan storage:link
   php artisan config:cache
   php artisan route:cache
   ```

---

## 2. Pengaturan GitHub Secrets untuk CI/CD ZIP Cepat

Buka repository GitHub Anda → **Settings → Secrets and variables → Actions → New repository secret**:

### Opsi A (Direkomendasikan — Otomatis Penuh via SSH + ZIP)
Upload 1 file `deploy.zip` + otomatis extract + otomatis `migrate` & `cache`:

| Nama Secret | Contoh Nilai |
|---|---|
| `CPANEL_SSH_HOST` | `presensi.smkn3pandeglang.kartono.my.id` atau IP server cPanel |
| `CPANEL_SSH_USER` | username cPanel Anda |
| `CPANEL_SSH_PORT` | `22` (atau port SSH dari provider hosting, mis. `65002` / `2222`) |
| `CPANEL_SSH_KEY` *(atau `CPANEL_SSH_PASSWORD`)* | Private key SSH atau password cPanel |
| `CPANEL_SERVER_DIR` | `/home/username/presensi-app` |

### Opsi B (Jika cPanel Tidak Punya Akses SSH — Upload 1 File `deploy.zip` via FTPS)
Jika `CPANEL_SSH_HOST` dikosongkan, workflow otomatis mengunggah **1 file `deploy.zip`** via FTPS (jauh lebih cepat daripada ribuan file), lalu Anda tinggal klik **Extract** di cPanel File Manager:

| Nama Secret | Contoh Nilai |
|---|---|
| `CPANEL_FTP_SERVER` | `ftp.kartono.my.id` |
| `CPANEL_FTP_USERNAME` | `deploy@kartono.my.id` |
| `CPANEL_FTP_PASSWORD` | `PasswordFTPAnda` |
| `CPANEL_SERVER_DIR` | `/presensi-app` |

> **Catatan:** Workflow juga menyimpan `deploy.zip` di **GitHub Actions Artifacts** (`cpanel-deploy-zip`) selama 7 hari jika sewaktu-waktu ingin diunduh manual.
