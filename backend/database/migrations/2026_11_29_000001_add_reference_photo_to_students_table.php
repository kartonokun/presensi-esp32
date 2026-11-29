<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('students', function (Blueprint $table) {
            $table->string('reference_photo_path')->nullable()->after('parent_telegram_chat_id')
                ->comment('Path relatif di disk public untuk foto referensi wajah');
        });
    }

    public function down(): void
    {
        Schema::table('students', function (Blueprint $table) {
            $table->dropColumn('reference_photo_path');
        });
    }
};
