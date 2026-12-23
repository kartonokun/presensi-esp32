<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\AttendanceFollowUp;
use App\Models\Holiday;
use App\Models\Setting;
use App\Models\Student;
use App\Services\AttendanceEvaluationService;
use App\Services\GeminiService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\Rule;

class EvaluationController extends Controller
{
    public const ACTION_TYPES = [
        'Monitoring Wali Kelas',
        'Konseling Guru BK',
        'Komunikasi dengan Orang Tua',
        'Pemanggilan Orang Tua',
        'Pembinaan Kedisiplinan',
        'Tindakan Lainnya',
    ];

    public const FOLLOW_UP_STATUSES = [
        'Belum Ditindaklanjuti',
        'Sedang Diproses',
        'Selesai',
    ];

    public function __construct(
        protected AttendanceEvaluationService $evalService,
        protected GeminiService $geminiService
    ) {}

    public function index(Request $request)
    {
        $user = $request->user();
        $params = $request->only([
            'period_type', 'academic_year', 'month', 'quarter', 'semester',
            'grade', 'class_name', 'category', 'search', 'sort',
        ]);

        // Enforce Wali Kelas class scope even if query parameters are tampered
        if ($user->isWaliKelas() && $user->assigned_class && !empty($params['class_name']) && $params['class_name'] !== 'all') {
            if (mb_strtoupper(trim($params['class_name'])) !== mb_strtoupper(trim($user->assigned_class))) {
                return response()->json(['message' => 'Akses ditolak: Anda hanya berwenang melihat kelas binaan Anda.'], 403);
            }
        }

        $result = $this->evalService->evaluate($user, $params);

        $perPage = max(10, min(100, (int) $request->input('per_page', 25)));
        $page = max(1, (int) $request->input('page', 1));
        $allRecords = $result['records'];
        $total = count($allRecords);
        $lastPage = max(1, (int) ceil($total / $perPage));
        $page = min($page, $lastPage);
        $paged = array_slice($allRecords, ($page - 1) * $perPage, $perPage);

        return response()->json([
            'period'     => $result['period'],
            'summary'    => $result['summary'],
            'charts'     => $result['charts'],
            'highlights' => $result['highlights'],
            'classes'    => $result['classes'],
            'config'     => $result['config'],
            'user_role'  => $user->role ?? 'admin',
            'assigned_class' => $user->assigned_class,
            'data'       => $paged,
            'current_page' => $page,
            'last_page'  => $lastPage,
            'per_page'   => $perPage,
            'total'      => $total,
        ]);
    }

    public function studentDetail(Request $request, Student $student)
    {
        $user = $request->user();
        if ($user->isWaliKelas() && $user->assigned_class) {
            if (mb_strtoupper(trim((string) $student->class_name)) !== mb_strtoupper(trim($user->assigned_class))) {
                return response()->json(['message' => 'Akses ditolak: Murid bukan dari kelas binaan Anda.'], 403);
            }
        }

        $params = $request->only(['period_type', 'academic_year', 'month', 'quarter', 'semester']);
        $params['search'] = $student->nisn ?: $student->name;
        $eval = $this->evalService->evaluate($user, $params);
        $studentEval = collect($eval['records'])->firstWhere('student_id', $student->id);

        $tz = Setting::get('timezone', 'Asia/Jakarta');
        $history = Attendance::with('device:id,name')
            ->where('student_id', $student->id)
            ->whereBetween('scanned_at', [
                Carbon::parse($eval['period']['start_date'], $tz)->startOfDay(),
                Carbon::parse($eval['period']['end_date'], $tz)->endOfDay(),
            ])
            ->orderByDesc('scanned_at')
            ->take(100)
            ->get()
            ->map(function ($a) use ($tz) {
                return [
                    'id'          => $a->id,
                    'date'        => Carbon::parse($a->scanned_at)->timezone($tz)->format('d/m/Y'),
                    'time'        => Carbon::parse($a->scanned_at)->timezone($tz)->format('H:i:s'),
                    'type'        => $a->type,
                    'status'      => $a->status,
                    'source'      => $a->source ?? 'iot',
                    'notes'       => $a->notes,
                    'device_name' => $a->device->name ?? '-',
                ];
            });

        // 6-month mini trend for this student
        $monthlyTrend = [];
        for ($i = 5; $i >= 0; $i--) {
            $m = Carbon::now($tz)->subMonths($i);
            $ayStart = $m->month >= 7 ? $m->year : $m->year - 1;
            $mEval = $this->evalService->evaluate($user, [
                'period_type'   => 'monthly',
                'academic_year' => "{$ayStart}/" . ($ayStart + 1),
                'month'         => $m->month,
                'search'        => $student->nisn ?: $student->name,
            ]);
            $row = collect($mEval['records'])->firstWhere('student_id', $student->id);
            $monthlyTrend[] = [
                'label' => substr(AttendanceEvaluationService::MONTH_NAMES[$m->month], 0, 3) . ' ' . $m->year,
                'rate'  => $row['attendance_rate'] ?? 0,
            ];
        }

        $followUps = AttendanceFollowUp::where('student_id', $student->id)
            ->orderByDesc('action_date')
            ->orderByDesc('id')
            ->get();

        return response()->json([
            'student'       => [
                'id'         => $student->id,
                'name'       => $student->name,
                'nisn'       => $student->nisn,
                'class_name' => $student->class_name,
            ],
            'period'        => $eval['period'],
            'evaluation'    => $studentEval,
            'history'       => $history,
            'monthly_trend' => $monthlyTrend,
            'follow_ups'    => $followUps,
        ]);
    }

    public function export(Request $request)
    {
        $user = $request->user();
        $params = $request->only([
            'period_type', 'academic_year', 'month', 'quarter', 'semester',
            'grade', 'class_name', 'category', 'search', 'sort',
        ]);
        $result = $this->evalService->evaluate($user, $params);
        $format = strtolower((string) $request->input('format', 'xlsx'));

        if ($format === 'json') {
            return response()->json($result);
        }

        $headers = [
            'No', 'Nama Murid', 'NISN', 'Kelas', 'Hari Kerja Efektif',
            'Hadir', 'Terlambat', 'Sakit', 'Izin', 'Alpa',
            'Pulang Cepat', 'Persentase (%)',
            'Kategori', 'Rekomendasi Tindakan',
        ];
        $rows = [$headers];
        foreach ($result['records'] as $idx => $r) {
            $rows[] = [
                $idx + 1,
                $r['name'],
                $r['nisn'] ?? '-',
                $r['class_name'] ?? '-',
                $r['effective_days'],
                $r['hadir'],
                $r['terlambat'],
                $r['sakit'],
                $r['izin'],
                $r['alpa'],
                $r['pulang_cepat'],
                $r['attendance_rate'],
                $r['category'],
                $r['recommendation'],
            ];
        }

        $baseName = 'evaluasi_kehadiran_' . $result['period']['type'] . '_' . str_replace('/', '-', $result['period']['academic_year']);
        if ($format === 'xlsx') {
            $binary = \Shuchkin\SimpleXLSXGen::fromArray($rows)->__toString();
            return response($binary, 200, [
                'Content-Type'        => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition' => "attachment; filename=\"{$baseName}.xlsx\"",
                'Cache-Control'       => 'no-cache, must-revalidate',
            ]);
        }

        return response()->stream(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            foreach ($rows as $row) {
                fputcsv($out, $row);
            }
            fclose($out);
        }, 200, [
            'Content-Type'        => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$baseName}.csv\"",
        ]);
    }

    public function followUps(Request $request)
    {
        $user = $request->user();
        $query = AttendanceFollowUp::with('student:id,name,nisn,class_name')
            ->orderByDesc('action_date')
            ->orderByDesc('id');

        if ($user->isWaliKelas() && $user->assigned_class) {
            $assigned = mb_strtoupper(trim($user->assigned_class));
            $query->whereHas('student', fn ($q) => $q->whereRaw('TRIM(UPPER(class_name)) = ?', [$assigned]));
        }

        if ($request->filled('student_id')) {
            $query->where('student_id', (int) $request->input('student_id'));
        }
        if ($request->filled('status') && $request->input('status') !== 'all') {
            $query->where('status', $request->input('status'));
        }
        if ($request->filled('period_type') && $request->input('period_type') !== 'all') {
            $query->where('period_type', $request->input('period_type'));
        }

        return response()->json($query->paginate(25));
    }

    public function storeFollowUp(Request $request)
    {
        $user = $request->user();

        $validated = $request->validate([
            'student_id'      => 'required|exists:students,id',
            'period_type'     => 'required|in:monthly,quarterly,semester,yearly',
            'period_label'    => 'required|string|max:100',
            'academic_year'   => 'required|string|max:20',
            'attendance_rate' => 'required|numeric|min:0|max:100',
            'category'        => 'required|string|max:32',
            'action_type'     => ['required', Rule::in(self::ACTION_TYPES)],
            'officer_name'    => 'required|string|max:255',
            'notes'           => 'required|string|max:2000',
            'action_date'     => 'required|date',
            'status'          => ['required', Rule::in(self::FOLLOW_UP_STATUSES)],
        ]);

        $student = Student::findOrFail($validated['student_id']);
        if ($user->isWaliKelas() && $user->assigned_class) {
            if (mb_strtoupper(trim((string) $student->class_name)) !== mb_strtoupper(trim($user->assigned_class))) {
                return response()->json(['message' => 'Akses ditolak: Murid bukan dari kelas binaan Anda.'], 403);
            }
        }

        $followUp = AttendanceFollowUp::create([
            ...$validated,
            'user_id'    => $user->id,
            'updated_by' => $user->name,
        ]);

        return response()->json([
            'message'   => 'Tindak lanjut kedisiplinan berhasil disimpan',
            'follow_up' => $followUp->load('student:id,name,nisn,class_name'),
        ], 201);
    }

    public function updateFollowUp(Request $request, AttendanceFollowUp $followUp)
    {
        $user = $request->user();

        $followUp->loadMissing('student');
        if ($user->isWaliKelas() && $user->assigned_class) {
            $cls = $followUp->student?->class_name ?? '';
            if (mb_strtoupper(trim($cls)) !== mb_strtoupper(trim($user->assigned_class))) {
                return response()->json(['message' => 'Akses ditolak: Tindak lanjut bukan dari kelas binaan Anda.'], 403);
            }
        }

        $validated = $request->validate([
            'status'      => ['required', Rule::in(self::FOLLOW_UP_STATUSES)],
            'notes'       => 'nullable|string|max:2000',
            'action_type' => ['nullable', Rule::in(self::ACTION_TYPES)],
        ]);

        $followUp->status = $validated['status'];
        if (!empty($validated['notes'])) {
            $followUp->notes = $validated['notes'];
        }
        if (!empty($validated['action_type'])) {
            $followUp->action_type = $validated['action_type'];
        }
        $followUp->updated_by = $user->name;
        $followUp->save();

        return response()->json([
            'message'   => 'Status tindak lanjut berhasil diperbarui',
            'follow_up' => $followUp->load('student:id,name,nisn,class_name'),
        ]);
    }

    public function getConfig()
    {
        return response()->json($this->evalService->getConfig());
    }

    public function updateConfig(Request $request)
    {
        if (!$request->user()->isAdmin()) {
            return response()->json(['message' => 'Hanya Administrator yang dapat mengubah konfigurasi evaluasi.'], 403);
        }

        $validated = $request->validate([
            'thresholds.sangat_baik' => 'required|numeric|min:50|max:100',
            'thresholds.baik'        => 'required|numeric|min:30|max:99',
            'thresholds.cukup'       => 'required|numeric|min:10|max:98',
            'formula.sick_rule'        => 'required|in:absent_in_denominator,exclude_from_denominator,count_as_present',
            'formula.excused_rule'     => 'required|in:absent_in_denominator,exclude_from_denominator,count_as_present',
            'formula.school_duty_rule' => 'required|in:count_as_present,exclude_from_denominator',
            'formula.pjj_rule'         => 'required|in:count_as_present,exclude_from_denominator',
            'formula.active_days'      => 'required|in:mon_fri,mon_sat',
            'quarters'                 => 'nullable|array',
        ]);

        $t = $validated['thresholds'];
        if ($t['sangat_baik'] <= $t['baik'] || $t['baik'] <= $t['cukup']) {
            return response()->json(['message' => 'Urutan batas kategori harus: Sangat Baik > Baik > Cukup.'], 422);
        }

        Setting::set('eval_threshold_sangat_baik', (string) $t['sangat_baik']);
        Setting::set('eval_threshold_baik', (string) $t['baik']);
        Setting::set('eval_threshold_cukup', (string) $t['cukup']);

        $f = $validated['formula'];
        Setting::set('eval_sick_rule', $f['sick_rule']);
        Setting::set('eval_excused_rule', $f['excused_rule']);
        Setting::set('eval_school_duty_rule', $f['school_duty_rule']);
        Setting::set('eval_pjj_rule', $f['pjj_rule']);
        Setting::set('eval_active_days', $f['active_days']);

        if (!empty($validated['quarters'])) {
            Setting::set('eval_quarters_config', json_encode($validated['quarters']));
        }

        Cache::forget('app.settings');

        return response()->json([
            'message' => 'Konfigurasi evaluasi kehadiran berhasil disimpan',
            'config'  => $this->evalService->getConfig(),
        ]);
    }

    public function addAcademicYear(Request $request)
    {
        if (!$request->user()->isAdmin()) {
            return response()->json(['message' => 'Hanya Administrator yang dapat menambah tahun ajaran.'], 403);
        }

        $validated = $request->validate([
            'academic_year' => ['required', 'string', 'regex:/^\d{4}\/\d{4}$/'],
        ]);

        [$y1, $y2] = array_map('intval', explode('/', $validated['academic_year']));
        if ($y2 !== $y1 + 1) {
            return response()->json(['message' => 'Format tahun ajaran harus berurutan, contoh: 2027/2028.'], 422);
        }

        $years = $this->evalService->getAcademicYears();
        if (!in_array($validated['academic_year'], $years, true)) {
            $years[] = $validated['academic_year'];
            sort($years);
            Setting::set('eval_academic_years', json_encode(array_values($years)));
            Cache::forget('app.settings');
        }

        return response()->json([
            'message'        => "Tahun ajaran {$validated['academic_year']} berhasil ditambahkan",
            'academic_year'  => $validated['academic_year'],
            'academic_years' => $years,
        ], 201);
    }

    public function holidays(Request $request)
    {
        $query = Holiday::orderBy('date');
        if ($request->filled('academic_year')) {
            $query->where('academic_year', $request->input('academic_year'));
        }
        return response()->json($query->get());
    }

    public function storeHoliday(Request $request)
    {
        if (!$request->user()->isAdmin()) {
            return response()->json(['message' => 'Hanya Administrator yang dapat mengelola hari libur.'], 403);
        }

        $validated = $request->validate([
            'date'          => 'required_without:start_date|nullable|date',
            'start_date'    => 'required_without:date|nullable|date',
            'end_date'      => 'nullable|date|after_or_equal:start_date',
            'name'          => 'required|string|max:255',
            'type'          => 'required|in:national,school,semester_break',
            'academic_year' => 'nullable|string|max:20',
            'notes'         => 'nullable|string|max:500',
        ]);

        $start = \Carbon\Carbon::parse($validated['start_date'] ?? $validated['date'])->startOfDay();
        $end = !empty($validated['end_date'])
            ? \Carbon\Carbon::parse($validated['end_date'])->startOfDay()
            : $start->copy();

        if ($start->diffInDays($end) > 366) {
            return response()->json(['message' => 'Rentang tanggal libur maksimal 366 hari.'], 422);
        }

        $created = [];
        for ($d = $start->copy(); $d->lte($end); $d->addDay()) {
            $created[] = Holiday::updateOrCreate(
                ['date' => $d->format('Y-m-d')],
                [
                    'name'          => $validated['name'],
                    'type'          => $validated['type'],
                    'academic_year' => $validated['academic_year'] ?? null,
                    'notes'         => $validated['notes'] ?? null,
                    'created_by'    => $request->user()->name,
                ]
            );
        }

        $count = count($created);
        $msg = $count > 1
            ? "{$count} hari libur berhasil ditambahkan"
            : 'Hari libur berhasil ditambahkan';

        \Illuminate\Support\Facades\Cache::forget('dashboard_stats_overall');
        \Illuminate\Support\Facades\Cache::forget('ai_recommendation_data');
        \Illuminate\Support\Facades\Cache::increment('attendance_cache_version');
        \App\Models\AiRecommendation::query()->delete();

        return response()->json([
            'message'  => $msg,
            'holiday'  => $created[0] ?? null,
            'holidays' => $created,
            'count'    => $count,
        ], 201);
    }

    public function destroyHoliday(Request $request, Holiday $holiday)
    {
        if (!$request->user()->isAdmin()) {
            return response()->json(['message' => 'Hanya Administrator yang dapat menghapus hari libur.'], 403);
        }

        $holiday->delete();
        \Illuminate\Support\Facades\Cache::forget('dashboard_stats_overall');
        \Illuminate\Support\Facades\Cache::forget('ai_recommendation_data');
        \Illuminate\Support\Facades\Cache::increment('attendance_cache_version');
        \App\Models\AiRecommendation::query()->delete();

        return response()->json(['message' => 'Hari libur berhasil dihapus']);
    }

    public function aiAnalysis(Request $request)
    {
        $user = $request->user();
        $params = $request->only([
            'period_type', 'academic_year', 'month', 'quarter', 'semester',
            'grade', 'class_name', 'category',
        ]);
        $result = $this->evalService->evaluate($user, $params);
        $summary = $result['summary'];
        $period = $result['period'];
        $needsGuidance = array_slice($result['highlights']['needs_guidance'] ?? [], 0, 5);
        $topClasses = array_slice($result['charts']['class_comparison'] ?? [], 0, 8);

        $promptData = json_encode([
            'sekolah'       => 'SMK Negeri 3 Pandeglang',
            'periode'       => $period['label'],
            'hari_efektif'  => $period['effective_days'],
            'ringkasan'     => $summary,
            'per_kelas'     => $topClasses,
            'perlu_binaan'  => array_map(fn ($r) => [
                'nama' => $r['name'], 'kelas' => $r['class_name'],
                'persentase' => $r['attendance_rate'], 'terlambat' => $r['terlambat'], 'alpa' => $r['alpa'],
            ], $needsGuidance),
        ], JSON_UNESCAPED_UNICODE);

        $prompt = "Anda adalah Analis Kedisiplinan SMK Negeri 3 Pandeglang. Buat narasi evaluasi singkat, formal, dan objektif (3-4 kalimat + 2 poin rekomendasi monitoring) dalam Bahasa Indonesia berdasarkan data aktual berikut. DILARANG mengarang angka atau nama di luar JSON ini:\n{$promptData}";

        $aiText = $this->geminiService->generateEvaluationNarrative($prompt);
        $usedAi = $aiText !== null;

        if (!$aiText) {
            $belowStandard = ($summary['perlu_perhatian_count'] ?? 0) + ($summary['perlu_pembinaan_count'] ?? 0);
            $aiText = "Berdasarkan hasil evaluasi periode {$period['label']} ({$period['effective_days']} hari belajar efektif), rata-rata kehadiran murid adalah {$summary['avg_rate']}% dari total {$summary['total_students']} murid. "
                . "Tercatat {$summary['sangat_baik_count']} murid berpredikat Sangat Baik, {$summary['baik_count']} Baik, {$summary['perlu_perhatian_count']} Perlu Perhatian, dan {$summary['perlu_pembinaan_count']} Perlu Pembinaan. "
                . ($belowStandard > 0
                    ? "Terdapat {$belowStandard} murid dengan persentase kehadiran di bawah 81% yang memerlukan pemantauan, komunikasi dengan orang tua, hingga pembinaan bersama guru BK."
                    : "Seluruh murid berada pada kategori Baik hingga Sangat Baik; berikan apresiasi dan pertahankan kedisiplinan.");
        }

        return response()->json([
            'source'    => $usedAi ? 'ai' : 'deterministic',
            'period'    => $period['label'],
            'narrative' => $aiText,
        ]);
    }
}
