<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class UserController extends Controller
{
    public function index()
    {
        return response()->json(User::orderBy('name')->get());
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'name'           => 'required|string|max:255',
            'email'          => 'required|string|email|max:255|unique:users',
            'password'       => 'required|string|min:6',
            'role'           => ['nullable', Rule::in(User::ROLES)],
            'assigned_class' => 'nullable|string|max:64',
        ]);

        $role = $validated['role'] ?? 'admin';
        $user = User::create([
            'name'           => $validated['name'],
            'email'          => $validated['email'],
            'password'       => Hash::make($validated['password']),
            'role'           => $role,
            'assigned_class' => $role === 'wali_kelas' ? ($validated['assigned_class'] ?? null) : null,
        ]);

        return response()->json([
            'status'  => 'success',
            'message' => 'Pengguna berhasil ditambahkan',
            'user'    => $user
        ], 201);
    }

    public function update(Request $request, string $id)
    {
        $user = User::findOrFail($id);

        $validated = $request->validate([
            'name'           => 'required|string|max:255',
            'email'          => ['required', 'string', 'email', 'max:255', Rule::unique('users')->ignore($user->id)],
            'password'       => 'nullable|string|min:6',
            'role'           => ['nullable', Rule::in(User::ROLES)],
            'assigned_class' => 'nullable|string|max:64',
        ]);

        $user->name = $validated['name'];
        $user->email = $validated['email'];
        if (!empty($validated['role'])) {
            $user->role = $validated['role'];
        }
        $user->assigned_class = ($user->role === 'wali_kelas')
            ? ($validated['assigned_class'] ?? $user->assigned_class)
            : null;

        if (!empty($validated['password'])) {
            $user->password = Hash::make($validated['password']);
        }

        $user->save();

        return response()->json([
            'status'  => 'success',
            'message' => 'Data pengguna berhasil diperbarui',
            'user'    => $user
        ]);
    }

    public function destroy(string $id)
    {
        $user = User::findOrFail($id);
        
        // Prevent deleting the last admin
        if (User::count() <= 1) {
            return response()->json([
                'status'  => 'error',
                'message' => 'Tidak dapat menghapus satu-satunya admin tersisa'
            ], 403);
        }
        
        // Prevent deleting yourself
        if (\Illuminate\Support\Facades\Auth::id() == $id) {
             return response()->json([
                'status'  => 'error',
                'message' => 'Tidak dapat menghapus akun Anda sendiri'
            ], 403);
        }

        $user->delete();

        return response()->json([
            'status'  => 'success',
            'message' => 'Pengguna berhasil dihapus'
        ]);
    }
}
