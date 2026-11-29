<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use Illuminate\Http\Request;

class AttendanceLogController extends Controller
{
    public function index(Request )
    {
         = Attendance::with([" student\, \device\])
 ->orderBy(\scanned_at\, \desc\);

 if (\->filled(\search\)) {
 \->whereHas(\student\, function (\) use (\) {
 \->where(\name\, \like\, \%\.\->search.\%\)
 ->orWhere(\nisn\, \like\, \%\.\->search.\%\);
 });
 }

 if (\->filled(\date\)) {
 \->whereDate(\scanned_at\, \->date);
 }

 if (\->filled(\type\)) {
 \->where(\type\, \->type);
 }

 return \->paginate(\->input(\per_page\, 10));
 }
}
