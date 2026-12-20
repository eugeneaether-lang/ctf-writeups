<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function () {
            if (DB::table('users')->where('id', 1)->exists()) {
                return;
            }
            $password = env('CRM_OPERATOR_PASSWORD');
            if (!is_string($password) || $password === '') {
                throw new \RuntimeException('Set CRM_OPERATOR_PASSWORD for the initial seed.');
            }
            $fixtures = require database_path('fixtures.php');
            DB::table('users')->insert($fixtures['user'] + ['id' => 1, 'password' => Hash::make($password)]);
            foreach ($fixtures['clients'] as $client) {
                $events = $client['history'];
                unset($client['history'], $client['owner']);
                $client['next_contact'] = $client['next_contact'] ?: null;
                DB::table('clients')->insert($client + ['user_id' => 1]);
                foreach ($events as $event) {
                    DB::table('client_events')->insert($event + ['client_id' => $client['id']]);
                }
            }
        });
    }
}
