<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use Illuminate\Http\Request;

class AttendanceLogController extends Controller
{
    /**
     * GET /api/attendances
     * Daftar absensi dengan eager load student & device (1 query masing-masing).
     * Filter: search (nama/nisn), date, type. Paginate per_page (default 15).
     */
    public function index(Request $request)
    {
        $query = Attendance::with([
                'student:id,name,nisn,class_name',  // select hanya kolom yang dipakai
                'device:id,name',
            ])
            ->select([
                'id', 'student_id', 'device_id',
                'type', 'status', 'scanned_at', 'photo_path',
            ])
            ->orderBy('scanned_at', 'desc');

        // Filter: cari nama / NISN siswa
        if ($request->filled('search')) {
            $q = $request->search;
            $query->whereHas('student', function ($sub) use ($q) {
                $sub->where('name', 'like', "%{$q}%")
                    ->orWhere('nisn', 'like', "%{$q}%");
            });
        }

        // Filter: tanggal
        if ($request->filled('date')) {
            $query->whereDate('scanned_at', $request->date);
        }

        // Filter: tipe absensi (in / out)
        if ($request->filled('type')) {
            $query->where('type', $request->type);
        }

        // Filter: status absensi (present / late)
        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        $perPage = min((int) $request->input('per_page', 15), 100);
        return $query->paginate($perPage);
    }
}
