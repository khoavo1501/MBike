<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\Product;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Tests\TestCase;

class CatalogImageUploadTest extends TestCase
{
    use RefreshDatabase { refreshDatabase as private refreshDatabaseSafelyFromTrait; }

    public function refreshDatabase(): void
    {
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new RuntimeException('Catalog image tests require an in-memory SQLite database.');
        }
        $this->refreshDatabaseSafelyFromTrait();
    }

    private function image(): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('bike.png', base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aWQAAAAASUVORK5CYII='
        ));
    }

    public function test_upload_replace_and_delete_managed_images_without_removing_shared_files(): void
    {
        Storage::fake('public', ['url' => 'http://localhost/storage']);
        $this->seed(RoleSeeder::class);
        $manager = User::factory()->create();
        $manager->assignRole(RoleName::Manager->value);
        $category = Category::create(['name' => 'Road', 'slug' => 'road']);
        $brand = Brand::create(['name' => 'Giant', 'slug' => 'giant']);
        $product = Product::create(['category_id' => $category->id, 'brand_id' => $brand->id,
            'name' => 'Bike', 'slug' => 'bike', 'base_price' => 1000, 'status' => 'active']);
        $url = "/api/v1/internal/products/{$product->id}/images";
        $client = $this->actingAs($manager, 'sanctum');
        $first = $client->post($url, ['image' => $this->image(), 'is_primary' => '1'], ['Accept' => 'application/json'])
            ->assertCreated()->json('data');
        $path = 'products/'.basename($first['url']);
        Storage::disk('public')->assertExists($path);

        $shared = $client->postJson($url, ['url' => $first['url']])->assertCreated()->json('data.id');
        $client->post($url.'/'.$first['id'], ['_method' => 'PUT', 'image' => $this->image()], ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('data.id', $first['id']);
        Storage::disk('public')->assertExists($path);
        $client->deleteJson($url.'/'.$shared)->assertOk();
        Storage::disk('public')->assertMissing($path);
    }

    public function test_rejects_invalid_files_and_staff_uploads(): void
    {
        Storage::fake('public', ['url' => 'http://localhost/storage']);
        $this->seed(RoleSeeder::class);
        $category = Category::create(['name' => 'Road', 'slug' => 'road']);
        $brand = Brand::create(['name' => 'Giant', 'slug' => 'giant']);
        $product = Product::create(['category_id' => $category->id, 'brand_id' => $brand->id,
            'name' => 'Bike', 'slug' => 'bike', 'base_price' => 1000]);
        $url = "/api/v1/internal/products/{$product->id}/images";
        $staff = User::factory()->create();
        $staff->assignRole(RoleName::Staff->value);
        $this->actingAs($staff, 'sanctum')->post($url, ['image' => $this->image()], ['Accept' => 'application/json'])->assertForbidden();
        $manager = User::factory()->create();
        $manager->assignRole(RoleName::Manager->value);
        $this->actingAs($manager, 'sanctum')->post($url, ['image' => UploadedFile::fake()->create('bad.txt', 10)], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('image');
        $this->post($url, ['image' => UploadedFile::fake()->create('large.png', 2049, 'image/png')], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('image');
    }
}
