<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('holidays', function (Blueprint $table) {
            $table->id();
            $table->date('date')->unique();
            $table->string('name');
            $table->string('type', 32)->default('school'); // national | school | semester_break
            $table->string('academic_year', 20)->nullable();
            $table->text('notes')->nullable();
            $table->string('created_by')->nullable();
            $table->timestamps();
        });

        Schema::create('attendance_follow_ups', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_id')->constrained('students')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('period_type', 24); // monthly | quarterly | semester | yearly
            $table->string('period_label', 100);
            $table->string('academic_year', 20);
            $table->decimal('attendance_rate', 5, 2)->default(0);
            $table->string('category', 32);
            $table->string('action_type', 64);
            $table->string('officer_name');
            $table->text('notes');
            $table->date('action_date');
            $table->string('status', 32)->default('Belum Ditindaklanjuti');
            $table->string('updated_by')->nullable();
            $table->timestamps();

            $table->index(['student_id', 'action_date']);
            $table->index(['period_type', 'academic_year']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attendance_follow_ups');
        Schema::dropIfExists('holidays');
    }
};
