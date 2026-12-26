"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import API from "../../../services/api";

type FareStatus = "draft" | "published" | "unpublished";
type FlightType = "Morning" | "Day" | "Evening" | "Night" | "Morning/Night";
type ConnectionType = "Direct" | "Connecting";

type GroupFareDate = {
  id?: number;
  departure_date: string;
  airline_name: string | null;
  flight_number: string | null;
  fare: string | number | null;
  currency: string;
  flight_type: FlightType | null;
  meal_info?: string | null;
  transit_hours: number | string | null;
  transit_minutes: number | string | null;
  connection_type: ConnectionType | null;
  stops: number | string | null;
  total_seats: number | string | null;
  available_seats: number | string | null;
  is_active: boolean;
};

type ParsedDate = GroupFareDate & {
  airline_code?: string;
  notice_food?: string;
  notice_tag?: string;
};

type GroupFareOffer = {
  id: number;
  origin: string;
  destination: string;
