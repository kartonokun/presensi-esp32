<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('attendances', function (Blueprint $table) {
            $table->unsignedBigInteger('device_id')->nullable()->change();
            $table->string('status', 32)->default('present')->change();
            $table->string('source', 20)->default('iot')->after('status');
            $table->string('officer_name')->nullable()->after('source');
            $table->text('notes')->nullable()->after('officer_name');
            $table->timestamp('actual_checkout_at')->nullable()->after('notes');
            $table->foreignId('updated_by')->nullable()->after('actual_checkout_at')->constrained('users')->nullOnDelete();
        });

        Schema::create('attendance_audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('attendance_id')->nullable()->constrained('attendances')->nullOnDelete();
            $table->foreignId('student_id')->constrained('students')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->date('attendance_date');
            $table->string('action', 30); // single_correction | mass_attendance
            $table->string('previous_status', 32)->nullable();
            $table->string('new_status', 32);
            $table->string('officer_name');
            $table->text('notes')->nullable();
            $table->timestamp('actual_checkout_at')->nullable();
            $table->string('wa_status', 20)->default('pending'); // pending | sent | failed | skipped
            $table->string('wa_dedup_key', 120)->nullable()->index();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attendance_audit_logs');

        Schema::table('attendances', function (Blueprint $table) {
            $table->dropConstrainedForeignId('updated_by');
            $table->dropColumn(['source', 'officer_name', 'notes', 'actual_checkout_at']);
        });
    }
};
