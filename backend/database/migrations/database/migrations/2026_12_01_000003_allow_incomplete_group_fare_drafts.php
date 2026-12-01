<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        /*
         * Parent offer fields:
         * Allow incomplete draft offers.
         */
        DB::statement("
            ALTER TABLE group_fare_offers
            MODIFY airline_name VARCHAR(255) NULL,
            MODIFY departure_date DATE NULL,
            MODIFY fare DECIMAL(12,2) NULL
        ");

        /*
         * Date-wise offer fields:
         * Allow Admin to save dates before completing
         * airline, flight, fare and seat inventory.
         */
        DB::statement("
            ALTER TABLE group_fare_offer_dates
            MODIFY airline_name VARCHAR(255) NULL,
            MODIFY flight_number VARCHAR(255) NULL,
            MODIFY fare DECIMAL(12,2) NULL,
            MODIFY flight_type VARCHAR(255) NULL,
            MODIFY connection_type VARCHAR(255) NULL,
            MODIFY total_seats INT UNSIGNED NULL,
            MODIFY available_seats INT UNSIGNED NULL
        ");
    }

    public function down(): void
    {
        /*
         * Do not restore NOT NULL constraints if draft records
         * contain NULL values. This prevents rollback from
         * failing or silently replacing missing information.
         */
        $hasNullValues =
            DB::table('group_fare_offers')
                ->whereNull('airline_name')
                ->orWhereNull('departure_date')
                ->orWhereNull('fare')
                ->exists()
            ||
            DB::table('group_fare_offer_dates')
                ->whereNull('airline_name')
                ->orWhereNull('flight_number')
                ->orWhereNull('fare')
                ->orWhereNull('flight_type')
                ->orWhereNull('connection_type')
                ->orWhereNull('total_seats')
                ->orWhereNull('available_seats')
                ->exists();

        if ($hasNullValues) {
            throw new RuntimeException(
                'Cannot rollback: incomplete Group Fare draft records exist.'
            );
        }

        DB::statement("
            ALTER TABLE group_fare_offers
            MODIFY airline_name VARCHAR(255) NOT NULL,
            MODIFY departure_date DATE NOT NULL,
            MODIFY fare DECIMAL(12,2) NOT NULL
        ");

        DB::statement("
            ALTER TABLE group_fare_offer_dates
            MODIFY airline_name VARCHAR(255) NOT NULL,
            MODIFY flight_number VARCHAR(255) NOT NULL,
            MODIFY fare DECIMAL(12,2) NOT NULL,
            MODIFY flight_type VARCHAR(255) NOT NULL,
            MODIFY connection_type VARCHAR(255) NOT NULL,
            MODIFY total_seats INT UNSIGNED NOT NULL,
            MODIFY available_seats INT UNSIGNED NOT NULL
        ");
    }
};
