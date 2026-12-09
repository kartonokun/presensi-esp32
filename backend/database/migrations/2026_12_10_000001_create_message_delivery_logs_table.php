<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('message_delivery_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_id')->nullable()->constrained('students')->nullOnDelete();
            $table->foreignId('attendance_id')->nullable()->constrained('attendances')->nullOnDelete();
            $table->string('channel', 20)->default('whatsapp'); // whatsapp | telegram
            $table->string('provider', 30)->nullable();         // fonnte | official | telegram
            $table->string('recipient', 100)->nullable();
            $table->string('student_name', 150);
            $table->string('class_name', 80)->nullable();
            $table->string('attendance_status', 32)->nullable();
            $table->string('source', 20)->default('iot');       // iot | manual
            $table->text('message_preview')->nullable();
            $table->string('status', 20)->default('pending');   // sent | failed | skipped
            $table->text('response_detail')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('message_delivery_logs');
    }
};
