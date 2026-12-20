<?php

use App\Http\Controllers\AccountController;
use App\Http\Controllers\ClientController;
use App\Http\Controllers\ShiftController;
use Illuminate\Support\Facades\Route;

Route::pattern('id', '[1-9][0-9]*');
Route::get('/up', fn () => response('ok', 200, ['Content-Type' => 'text/plain']));
Route::get('/', fn () => redirect(auth()->check() ? '/clients' : '/shift'));
Route::match(['get', 'post'], '/shift', [ShiftController::class, 'desk']);
Route::get('/shift/archive', [ShiftController::class, 'export']);
Route::middleware('guest')->group(function () {
    Route::get('/login', [AccountController::class, 'login'])->name('login');
    Route::post('/login', [AccountController::class, 'login'])->middleware('throttle:12,1');
});
Route::middleware('auth')->group(function () {
    Route::post('/logout', [AccountController::class, 'logout']);
    Route::match(['get', 'post'], '/profile', [AccountController::class, 'profile']);
    Route::get('/clients', [ClientController::class, 'index']);
    Route::match(['get', 'post'], '/clients/new', [ClientController::class, 'form']);
    Route::get('/clients/{id}', [ClientController::class, 'index']);
    Route::match(['get', 'post'], '/clients/{id}/edit', [ClientController::class, 'form']);
    Route::post('/clients/{id}/notes', [ClientController::class, 'notes']);
});
