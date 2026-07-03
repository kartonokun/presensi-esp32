<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add performance indexes to the attendances table.
     * 
     * scanned_at is queried very frequently (daily filters, 7-day trends, ordering).
     * student_id is used in joins and whereHas lookups.
     * A composite index on (scanned_at, type) covers the most common stats queries.
     */
    public function up(): void
    {
        Schema::table('attendances', function (Blueprint $table) {
            $table->index('scanned_at',           'idx_attendances_scanned_at');
            $table->index(['scanned_at', 'type'],  'idx_attendances_scanned_type');
            $table->index('student_id',            'idx_attendances_student_id');
        });
    }

    public function down(): void
    {
        Schema::table('attendances', function (Blueprint $table) {
            $table->dropIndex('idx_attendances_scanned_at');
            $table->dropIndex('idx_attendances_scanned_type');
            $table->dropIndex('idx_attendances_student_id');
        });
    }
};
