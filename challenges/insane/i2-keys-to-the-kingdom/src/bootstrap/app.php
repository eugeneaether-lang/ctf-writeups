<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Foundation\Configuration\Exceptions;
use Symfony\Component\HttpFoundation\Response;

$app = Application::configure(basePath: dirname(__DIR__))
    ->withRouting(web: __DIR__ . '/../routes/web.php')
    ->withMiddleware(function (Middleware $middleware) {
        // Managed stands are reached through the platform TLS proxy. Honour its
        // forwarded scheme so post-redirects never downgrade players to HTTP.
        $middleware->trustProxies(at: '*');
        $middleware->redirectGuestsTo('/login');
        $middleware->redirectUsersTo('/clients');
    })
    ->withExceptions(function (Exceptions $exceptions) {
        $exceptions->respond(function (Response $response) {
            $errors = [
                404 => ['Страница не найдена', 'Проверьте адрес или вернитесь к списку клиентов.'],
                419 => ['Страница устарела', 'Обновите страницу и повторите действие.'],
                429 => ['Слишком много попыток', 'Подождите минуту и попробуйте ещё раз.'],
            ];
            $code = $response->getStatusCode();
            if (!isset($errors[$code]) || request()->expectsJson()) {
                return $response;
            }
            [$title, $message] = $errors[$code];
            return response()->view('layout', [
                'page' => 'error', 'title' => $title, 'user' => auth()->user()?->toArray(),
                'csrf' => csrf_token(), 'errorCode' => $code, 'errorTitle' => $title, 'errorMessage' => $message,
            ], $code, $response->headers->all());
        });
    })
    ->create();

$storagePath = getenv('LARAVEL_STORAGE_PATH');
if ($storagePath !== false && $storagePath !== '') {
    $app->useStoragePath($storagePath);
}
return $app;
