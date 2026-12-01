<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use RuntimeException;

return new class extends Migration
{
    public function up(): void
    {
        // Allow incomplete parent fields for draft offers.
        DB::statement("
            ALTER TABLE group_fare_offers
            MODIFY airline_name VARCHAR(255) NULL,
            MODIFY departure_date DATE NULL,
            MODIFY fare DECIMAL(12,2) NULL
        ");

        // Allow incomplete flight and inventory details for draft dates.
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
        // Never restore NOT NULL while incomplete records exist.
        $hasIncompleteOffers = DB::table('group_fare_offers')
            ->where(function ($query) {
                $query->whereNull('airline_name')
                    ->orWhereNull('departure_date')
                    ->orWhereNull('fare');
            })
            ->exists();

        $hasIncompleteDates = DB::table('group_fare_offer_dates')
            ->where(function ($query) {
                $query->whereNull('airline_name')
                    ->orWhereNull('flight_number')
                    ->orWhereNull('fare')
                    ->orWhereNull('flight_type')
                    ->orWhereNull('connection_type')
                    ->orWhereNull('total_seats')
                    ->orWhereNull('available_seats');
            })
            ->exists();

        if ($hasIncompleteOffers || $hasIncompleteDates) {
            throw new RuntimeException(
                'Cannot roll back Group Fare draft columns while incomplete records exist. Complete those records first.'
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
