<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use App\Models\Setting;
use Illuminate\Support\Facades\Http;

class AuthController extends Controller
{
    public function login(Request $request)
    {
        $request->validate([
            'email'    => 'required|email',
            'password' => 'required|string|min:6',
        ]);

        // Captcha Validation
        $captchaProvider = Setting::get('captcha_provider', 'none');
        if ($captchaProvider !== 'none') {
            $token = $request->input('captcha_token');
            if (!$token) {
                throw ValidationException::withMessages(['captcha' => 'Verifikasi CAPTCHA diperlukan.']);
            }

            $secretKey = Setting::get('captcha_secret_key');
            $isValid = false;

            try {
                if ($captchaProvider === 'recaptcha') {
                    $response = Http::timeout(5)->asForm()->post('https://www.google.com/recaptcha/api/siteverify', [
                        'secret'   => $secretKey,
                        'response' => $token,
                        'remoteip' => $request->ip()
                    ]);
                    $isValid = $response->json('success') ?? false;
                } elseif ($captchaProvider === 'turnstile') {
                    $response = Http::timeout(5)->asForm()->post('https://challenges.cloudflare.com/turnstile/v0/siteverify', [
                        'secret'   => $secretKey,
                        'response' => $token,
                        'remoteip' => $request->ip()
                    ]);
                    $isValid = $response->json('success') ?? false;
                }

                if (!$isValid) {
                    throw ValidationException::withMessages(['captcha' => 'Verifikasi CAPTCHA gagal.']);
                }
            } catch (\Exception $e) {
                // Skip CAPTCHA validation if request fails (network error, timeout, etc)
                // Log error for debugging
                Log::warning('CAPTCHA validation failed: ' . $e->getMessage());
            }
        }

        if (!Auth::attempt($request->only('email', 'password'))) {
            throw ValidationException::withMessages([
                'email' => ['Email atau password salah.'],
            ]);
        }

        $user = User::where('email', $request->email)->firstOrFail();
        $token = $user->createToken('admin-token')->plainTextToken;

        return response()->json([
            'status'  => 'success',
            'token'   => $token,
            'user'    => [
                'id'             => $user->id,
                'name'           => $user->name,
                'email'          => $user->email,
                'role'           => $user->role ?? 'admin',
                'assigned_class' => $user->assigned_class,
            ],
        ]);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();
        return response()->json(['status' => 'success', 'message' => 'Logged out.']);
    }

    public function me(Request $request)
    {
        $user = $request->user();
        return response()->json([
            'id'             => $user->id,
            'name'           => $user->name,
            'email'          => $user->email,
            'role'           => $user->role ?? 'admin',
            'assigned_class' => $user->assigned_class,
        ]);
    }
}
