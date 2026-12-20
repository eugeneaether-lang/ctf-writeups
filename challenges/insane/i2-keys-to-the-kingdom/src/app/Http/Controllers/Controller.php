<?php

namespace App\Http\Controllers;

use Illuminate\Http\Response;

abstract class Controller
{
    protected function page(string $page, string $title, array $data = [], int $status = 200): Response
    {
        return response()->view('layout', $data + [
            'shiftAvailable' => true, 'page' => $page, 'title' => $title, 'user' => auth()->user()?->toArray(),
            'csrf' => csrf_token(), 'flash' => session('flash'), 'errors' => [], 'values' => [],
        ], $status, ['Cache-Control' => 'no-store']);
    }
}
