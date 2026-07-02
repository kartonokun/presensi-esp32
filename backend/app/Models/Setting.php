<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Crypt;

class Setting extends Model
{
    protected $fillable = ['key', 'value', 'type', 'is_secret'];

    protected $casts = [
        'is_secret' => 'boolean',
    ];

    // ── Static helpers ──────────────────────────────────────────────

    /**
     * Get a setting value by key, decrypting it if it is a secret.
     */
    public static function get(string $key, mixed $default = null): mixed
    {
        $setting = static::where('key', $key)->first();
        if (!$setting) return $default;

        if ($setting->is_secret && $setting->value) {
            try {
                return Crypt::decryptString($setting->value);
            } catch (\Exception $e) {
                return null; // Decryption failure → treat as unset
            }
        }

        return $setting->value ?? $default;
    }

    /**
     * Set (upsert) a setting value, encrypting it if is_secret = true.
     */
    public static function set(string $key, mixed $value, bool $isSecret = false): void
    {
        $stored = $isSecret && $value ? Crypt::encryptString($value) : $value;

        static::updateOrCreate(
            ['key' => $key],
            ['value' => $stored, 'is_secret' => $isSecret]
        );
    }

    /**
     * Return a "masked" representation safe for the frontend.
     * e.g.  "••••••••••••ABCD"  (only last 4 chars visible)
     */
    public static function masked(string $key): ?string
    {
        $setting = static::where('key', $key)->first();
        if (!$setting || !$setting->value) return null;

        if ($setting->is_secret) {
            try {
                $plain = Crypt::decryptString($setting->value);
                $len   = strlen($plain);
                if ($len <= 4) return str_repeat('•', $len);
                return str_repeat('•', max($len - 4, 8)) . substr($plain, -4);
            } catch (\Exception $e) {
                return '••••••••[error]';
            }
        }

        return $setting->value;
    }
}
