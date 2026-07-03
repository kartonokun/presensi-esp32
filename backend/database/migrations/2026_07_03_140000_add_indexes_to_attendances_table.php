<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('attendances', function (Blueprint $table) {
            // Add index on scanned_at for faster date filtering
            $table->index('scanned_at', 'idx_scanned_at');
            
            // Add composite index on type and status for faster where queries
            $table->index(['type', 'status'], 'idx_type_status');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('attendances', function (Blueprint $table) {
            $table->dropIndex('idx_scanned_at');
            $table->dropIndex('idx_type_status');
        });
    }
};
