<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Student;
use App\Models\Device;
use App\Models\Attendance;
use Illuminate\Http\Request;
use Carbon\Carbon;

class DashboardController extends Controller
{
    public function stats()
    {
        // Cache for 60 seconds
        return response()->json(cache()->remember('dashboard_stats_overall', 60, function () {
            $totalStudents = Student::count();
            $today = Carbon::today();
            
            $presentToday = Attendance::whereDate('scanned_at', $today)->where('type', 'in')->where('status', 'present')->count();
            $lateToday = Attendance::whereDate('scanned_at', $today)->where('type', 'in')->where('status', 'late')->count();
            
            $attendanceRate = 100;
            $totalScans = Attendance::where('type', 'in')->count();
            $totalPresents = Attendance::where('type', 'in')->where('status', 'present')->count();
            
            if ($totalScans > 0) {
                $attendanceRate = round(($totalPresents / $totalScans) * 100);
            }

            return [
                'total_students' => $totalStudents,
                'present_today' => $presentToday,
                'late_today' => $lateToday,
                'attendance_rate' => $attendanceRate,
            ];
        }));
    }

    public function today()
    {
        $today = Carbon::today();
        
        // Cache for 5 seconds to prevent polling hammering
        $cacheKey = 'attendance_today_' . $today->format('Y-m-d');
        
        return response()->json(cache()->remember($cacheKey, 5, function () use ($today) {
            return Attendance::with(['student', 'device'])
                ->whereDate('scanned_at', $today)
                ->orderBy('scanned_at', 'desc')
                ->take(50)
                ->get();
        }));
    }

    public function attendance(Request $request)
    {
        // Cache list results for 30 seconds
        $cacheKey = 'attendance_list_' . md5($request->fullUrl());
        
        return response()->json(cache()->remember($cacheKey, 30, function () use ($request) {
            $query = Attendance::with(['student', 'device'])->orderBy('scanned_at', 'desc');

            if ($request->filled('date')) {
                $query->whereDate('scanned_at', $request->date);
            }

            if ($request->filled('type')) {
                $query->where('type', $request->type);
            }

            if ($request->filled('search')) {
                $search = $request->search;
                $query->whereHas('student', function ($q) use ($search) {
                    $q->where('name', 'like', "%{$search}%")
                    ->orWhere('nisn', 'like', "%{$search}%");
                });
            }

            return $query->paginate(50);
        }));
    }

    public function students(Request $request)
    {
        $query = Student::orderBy('name', 'asc');

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where('name', 'like', "%{$search}%")
                  ->orWhere('nisn', 'like', "%{$search}%")
                  ->orWhere('class_name', 'like', "%{$search}%");
        }

        return response()->json($query->paginate(50));
    }

    public function deleteStudent(int $id)
    {
        $student = Student::findOrFail($id);
        $student->delete();
        return response()->json(['status' => 'success']);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'nisn' => 'required|string|max:20|unique:students,nisn',
            'class_name' => 'required|string|max:50',
            'rfid_uid' => 'nullable|string|max:50|unique:students,rfid_uid',
            'parent_whatsapp' => 'nullable|string|max:20',
            'parent_telegram_chat_id' => 'nullable|string|max:50',
        ]);

        $student = Student::create($validated);
        return response()->json(['status' => 'success', 'data' => $student], 201);
    }

    public function update(Request $request, int $id)
    {
        $student = Student::findOrFail($id);

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'nisn' => 'required|string|max:20|unique:students,nisn,' . $student->id,
            'class_name' => 'required|string|max:50',
            'rfid_uid' => 'nullable|string|max:50|unique:students,rfid_uid,' . $student->id,
            'parent_whatsapp' => 'nullable|string|max:20',
            'parent_telegram_chat_id' => 'nullable|string|max:50',
        ]);

        $student->update($validated);
        return response()->json(['status' => 'success', 'data' => $student]);
    }

    public function downloadTemplate()
    {
        $headers = [
            'Content-Type' => 'text/csv',
            'Content-Disposition' => 'attachment; filename="template_siswa.csv"',
            'Pragma' => 'no-cache',
            'Cache-Control' => 'must-revalidate, post-check=0, pre-check=0',
            'Expires' => '0'
        ];

        $columns = ['nama', 'nisn', 'kelas', 'rfid_uid', 'whatsapp_ortu'];

        $callback = function() use ($columns) {
            $file = fopen('php://output', 'w');
            fputcsv($file, $columns);
            
            // Add a sample row
            fputcsv($file, ['Budi Santoso', '1234567890', 'XII-RPL-1', 'A1B2C3D4', '6281234567890']);
            fclose($file);
        };

        return response()->stream($callback, 200, $headers);
    }

    public function importCsv(Request $request)
    {
        $request->validate([
            'file' => 'required|file|mimes:csv,txt'
        ]);

        $file = $request->file('file');
        $filePath = $file->getRealPath();

        $handle = fopen($filePath, 'r');
        $header = fgetcsv($handle, 1000, ',');

        if (!$header || count($header) < 3) {
            return response()->json(['status' => 'error', 'message' => 'Format file tidak sesuai template.'], 422);
        }

        // Standardize headers
        $header = array_map('trim', $header);
        $header = array_map('strtolower', $header);

        $imported = 0;
        $failed = [];
        $rowNum = 1;

        while (($row = fgetcsv($handle, 1000, ',')) !== false) {
            $rowNum++;
            if (empty(array_filter($row))) continue; // Skip empty rows

            $data = array_combine($header, $row);
            
            // Check mapping
            $name = $data['nama'] ?? null;
            $nisn = $data['nisn'] ?? null;
            $className = $data['kelas'] ?? $data['class'] ?? null;
            $rfidUid = $data['rfid_uid'] ?? null;
            $parentWhatsapp = $data['whatsapp_ortu'] ?? $data['whatsapp'] ?? null;

            if (!$name || !$nisn || !$className) {
                $failed[] = "Baris $rowNum: Nama, NISN, dan Kelas wajib diisi.";
                continue;
            }

            // Clean data
            $nisn = trim($nisn);
            $rfidUid = $rfidUid ? trim($rfidUid) : null;

            // Validate uniqueness
            if (Student::where('nisn', $nisn)->exists()) {
                $failed[] = "Baris $rowNum (NISN $nisn): NISN sudah terdaftar.";
                continue;
            }

            if ($rfidUid && Student::where('rfid_uid', $rfidUid)->exists()) {
                $failed[] = "Baris $rowNum (RFID $rfidUid): RFID UID sudah terdaftar.";
                continue;
            }

            Student::create([
                'name' => trim($name),
                'nisn' => $nisn,
                'class_name' => trim($className),
                'rfid_uid' => $rfidUid,
                'parent_whatsapp' => $parentWhatsapp ? trim($parentWhatsapp) : null,
            ]);

            $imported++;
        }

        fclose($handle);

        return response()->json([
            'status' => 'success',
            'message' => "$imported siswa berhasil diimpor.",
            'failed' => $failed
        ]);
    }

    public function attendanceTrend()
    {
        $days = collect(range(6, 0))->map(function ($daysAgo) {
            $date = Carbon::today()->subDays($daysAgo);

            $present = Attendance::whereDate('scanned_at', $date)
                ->where('type', 'in')
                ->where('status', 'present')
                ->count();

            $late = Attendance::whereDate('scanned_at', $date)
                ->where('type', 'in')
                ->where('status', 'late')
                ->count();

            return [
                'date'      => $date->locale('id')->isoFormat('ddd'),
                'full_date' => $date->format('Y-m-d'),
                'present'   => $present,
                'late'      => $late,
            ];
        });

        return response()->json($days);
    }

    // ── Face Enroll ───────────────────────────────────────────────────────────

    /**
     * POST /api/students/{student}/enroll-face
     * Upload foto referensi wajah siswa untuk face recognition.
     */
    public function enrollFace(Request $request, \App\Models\Student $student)
    {
        $request->validate([
            'photo' => 'required|image|mimes:jpeg,png,jpg|max:5120',
        ]);

        $dir     = "faces/{$student->id}";
        $oldPath = $student->reference_photo_path;

        // Hapus foto lama jika ada
        if ($oldPath && \Illuminate\Support\Facades\Storage::disk('public')->exists($oldPath)) {
            \Illuminate\Support\Facades\Storage::disk('public')->delete($oldPath);
        }

        // Simpan foto baru sebagai reference.jpg
        $path = $request->file('photo')->storeAs($dir, 'reference.jpg', 'public');

        $student->update(['reference_photo_path' => $path]);

        return response()->json([
            'message'               => 'Foto referensi wajah berhasil disimpan',
            'student'               => $student->name,
            'reference_photo_url'   => asset('storage/' . $path),
        ]);
    }

    /**
     * DELETE /api/students/{student}/enroll-face
     * Hapus foto referensi wajah siswa.
     */
    public function deleteEnrolledFace(\App\Models\Student $student)
    {
        if ($student->reference_photo_path) {
            \Illuminate\Support\Facades\Storage::disk('public')->delete($student->reference_photo_path);
            $student->update(['reference_photo_path' => null]);
        }

        return response()->json(['message' => 'Foto referensi wajah dihapus']);
    }
}
