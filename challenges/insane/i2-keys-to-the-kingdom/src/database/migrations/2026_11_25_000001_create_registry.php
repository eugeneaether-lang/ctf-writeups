<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('email')->unique();
            $table->string('position');
            $table->string('password');
        });
        Schema::create('clients', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained();
            foreach (['company', 'contact', 'email', 'status', 'industry', 'city', 'position', 'phone', 'next_action'] as $field) {
                $table->string($field);
            }
            $table->date('next_contact')->nullable();
            $table->date('updated');
            $table->text('notes');
        });
        Schema::create('client_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('client_id')->constrained()->cascadeOnDelete();
            $table->date('date');
            $table->string('author');
            $table->string('text');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('client_events');
        Schema::dropIfExists('clients');
        Schema::dropIfExists('users');
    }
};
