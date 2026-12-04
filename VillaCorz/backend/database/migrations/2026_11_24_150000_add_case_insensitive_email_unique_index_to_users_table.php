<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() === 'mysql') {
            if ($this->isMariaDb()) {
                // The email column's *_ci collation already enforces case-insensitive uniqueness.
                return;
            }

            DB::statement('CREATE UNIQUE INDEX users_email_lower_unique ON users ((LOWER(email)))');

            return;
        }

        DB::statement('CREATE UNIQUE INDEX users_email_lower_unique ON users (LOWER(email))');
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'mysql') {
            if ($this->isMariaDb()) {
                return;
            }

            DB::statement('DROP INDEX users_email_lower_unique ON users');

            return;
        }

        DB::statement('DROP INDEX users_email_lower_unique');
    }

    private function isMariaDb(): bool
    {
        return stripos(
            (string) DB::getPdo()->getAttribute(\PDO::ATTR_SERVER_VERSION),
            'MariaDB',
        ) !== false;
    }
};
