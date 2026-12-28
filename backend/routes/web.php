<?php

use Illuminate\Support\Facades\Route;

Route::get('/', fn () => response()->json([
    'name' => config('app.name'),
    'message' => 'MBike API - xem /api/v1/health',
    'docs' => '/api/v1/health',
]));
