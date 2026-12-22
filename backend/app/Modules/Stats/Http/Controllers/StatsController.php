<?php

namespace App\Modules\Stats\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Support\Enums\OrderStatus;
use App\Support\Enums\PaymentStatus;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\HttpFoundation\StreamedResponse;

class StatsController extends Controller
{
    public function overview(Request $request): JsonResponse
    {
        $user = $request->user();
        $isAdmin = $user->hasRole(RoleName::Admin->value);
        $isManager = $user->hasRole(RoleName::Manager->value);

        $ordersCount = Schema::hasTable('orders') ? DB::table('orders')->count() : 0;
        $productsCount = Schema::hasTable('products') ? DB::table('products')->count() : 0;
        $openComplaints = Schema::hasTable('complaints')
            ? DB::table('complaints')->whereIn('status', ['new', 'received', 'processing', 'escalated'])->count()
            : 0;

        $data = [
            'orders_count' => $ordersCount,
            'products_count' => $productsCount,
            'open_complaints' => $openComplaints,
        ];

        if ($isManager || $isAdmin) {
            $data['revenue_total'] = Schema::hasTable('orders')
                ? (int) $this->applyRevenueFilter(DB::table('orders'))->sum('grand_total')
                : 0;
        }

        if ($isAdmin) {
            $data['users_count'] = Schema::hasTable('users') ? DB::table('users')->count() : 0;
            $data['open_reports'] = Schema::hasTable('reports')
                ? DB::table('reports')->whereIn('status', ['new', 'received', 'processing'])->count()
                : 0;
        }

        return response()->json(['data' => $data]);
    }

    public function revenue(Request $request): JsonResponse
    {
        if (! Schema::hasTable('orders')) {
            return response()->json(['data' => []]);
        }

        $group = $request->string('group')->toString() === 'month' ? 'YYYY-MM' : 'YYYY-MM-DD';
        $driver = DB::getDriverName();
        $dateExpr = $driver === 'pgsql'
            ? "TO_CHAR(created_at, '{$group}')"
            : ($group === 'YYYY-MM' ? "strftime('%Y-%m', created_at)" : "strftime('%Y-%m-%d', created_at)");

        $query = $this->applyRevenueFilter(DB::table('orders'));

        if ($request->filled('from')) {
            $query->whereDate('created_at', '>=', $request->string('from'));
        }
        if ($request->filled('to')) {
            $query->whereDate('created_at', '<=', $request->string('to'));
        }

        $rows = $query
            ->selectRaw("{$dateExpr} as period, COUNT(*) as orders_count, COALESCE(SUM(grand_total), 0) as revenue")
            ->groupByRaw($dateExpr)
            ->orderBy('period')
            ->get();

        return response()->json(['data' => $rows]);
    }

    public function ordersByStatus(): JsonResponse
    {
        if (! Schema::hasTable('orders')) {
            return response()->json(['data' => []]);
        }

        $rows = DB::table('orders')
            ->selectRaw('status, COUNT(*) as total')
            ->groupBy('status')
            ->get();

        return response()->json(['data' => $rows]);
    }

    public function topProducts(): JsonResponse
    {
        if (! Schema::hasTable('order_items') || ! Schema::hasTable('product_variants') || ! Schema::hasTable('products')) {
            return response()->json(['data' => []]);
        }

        $query = DB::table('order_items')
            ->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->join('product_variants', 'product_variants.id', '=', 'order_items.variant_id')
            ->join('products', 'products.id', '=', 'product_variants.product_id');

        $this->applyRevenueFilter($query, 'orders.');

        $rows = $query
            ->selectRaw('products.id, products.name, SUM(order_items.quantity) as sold_qty, SUM(order_items.line_total) as revenue')
            ->groupBy('products.id', 'products.name')
            ->orderByDesc('sold_qty')
            ->limit(10)
            ->get();

        return response()->json(['data' => $rows]);
    }

    public function channels(): JsonResponse
    {
        if (! Schema::hasTable('orders')) {
            return response()->json(['data' => []]);
        }

        $rows = $this->applyRevenueFilter(DB::table('orders'))
            ->selectRaw('channel, COUNT(*) as orders_count, COALESCE(SUM(grand_total), 0) as revenue')
            ->groupBy('channel')
            ->get();

        return response()->json(['data' => $rows]);
    }

    public function usersGrowth(): JsonResponse
    {
        if (! Schema::hasTable('users') || ! Schema::hasTable('roles') || ! Schema::hasTable('model_has_roles')) {
            return response()->json(['data' => []]);
        }

        $customerRoleId = DB::table('roles')
            ->where('name', RoleName::Customer->value)
            ->where('guard_name', 'web')
            ->value('id');

        if ($customerRoleId === null) {
            return response()->json(['data' => []]);
        }

        $driver = DB::getDriverName();
        $dateExpr = $driver === 'pgsql' ? "TO_CHAR(created_at, 'YYYY-MM')" : "strftime('%Y-%m', created_at)";

        // Only count customer accounts; internal staff/manager/admin are excluded.
        $rows = DB::table('users')
            ->join('model_has_roles', function ($join) use ($customerRoleId): void {
                $join->on('model_has_roles.model_id', '=', 'users.id')
                    ->where('model_has_roles.model_type', '=', User::class)
                    ->where('model_has_roles.role_id', '=', $customerRoleId);
            })
            ->selectRaw("{$dateExpr} as period, COUNT(*) as new_users")
            ->groupByRaw($dateExpr)
            ->orderBy('period')
            ->get();

        return response()->json(['data' => $rows]);
    }

    public function export(Request $request, string $type): StreamedResponse|JsonResponse
    {
        $allowed = ['orders', 'products', 'inventory', 'revenue', 'users'];
        if (! in_array($type, $allowed, true)) {
            return response()->json(['message' => 'Loại dữ liệu xuất không hợp lệ.'], 422);
        }

        if ($type === 'users' && ! $request->user()->hasRole(RoleName::Admin->value)) {
            return response()->json(['message' => 'Chỉ Admin mới có quyền xuất dữ liệu người dùng.'], 403);
        }

        $filename = sprintf('mbike-%s-%s.csv', $type, now()->format('Ymd-His'));

        return response()->streamDownload(function () use ($type): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }
            fwrite($out, "\xEF\xBB\xBF");

            $table = match ($type) {
                'orders', 'revenue' => 'orders',
                'products' => 'products',
                'inventory' => 'inventories',
                'users' => 'users',
            };

            if (! Schema::hasTable($table)) {
                fputcsv($out, ['notice']);
                fputcsv($out, ["Table {$table} has not been migrated yet."]);
                fclose($out);

                return;
            }

            $rows = DB::table($table)->limit(1000)->get();
            if ($rows->isEmpty()) {
                fputcsv($out, ['empty']);
                fclose($out);

                return;
            }

            $headers = array_keys((array) $rows->first());
            fputcsv($out, $headers);
            foreach ($rows as $row) {
                fputcsv($out, array_values((array) $row));
            }
            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    private function applyRevenueFilter(Builder $query, string $prefix = ''): Builder
    {
        return $query
            ->where("{$prefix}payment_status", '!=', PaymentStatus::Refunded->value)
            ->whereNotIn("{$prefix}status", OrderStatus::excludedFromRevenueStatuses())
            ->where(function (Builder $q) use ($prefix): void {
                $q->whereIn("{$prefix}status", OrderStatus::revenueStatuses())
                    ->orWhere("{$prefix}payment_status", PaymentStatus::Paid->value);
            });
    }
}
