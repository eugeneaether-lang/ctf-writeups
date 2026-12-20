<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Illuminate\Support\Facades\Validator;
use function Klyuchnitsa\Registry\input;

class AccountController extends Controller
{
    public function login(Request $request)
    {
        $email = input($request->post(), 'email');
        $errors = [];
        if ($request->isMethod('post')) {
            if (!filter_var($email, FILTER_VALIDATE_EMAIL) || mb_strlen($email) > 254) {
                $errors['email'] = 'Укажите рабочую почту в формате name@example.com.';
            }
            $password = $request->post('password');
            if (!is_string($password) || $password === '') {
                $errors['password'] = 'Введите пароль.';
            }
            if (!$errors) {
                if (strlen($password) <= 1024 && Auth::attempt(['email' => mb_strtolower($email), 'password' => $password])) {
                    $request->session()->regenerate();
                    return redirect('/clients', 303);
                }
                $errors['password'] = 'Почта или пароль не подошли. Проверьте данные и попробуйте снова.';
            }
        }
        return $this->page('login', 'Вход', ['errors' => $errors, 'values' => ['email' => $email]], $errors ? 422 : 200);
    }

    public function logout(Request $request)
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        return redirect('/login', 303);
    }

    public function profile(Request $request)
    {
        $user = $request->user();
        $values = $user->only(['name', 'position', 'email']);
        $errors = [];
        if ($request->isMethod('post')) {
            foreach (array_keys($values) as $key) {
                $values[$key] = input($request->post(), $key);
            }
            $values['email'] = mb_strtolower($values['email']);
            $validator = Validator::make($values, [
                'name' => ['required', 'max:100'],
                'email' => ['required', 'email:filter', 'max:254', Rule::unique('users')->ignore($user)],
                'position' => ['max:80'],
            ], [
                'name.*' => 'Укажите имя и фамилию, до 100 символов.',
                'email.*' => 'Укажите доступную рабочую почту в формате name@example.com.',
                'position.*' => 'Сократите должность до 80 символов.',
            ]);
            if ($validator->passes()) {
                $user->forceFill($values)->save();
                return redirect('/profile', 303)->with('flash', 'Профиль сохранён.');
            }
            foreach ($validator->errors()->keys() as $key) {
                $errors[$key] = $validator->errors()->first($key);
            }
        }
        return $this->page('profile', 'Мой профиль', compact('values', 'errors'), $errors ? 422 : 200);
    }
}
