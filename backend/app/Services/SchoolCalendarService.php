<?php

namespace App\Services;

use App\Models\Holiday;
use App\Models\SchoolAcademicEvent;
use App\Models\SchoolAcademicPeriod;
use App\Models\SchoolSpecialHoliday;
use App\Models\SchoolWeeklyHoliday;
use App\Models\Setting;
use Carbon\Carbon;

class SchoolCalendarService
{
    public const DEFAULT_WEEKLY_HOLIDAY_DAYS = [6, 7]; // Sabtu & Minggu

    public function getWeeklyHolidayDayNumbers(): array
    {
        $rows = SchoolWeeklyHoliday::where('is_holiday', true)->pluck('day_of_week')->all();
        if (empty($rows) && SchoolWeeklyHoliday::count() === 0) {
            return self::DEFAULT_WEEKLY_HOLIDAY_DAYS;
        }
        return array_map('intval', $rows);
    }

    public function getWeeklyHolidayMap(): array
    {
        $rows = SchoolWeeklyHoliday::orderBy('day_of_week')->get(['day_of_week', 'day_name', 'is_holiday']);
        if ($rows->isEmpty()) {
            return [
                1 => ['day_name' => 'Senin',  'is_holiday' => false],
                2 => ['day_name' => 'Selasa', 'is_holiday' => false],
                3 => ['day_name' => 'Rabu',   'is_holiday' => false],
                4 => ['day_name' => 'Kamis',  'is_holiday' => false],
                5 => ['day_name' => 'Jumat',  'is_holiday' => false],
                6 => ['day_name' => 'Sabtu',  'is_holiday' => true],
                7 => ['day_name' => 'Minggu', 'is_holiday' => true],
            ];
        }
        $map = [];
        foreach ($rows as $r) {
            $map[(int) $r->day_of_week] = ['day_name' => $r->day_name, 'is_holiday' => (bool) $r->is_holiday];
        }
        return $map;
    }

    public function isSchoolHoliday(string|Carbon $date): bool
    {
        $d = $date instanceof Carbon ? $date->copy() : Carbon::parse($date);
        $dateStr = $d->format('Y-m-d');
        $isoDay = $d->dayOfWeekIso; // 1=Mon .. 7=Sun

        if (in_array($isoDay, $this->getWeeklyHolidayDayNumbers(), true)) {
            return true;
        }

        $hasSpecial = SchoolSpecialHoliday::where('is_active', true)
            ->whereDate('start_date', '<=', $dateStr)
            ->whereDate('end_date', '>=', $dateStr)
            ->exists();

        if ($hasSpecial) {
            return true;
        }

        return Holiday::whereDate('date', $dateStr)->exists();
    }

    public function isEffectiveSchoolDay(string|Carbon $date): bool
    {
        return !$this->isSchoolHoliday($date);
    }

    public function getCalendarEvents(string|Carbon $date): array
    {
        $d = $date instanceof Carbon ? $date->copy() : Carbon::parse($date);
        $dateStr = $d->format('Y-m-d');
        $isoDay = $d->dayOfWeekIso;

        $weeklyMap = $this->getWeeklyHolidayMap();
        $isWeekly = (bool) ($weeklyMap[$isoDay]['is_holiday'] ?? false);
        $weeklyName = $isWeekly ? ('Libur Mingguan (' . ($weeklyMap[$isoDay]['day_name'] ?? '') . ')') : null;

        $specialHolidays = SchoolSpecialHoliday::where('is_active', true)
            ->whereDate('start_date', '<=', $dateStr)
            ->whereDate('end_date', '>=', $dateStr)
            ->get(['id', 'name', 'type', 'start_date', 'end_date', 'notes'])
            ->toArray();

        // Include legacy holidays if any exist
        $legacyHolidays = Holiday::whereDate('date', $dateStr)->get(['id', 'name', 'type', 'notes']);
        foreach ($legacyHolidays as $lh) {
            $specialHolidays[] = [
                'id'         => 'legacy-' . $lh->id,
                'name'       => $lh->name,
                'type'       => $lh->type,
                'start_date' => $dateStr,
                'end_date'   => $dateStr,
                'notes'      => $lh->notes,
            ];
        }

        $academicEvents = SchoolAcademicEvent::where('is_active', true)
            ->whereDate('start_date', '<=', $dateStr)
            ->whereDate('end_date', '>=', $dateStr)
            ->get(['id', 'name', 'type', 'start_date', 'end_date', 'notes'])
            ->toArray();

        $isHoliday = $isWeekly || !empty($specialHolidays);

        return [
            'date'                => $dateStr,
            'formatted_date'      => $d->locale('id')->isoFormat('dddd, D MMMM YYYY'),
            'is_holiday'          => $isHoliday,
            'is_effective_day'    => !$isHoliday,
            'operational_status'  => $isHoliday ? 'Hari Libur' : 'Hari Efektif',
            'is_weekly_holiday'   => $isWeekly,
            'weekly_holiday_name' => $weeklyName,
            'special_holidays'    => $specialHolidays,
            'academic_events'     => $academicEvents,
        ];
    }

    /**
     * Count effective school days between startDate and endDate inclusive.
     * Never double-counts if a special holiday falls on a weekly holiday.
     */
    public function getEffectiveDaysCount(string|Carbon $startDate, string|Carbon $endDate): int
    {
        $summary = $this->getRangeDaySummary($startDate, $endDate);
        return $summary['effective_days'];
    }

    /**
     * Compute unique holiday_days vs effective_days in a date range without double-counting.
     */
    public function getRangeDaySummary(string|Carbon $startDate, string|Carbon $endDate): array
    {
        $start = ($startDate instanceof Carbon ? $startDate->copy() : Carbon::parse($startDate))->startOfDay();
        $end = ($endDate instanceof Carbon ? $endDate->copy() : Carbon::parse($endDate))->startOfDay();
        if ($end->lt($start)) {
            return ['total_days' => 0, 'holiday_days' => 0, 'effective_days' => 0, 'holiday_dates' => []];
        }

        $weeklyDays = $this->getWeeklyHolidayDayNumbers();
        $startStr = $start->format('Y-m-d');
        $endStr = $end->format('Y-m-d');

        $specials = SchoolSpecialHoliday::where('is_active', true)
            ->whereDate('start_date', '<=', $endStr)
            ->whereDate('end_date', '>=', $startStr)
            ->get(['start_date', 'end_date', 'name', 'type']);

        $legacyDates = Holiday::whereBetween('date', [$startStr, $endStr])
            ->pluck('date')
            ->map(fn ($d) => Carbon::parse($d)->format('Y-m-d'))
            ->flip()
            ->all();

        $holidayDates = [];
        $totalDays = 0;
        $cursor = $start->copy();

        while ($cursor->lte($end)) {
            $totalDays++;
            $ds = $cursor->format('Y-m-d');
            $isHoliday = in_array($cursor->dayOfWeekIso, $weeklyDays, true) || isset($legacyDates[$ds]);

            if (!$isHoliday) {
                foreach ($specials as $sp) {
                    $spStart = Carbon::parse($sp->start_date)->format('Y-m-d');
                    $spEnd = Carbon::parse($sp->end_date)->format('Y-m-d');
                    if ($ds >= $spStart && $ds <= $spEnd) {
                        $isHoliday = true;
                        break;
                    }
                }
            }

            if ($isHoliday) {
                $holidayDates[$ds] = true;
            }
            $cursor->addDay();
        }

        $holidayCount = count($holidayDates);
        return [
            'total_days'     => $totalDays,
            'holiday_days'   => $holidayCount,
            'effective_days' => max(0, $totalDays - $holidayCount),
            'holiday_dates'  => $holidayDates,
        ];
    }

    public function getActivePeriodOrFallback(): array
    {
        $active = SchoolAcademicPeriod::where('is_active', true)->first();
        if ($active) {
            return [
                'id'            => $active->id,
                'academic_year' => $active->academic_year,
                'semester'      => $active->semester,
                'label'         => "{$active->academic_year} - {$active->semester}",
                'start_date'    => Carbon::parse($active->start_date)->format('Y-m-d'),
                'end_date'      => Carbon::parse($active->end_date)->format('Y-m-d'),
                'is_configured' => true,
            ];
        }

        $tz = Setting::get('timezone', 'Asia/Jakarta');
        $now = Carbon::now($tz);
        $startYear = $now->month >= 7 ? $now->year : $now->year - 1;
        $semester = $now->month >= 7 ? 'Ganjil' : 'Genap';
        $start = $now->month >= 7 ? "{$startYear}-07-01" : ($startYear + 1) . '-01-01';
        $end = $now->month >= 7 ? "{$startYear}-12-31" : ($startYear + 1) . '-06-30';

        return [
            'id'            => null,
            'academic_year' => "{$startYear}/" . ($startYear + 1),
            'semester'      => $semester,
            'label'         => "{$startYear}/" . ($startYear + 1) . " - {$semester}",
            'start_date'    => $start,
            'end_date'      => $end,
            'is_configured' => false,
        ];
    }

    public function getMonthlyCalendar(int $year, int $month): array
    {
        $tz = Setting::get('timezone', 'Asia/Jakarta');
        $todayStr = Carbon::now($tz)->format('Y-m-d');
        $monthStart = Carbon::create($year, $month, 1, 0, 0, 0, $tz)->startOfMonth();
        $monthEnd = $monthStart->copy()->endOfMonth();
        $startStr = $monthStart->format('Y-m-d');
        $endStr = $monthEnd->format('Y-m-d');

        $weeklyMap = $this->getWeeklyHolidayMap();

        $specials = SchoolSpecialHoliday::where('is_active', true)
            ->whereDate('start_date', '<=', $endStr)
            ->whereDate('end_date', '>=', $startStr)
            ->get();

        $legacy = Holiday::whereBetween('date', [$startStr, $endStr])->get();

        $events = SchoolAcademicEvent::where('is_active', true)
            ->whereDate('start_date', '<=', $endStr)
            ->whereDate('end_date', '>=', $startStr)
            ->get();

        $days = [];
        $cursor = $monthStart->copy();
        while ($cursor->lte($monthEnd)) {
            $ds = $cursor->format('Y-m-d');
            $isoDay = $cursor->dayOfWeekIso;
            $isWeekly = (bool) ($weeklyMap[$isoDay]['is_holiday'] ?? false);

            $daySpecials = [];
            foreach ($specials as $sp) {
                $s = Carbon::parse($sp->start_date)->format('Y-m-d');
                $e = Carbon::parse($sp->end_date)->format('Y-m-d');
                if ($ds >= $s && $ds <= $e) {
                    $daySpecials[] = ['id' => $sp->id, 'name' => $sp->name, 'type' => $sp->type];
                }
            }
            foreach ($legacy as $lh) {
                if (Carbon::parse($lh->date)->format('Y-m-d') === $ds) {
                    $daySpecials[] = ['id' => 'legacy-' . $lh->id, 'name' => $lh->name, 'type' => $lh->type];
                }
            }

            $dayEvents = [];
            foreach ($events as $ev) {
                $s = Carbon::parse($ev->start_date)->format('Y-m-d');
                $e = Carbon::parse($ev->end_date)->format('Y-m-d');
                if ($ds >= $s && $ds <= $e) {
                    $dayEvents[] = ['id' => $ev->id, 'name' => $ev->name, 'type' => $ev->type];
                }
            }

            $isHoliday = $isWeekly || !empty($daySpecials);
            $days[] = [
                'date'              => $ds,
                'day'               => $cursor->day,
                'day_of_week_iso'   => $isoDay,
                'is_today'          => $ds === $todayStr,
                'is_weekly_holiday' => $isWeekly,
                'has_special'       => !empty($daySpecials),
                'is_holiday'        => $isHoliday,
                'is_effective_day'  => !$isHoliday,
                'special_holidays'  => $daySpecials,
                'academic_events'   => $dayEvents,
                'item_count'        => count($daySpecials) + count($dayEvents),
            ];
            $cursor->addDay();
        }

        // KPI Summary for active period
        $activePeriod = $this->getActivePeriodOrFallback();
        $rangeSummary = $this->getRangeDaySummary($activePeriod['start_date'], $activePeriod['end_date']);
        $eventsCount = SchoolAcademicEvent::where('is_active', true)
            ->whereDate('start_date', '<=', $activePeriod['end_date'])
            ->whereDate('end_date', '>=', $activePeriod['start_date'])
            ->count();

        return [
            'year'             => $year,
            'month'            => $month,
            'first_weekday'    => $monthStart->dayOfWeekIso, // 1=Mon .. 7=Sun
            'days'             => $days,
            'active_period'    => $activePeriod,
            'kpi' => [
                'active_period_label'   => $activePeriod['label'],
                'total_holidays'        => $rangeSummary['holiday_days'],
                'total_effective_days'  => $rangeSummary['effective_days'],
                'total_academic_events' => $eventsCount,
            ],
        ];
    }
}
