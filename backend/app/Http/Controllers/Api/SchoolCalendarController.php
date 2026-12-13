<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SchoolAcademicEvent;
use App\Models\SchoolAcademicPeriod;
use App\Models\SchoolCalendarAudit;
use App\Models\SchoolSpecialHoliday;
use App\Models\SchoolWeeklyHoliday;
use App\Services\SchoolCalendarService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\Rule;

class SchoolCalendarController extends Controller
{
    public const SPECIAL_HOLIDAY_TYPES = [
        'Hari Libur Nasional',
        'Cuti Bersama',
        'Libur Keagamaan',
        'Libur Semester',
        'Libur Akhir Tahun Ajaran',
        'Libur Khusus Sekolah',
    ];

    public const ACADEMIC_EVENT_TYPES = [
        'Hari Pertama Masuk Sekolah',
        'Awal Semester Ganjil',
        'Awal Semester Genap',
        'Pelaksanaan Asesmen',
        'Ujian Sekolah',
        'Pembagian Rapor',
        'Kegiatan Sekolah',
        'Akhir Tahun Ajaran',
    ];

    public function __construct(protected SchoolCalendarService $calendar)
    {
    }

    private function requireAdmin(Request $request)
    {
        if (!$request->user() || !$request->user()->isAdmin()) {
            return response()->json([
                'message' => 'Akses ditolak: hanya Administrator yang dapat mengubah Kalender Akademik & Hari Libur.',
            ], 403);
        }
        return null;
    }

    private function audit(Request $request, string $entityType, ?int $entityId, string $action, mixed $before, mixed $after): void
    {
        SchoolCalendarAudit::create([
            'user_id'     => $request->user()?->id,
            'entity_type' => $entityType,
            'entity_id'   => $entityId,
            'action'      => $action,
            'data_before' => $before,
            'data_after'  => $after,
            'created_at'  => now(),
        ]);

        Cache::forget('app.settings');
        Cache::forget('ai_recommendation_data');
        Cache::increment('attendance_cache_version');
    }

    public function overview(Request $request)
    {
        $now = Carbon::now('Asia/Jakarta');
        $year = max(2020, min(2100, (int) $request->input('year', $now->year)));
        $month = max(1, min(12, (int) $request->input('month', $now->month)));

        return response()->json($this->calendar->getMonthlyCalendar($year, $month));
    }

    public function dateDetail(Request $request)
    {
        $request->validate(['date' => 'required|date']);
        return response()->json($this->calendar->getCalendarEvents($request->input('date')));
    }

    // ── TAB 1: PERIODE AKADEMIK ───────────────────────────────────────────────

    public function periods()
    {
        return response()->json(
            SchoolAcademicPeriod::orderByDesc('is_active')->orderByDesc('start_date')->get()
        );
    }

    public function storePeriod(Request $request)
    {
        if ($deny = $this->requireAdmin($request)) return $deny;

        $validated = $request->validate([
            'academic_year' => 'required|string|max:20',
            'semester'      => 'required|in:Ganjil,Genap',
            'start_date'    => 'required|date',
            'end_date'      => 'required|date|after_or_equal:start_date',
            'is_active'     => 'boolean',
        ]);

        if ($this->hasPeriodOverlap($validated['start_date'], $validated['end_date'])) {
            return response()->json([
                'message' => 'Rentang tanggal periode akademik bertabrakan (overlap) dengan periode yang sudah ada.',
            ], 422);
        }

        if (!empty($validated['is_active'])) {
            SchoolAcademicPeriod::where('is_active', true)->update(['is_active' => false]);
        }

        $period = SchoolAcademicPeriod::create($validated);
        $this->audit($request, 'academic_period', $period->id, 'create', null, $period->toArray());

        return response()->json(['message' => 'Periode akademik berhasil ditambahkan', 'period' => $period], 201);
    }

    public function updatePeriod(Request $request, SchoolAcademicPeriod $period)
    {
        if ($deny = $this->requireAdmin($request)) return $deny;

        $validated = $request->validate([
            'academic_year' => 'required|string|max:20',
            'semester'      => 'required|in:Ganjil,Genap',
            'start_date'    => 'required|date',
            'end_date'      => 'required|date|after_or_equal:start_date',
            'is_active'     => 'boolean',
        ]);

        if ($this->hasPeriodOverlap($validated['start_date'], $validated['end_date'], $period->id)) {
            return response()->json([
                'message' => 'Rentang tanggal periode akademik bertabrakan (overlap) dengan periode lain.',
            ], 422);
        }

        $before = $period->toArray();
        if (!empty($validated['is_active'])) {
            SchoolAcademicPeriod::where('id', '!=', $period->id)->where('is_active', true)->update(['is_active' => false]);
        }

        $period->update($validated);
        $this->audit($request, 'academic_period', $period->id, 'update', $before, $period->fresh()->toArray());

        return response()->json(['message' => 'Periode akademik berhasil diperbarui', 'period' => $period]);
    }

    public function destroyPeriod(Request $request, SchoolAcademicPeriod $period)
    {
        if ($deny = $this->requireAdmin($request)) return $deny;

        $before = $period->toArray();
        $id = $period->id;
        $period->delete();
        $this->audit($request, 'academic_period', $id, 'delete', $before, null);

        return response()->json(['message' => 'Periode akademik berhasil dihapus']);
    }

    public function activatePeriod(Request $request, SchoolAcademicPeriod $period)
    {
        if ($deny = $this->requireAdmin($request)) return $deny;

        $before = $period->toArray();
        SchoolAcademicPeriod::where('id', '!=', $period->id)->update(['is_active' => false]);
        $period->update(['is_active' => true]);
        $this->audit($request, 'academic_period', $period->id, 'activate', $before, $period->fresh()->toArray());

        return response()->json(['message' => "Periode {$period->academic_year} - {$period->semester} ditetapkan sebagai aktif", 'period' => $period]);
    }

    private function hasPeriodOverlap(string $start, string $end, ?int $ignoreId = null): bool
    {
        $query = SchoolAcademicPeriod::whereDate('start_date', '<=', $end)
            ->whereDate('end_date', '>=', $start);
        if ($ignoreId) {
            $query->where('id', '!=', $ignoreId);
        }
        return $query->exists();
    }

    // ── TAB 2: HARI LIBUR MINGGUAN ────────────────────────────────────────────

    public function weeklyHolidays()
    {
        return response()->json(SchoolWeeklyHoliday::orderBy('day_of_week')->get());
    }

    public function updateWeeklyHolidays(Request $request)
    {
        if ($deny = $this->requireAdmin($request)) return $deny;

        $validated = $request->validate([
            'days'               => 'required|array|min:1',
            'days.*.day_of_week' => 'required|integer|min:1|max:7',
            'days.*.is_holiday'  => 'required|boolean',
        ]);

        $before = SchoolWeeklyHoliday::orderBy('day_of_week')->get()->toArray();
        foreach ($validated['days'] as $item) {
            SchoolWeeklyHoliday::where('day_of_week', $item['day_of_week'])
                ->update(['is_holiday' => (bool) $item['is_holiday']]);
        }
        $after = SchoolWeeklyHoliday::orderBy('day_of_week')->get()->toArray();
        $this->audit($request, 'weekly_holiday', null, 'update', $before, $after);

        return response()->json(['message' => 'Pengaturan hari libur mingguan berhasil disimpan', 'days' => $after]);
    }

    public function resetWeeklyHolidays(Request $request)
    {
        if ($deny = $this->requireAdmin($request)) return $deny;

        $before = SchoolWeeklyHoliday::orderBy('day_of_week')->get()->toArray();
        SchoolWeeklyHoliday::whereIn('day_of_week', [1, 2, 3, 4, 5])->update(['is_holiday' => false]);
        SchoolWeeklyHoliday::whereIn('day_of_week', [6, 7])->update(['is_holiday' => true]);
        $after = SchoolWeeklyHoliday::orderBy('day_of_week')->get()->toArray();
        $this->audit($request, 'weekly_holiday', null, 'reset', $before, $after);

        return response()->json(['message' => 'Hari libur mingguan direset ke default (Sabtu & Minggu)', 'days' => $after]);
    }

    // ── TAB 3: HARI LIBUR KHUSUS ──────────────────────────────────────────────

    public function specialHolidays(Request $request)
    {
        $query = SchoolSpecialHoliday::query()->orderBy('start_date');

        if ($request->filled('search')) {
            $s = trim((string) $request->input('search'));
            $query->where('name', 'like', "%{$s}%");
        }
        if ($request->filled('type') && $request->input('type') !== 'all') {
            $query->where('type', $request->input('type'));
        }
        if ($request->filled('year') && $request->input('year') !== 'all') {
            $y = (int) $request->input('year');
            $m = ($request->filled('month') && $request->input('month') !== 'all') ? (int) $request->input('month') : null;
            $start = $m ? Carbon::create($y, $m, 1)->startOfMonth()->format('Y-m-d') : "{$y}-01-01";
            $end = $m ? Carbon::create($y, $m, 1)->endOfMonth()->format('Y-m-d') : "{$y}-12-31";
            $query->whereDate('start_date', '<=', $end)->whereDate('end_date', '>=', $start);
        }

        $paginated = $query->paginate(10);
        $paginated->getCollection()->transform(function ($item) {
            $days = Carbon::parse($item->start_date)->diffInDays(Carbon::parse($item->end_date)) + 1;
            $item->duration_days = $days;
            return $item;
        });

        return response()->json($paginated);
    }

    public function storeSpecialHoliday(Request $request)
    {
        if ($deny = $this->requireAdmin($request)) return $deny;

        $validated = $request->validate([
            'name'       => 'required|string|max:255',
            'type'       => ['required', Rule::in(self::SPECIAL_HOLIDAY_TYPES)],
            'start_date' => 'required|date',
            'end_date'   => 'required|date|after_or_equal:start_date',
            'notes'      => 'nullable|string|max:1000',
            'is_active'  => 'boolean',
        ]);

        $holiday = SchoolSpecialHoliday::create($validated);
        $this->audit($request, 'special_holiday', $holiday->id, 'create', null, $holiday->toArray());

        return response()->json(['message' => 'Hari libur khusus berhasil ditambahkan', 'holiday' => $holiday], 201);
    }

    public function updateSpecialHoliday(Request $request, SchoolSpecialHoliday $holiday)
    {
        if ($deny = $this->requireAdmin($request)) return $deny;

        $validated = $request->validate([
            'name'       => 'required|string|max:255',
            'type'       => ['required', Rule::in(self::SPECIAL_HOLIDAY_TYPES)],
            'start_date' => 'required|date',
            'end_date'   => 'required|date|after_or_equal:start_date',
            'notes'      => 'nullable|string|max:1000',
            'is_active'  => 'boolean',
        ]);

        $before = $holiday->toArray();
        $holiday->update($validated);
        $this->audit($request, 'special_holiday', $holiday->id, 'update', $before, $holiday->fresh()->toArray());

        return response()->json(['message' => 'Hari libur khusus berhasil diperbarui', 'holiday' => $holiday]);
    }

    public function destroySpecialHoliday(Request $request, SchoolSpecialHoliday $holiday)
    {
        if ($deny = $this->requireAdmin($request)) return $deny;

        $before = $holiday->toArray();
        $id = $holiday->id;
        $holiday->delete();
        $this->audit($request, 'special_holiday', $id, 'delete', $before, null);

        return response()->json(['message' => 'Hari libur khusus berhasil dihapus']);
    }

    // ── TAB 4: KEGIATAN AKADEMIK ──────────────────────────────────────────────

    public function academicEvents(Request $request)
    {
        $query = SchoolAcademicEvent::query()->orderBy('start_date');

        if ($request->filled('search')) {
            $s = trim((string) $request->input('search'));
            $query->where('name', 'like', "%{$s}%");
        }
        if ($request->filled('type') && $request->input('type') !== 'all') {
            $query->where('type', $request->input('type'));
        }
        if ($request->filled('year') && $request->input('year') !== 'all') {
            $y = (int) $request->input('year');
            $m = ($request->filled('month') && $request->input('month') !== 'all') ? (int) $request->input('month') : null;
            $start = $m ? Carbon::create($y, $m, 1)->startOfMonth()->format('Y-m-d') : "{$y}-01-01";
            $end = $m ? Carbon::create($y, $m, 1)->endOfMonth()->format('Y-m-d') : "{$y}-12-31";
            $query->whereDate('start_date', '<=', $end)->whereDate('end_date', '>=', $start);
        }

        return response()->json($query->paginate(10));
    }

    public function storeAcademicEvent(Request $request)
    {
        if ($deny = $this->requireAdmin($request)) return $deny;

        $validated = $request->validate([
            'name'       => 'required|string|max:255',
            'type'       => ['required', Rule::in(self::ACADEMIC_EVENT_TYPES)],
            'start_date' => 'required|date',
            'end_date'   => 'required|date|after_or_equal:start_date',
            'notes'      => 'nullable|string|max:1000',
            'is_active'  => 'boolean',
        ]);

        $event = SchoolAcademicEvent::create($validated);
        $this->audit($request, 'academic_event', $event->id, 'create', null, $event->toArray());

        return response()->json(['message' => 'Kegiatan akademik berhasil ditambahkan', 'event' => $event], 201);
    }

    public function updateAcademicEvent(Request $request, SchoolAcademicEvent $event)
    {
        if ($deny = $this->requireAdmin($request)) return $deny;

        $validated = $request->validate([
            'name'       => 'required|string|max:255',
            'type'       => ['required', Rule::in(self::ACADEMIC_EVENT_TYPES)],
            'start_date' => 'required|date',
            'end_date'   => 'required|date|after_or_equal:start_date',
            'notes'      => 'nullable|string|max:1000',
            'is_active'  => 'boolean',
        ]);

        $before = $event->toArray();
        $event->update($validated);
        $this->audit($request, 'academic_event', $event->id, 'update', $before, $event->fresh()->toArray());

        return response()->json(['message' => 'Kegiatan akademik berhasil diperbarui', 'event' => $event]);
    }

    public function destroyAcademicEvent(Request $request, SchoolAcademicEvent $event)
    {
        if ($deny = $this->requireAdmin($request)) return $deny;

        $before = $event->toArray();
        $id = $event->id;
        $event->delete();
        $this->audit($request, 'academic_event', $id, 'delete', $before, null);

        return response()->json(['message' => 'Kegiatan akademik berhasil dihapus']);
    }

    public function audits()
    {
        return response()->json(
            SchoolCalendarAudit::orderByDesc('id')->take(50)->get()
        );
    }
}
