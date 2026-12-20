<?php

namespace App\Modules\Stats\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\HttpFoundation\StreamedResponse;

class StatsController extends Controller
{
    public function overview(): JsonResponse
    {
        $ordersCount = Schema::hasTable('orders') ? DB::table('orders')->count() : 0;
        $revenueTotal = Schema::hasTable('orders')
            ? (int) DB::table('orders')->whereIn('status', ['paid', 'delivered', 'completed'])->sum('total_amount')
            : 0;
        $productsCount = Schema::hasTable('products') ? DB::table('products')->count() : 0;
        $usersCount = Schema::hasTable('users') ? DB::table('users')->count() : 0;
        $openComplaints = Schema::hasTable('complaints')
            ? DB::table('complaints')->whereIn('status', ['new', 'received', 'processing', 'escalated'])->count()
            : 0;
        $openReports = Schema::hasTable('reports')
            ? DB::table('reports')->whereIn('status', ['new', 'received', 'processing'])->count()
            : 0;

        return response()->json([
            'data' => [
                'orders_count' => $ordersCount,
                'revenue_total' => $revenueTotal,
                'products_count' => $productsCount,
                'users_count' => $usersCount,
                'open_complaints' => $openComplaints,
                'open_reports' => $openReports,
            ],
        ]);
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

        $query = DB::table('orders')
            ->whereIn('status', ['paid', 'delivered', 'completed']);

        if ($request->filled('from')) {
            $query->whereDate('created_at', '>=', $request->string('from'));
        }
        if ($request->filled('to')) {
            $query->whereDate('created_at', '<=', $request->string('to'));
        }

        $rows = $query
            ->selectRaw("{$dateExpr} as period, COUNT(*) as orders_count, COALESCE(SUM(total_amount), 0) as revenue")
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
        if (! Schema::hasTable('order_items') || ! Schema::hasTable('products')) {
            return response()->json(['data' => []]);
        }

        $rows = DB::table('order_items')
            ->join('products', 'products.id', '=', 'order_items.product_id')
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

        $rows = DB::table('orders')
            ->whereIn('status', ['paid', 'delivered', 'completed'])
            ->selectRaw('channel, COUNT(*) as orders_count, COALESCE(SUM(total_amount), 0) as revenue')
            ->groupBy('channel')
            ->get();

        return response()->json(['data' => $rows]);
    }

    public function usersGrowth(): JsonResponse
    {
        if (! Schema::hasTable('users')) {
            return response()->json(['data' => []]);
        }

        $driver = DB::getDriverName();
        $dateExpr = $driver === 'pgsql' ? "TO_CHAR(created_at, 'YYYY-MM')" : "strftime('%Y-%m', created_at)";

        $rows = DB::table('users')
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
}

