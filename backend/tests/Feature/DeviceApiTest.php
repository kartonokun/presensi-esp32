<?php

namespace Tests\Feature;

use App\Models\Device;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DeviceApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_devices_endpoints_require_authentication(): void
    {
        $device = Device::create([
            'name' => 'Gate 1',
            'type' => 'esp32',
            'location' => 'Lobby',
            'device_token' => 'token-123',
        ]);

        $this->getJson('/api/devices')->assertStatus(401);
        $this->postJson('/api/devices', [])->assertStatus(401);
        $this->putJson("/api/devices/{$device->id}", [])->assertStatus(401);
        $this->deleteJson("/api/devices/{$device->id}")->assertStatus(401);
        $this->postJson("/api/devices/{$device->id}/generate-token")->assertStatus(401);
    }

    public function test_authenticated_admin_can_crud_and_rotate_device_token(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $create = $this->postJson('/api/devices', [
            'name' => 'Scanner Gerbang',
            'type' => 'esp32',
            'location' => 'Gerbang Utama',
        ]);

        $create->assertStatus(201)
            ->assertJsonPath('device.name', 'Scanner Gerbang')
            ->assertJsonPath('device.type', 'esp32')
            ->assertJsonPath('device.location', 'Gerbang Utama')
            ->assertJsonPath('device.is_active', true);

        $deviceId = $create->json('device.id');
        $oldToken = $create->json('device.device_token');

        $this->getJson('/api/devices')
            ->assertStatus(200)
            ->assertJsonCount(1, 'devices');

        $this->putJson("/api/devices/{$deviceId}", [
            'name' => 'Scanner Gerbang A',
            'location' => 'Gerbang Barat',
            'is_active' => false,
        ])->assertStatus(200)
            ->assertJsonPath('device.name', 'Scanner Gerbang A')
            ->assertJsonPath('device.location', 'Gerbang Barat')
            ->assertJsonPath('device.is_active', false);

        $rotate = $this->postJson("/api/devices/{$deviceId}/generate-token");
        $rotate->assertStatus(200);
        $this->assertNotEquals($oldToken, $rotate->json('device.device_token'));

        $this->deleteJson("/api/devices/{$deviceId}")->assertStatus(200);
        $this->assertDatabaseMissing('devices', ['id' => $deviceId]);
    }

    public function test_online_by_token_refreshes_heartbeat_and_index_expires_stale_devices(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $device = Device::create([
            'name' => 'Scanner Lobby',
            'type' => 'esp32',
            'location' => 'Lobby',
            'device_token' => 'hb-token-123',
            'is_active' => true,
        ]);

        // Initial heartbeat sets online and timestamp
        $this->postJson('/api/devices/online-by-token', [], [
            'X-Device-Token' => 'hb-token-123',
        ])->assertStatus(200)
            ->assertJsonPath('device.is_online', true);

        // Simulate stale heartbeat > 2 minutes ago, then send a new heartbeat while already online
        $staleTime = now()->subMinutes(5);
        $device->forceFill(['last_heartbeat_at' => $staleTime])->save();

        $this->postJson('/api/devices/online-by-token', [], [
            'X-Device-Token' => 'hb-token-123',
        ])->assertStatus(200);

        $device->refresh();
        $this->assertTrue($device->last_heartbeat_at->greaterThan($staleTime));

        // Now force heartbeat to be > 2 minutes old and verify index() marks it offline
        $device->forceFill(['last_heartbeat_at' => now()->subMinutes(3)])->save();

        $this->getJson('/api/devices')
            ->assertStatus(200)
            ->assertJsonPath('devices.0.is_online', false);

        // Mark online again then offline-by-token
        $this->postJson('/api/devices/online-by-token', [], [
            'X-Device-Token' => 'hb-token-123',
        ])->assertStatus(200);

        $this->postJson('/api/devices/offline-by-token', [], [
            'X-Device-Token' => 'hb-token-123',
        ])->assertStatus(200)
            ->assertJsonPath('device.is_online', false);
    }

    public function test_inactive_device_is_rejected_for_scan_and_heartbeat(): void
    {
        Device::create([
            'name' => 'Disabled Scanner',
            'type' => 'esp32',
            'location' => 'Gudang',
            'device_token' => 'inactive-token',
            'is_active' => false,
        ]);

        $this->postJson('/api/attendance/scan', ['rfid_uid' => 'AABBCCDD'], [
            'X-Device-Token' => 'inactive-token',
        ])->assertStatus(403);

        $this->postJson('/api/devices/online-by-token', [], [
            'X-Device-Token' => 'inactive-token',
        ])->assertStatus(403);
    }
}
