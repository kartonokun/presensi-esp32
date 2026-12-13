<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('school_academic_periods', function (Blueprint $table) {
            $table->id();
            $table->string('academic_year', 20);
            $table->string('semester', 16); // Ganjil | Genap
            $table->date('start_date');
            $table->date('end_date');
            $table->boolean('is_active')->default(false);
            $table->timestamps();
        });

        Schema::create('school_weekly_holidays', function (Blueprint $table) {
            $table->id();
            $table->unsignedTinyInteger('day_of_week')->unique(); // 1=Senin .. 7=Minggu
            $table->string('day_name', 16);
            $table->boolean('is_holiday')->default(false);
            $table->timestamps();
        });

        // Default weekly holidays: Sabtu (6) & Minggu (7)
        $days = [
            ['day_of_week' => 1, 'day_name' => 'Senin',  'is_holiday' => false],
            ['day_of_week' => 2, 'day_name' => 'Selasa', 'is_holiday' => false],
            ['day_of_week' => 3, 'day_name' => 'Rabu',   'is_holiday' => false],
            ['day_of_week' => 4, 'day_name' => 'Kamis',  'is_holiday' => false],
            ['day_of_week' => 5, 'day_name' => 'Jumat',  'is_holiday' => false],
            ['day_of_week' => 6, 'day_name' => 'Sabtu',  'is_holiday' => true],
            ['day_of_week' => 7, 'day_name' => 'Minggu', 'is_holiday' => true],
        ];
        $now = now();
        foreach ($days as $d) {
            DB::table('school_weekly_holidays')->insert(array_merge($d, [
                'created_at' => $now,
                'updated_at' => $now,
            ]));
        }

        Schema::create('school_special_holidays', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('type', 64);
            $table->date('start_date');
            $table->date('end_date');
            $table->text('notes')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['start_date', 'end_date', 'is_active']);
        });

        Schema::create('school_academic_events', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('type', 64);
            $table->date('start_date');
            $table->date('end_date');
            $table->text('notes')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['start_date', 'end_date', 'is_active']);
        });

        Schema::create('school_calendar_audits', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('entity_type', 64);
            $table->unsignedBigInteger('entity_id')->nullable();
            $table->string('action', 32);
            $table->json('data_before')->nullable();
            $table->json('data_after')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('school_calendar_audits');
        Schema::dropIfExists('school_academic_events');
        Schema::dropIfExists('school_special_holidays');
        Schema::dropIfExists('school_weekly_holidays');
        Schema::dropIfExists('school_academic_periods');
    }
};
