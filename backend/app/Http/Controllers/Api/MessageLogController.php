<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MessageDeliveryLog;
use Illuminate\Http\Request;

class MessageLogController extends Controller
{
    public function index(Request $request)
    {
        $query = MessageDeliveryLog::with('attendance:id,photo_path');

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('student_name', 'like', "%{$search}%")
                  ->orWhere('recipient', 'like', "%{$search}%")
                  ->orWhere('class_name', 'like', "%{$search}%");
            });
        }

        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }

        if ($request->filled('channel') && $request->channel !== 'all') {
            $query->where('channel', $request->channel);
        }

        if ($request->filled('date')) {
            $query->whereDate('sent_at', $request->date);
        }

        $summary = [
            'sent'    => MessageDeliveryLog::where('status', 'sent')->count(),
            'failed'  => MessageDeliveryLog::where('status', 'failed')->count(),
            'skipped' => MessageDeliveryLog::where('status', 'skipped')->count(),
        ];

        $paginated = $query->orderByDesc('id')->paginate(25)->toArray();
        $paginated['summary'] = $summary;

        return response()->json($paginated);
    }
}
