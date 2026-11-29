"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import API from "@/services/api";

import FlightForm from "./FlightForm";
import FlightTable, { type Flight } from "./FlightTable";
import EditFlightModal from "./EditFlightModal";

type Airline = {
  id: number | string;
  name: string;
  status?: boolean | number;
};

type ApiResponse<T> = {
  success?: boolean;
  message?: string;
  flights?: T[];
  airlines?: T[];
  flight?: T;
};

const API_URL = API.replace(/\/+$/, "");

function getHeaders(): HeadersInit {
  const token =
    typeof window !== "undefined"
      ? localStorage.getItem("admin_token") ||
        localStorage.getItem("token")
      : null;

  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function parseResponse<T>(response: Response): Promise<T> {
  const text = await response.text();

  let data: T;

  try {
    data = JSON.parse(text) as T;
  } catch {
    throw new Error(
      text || `Server returned an invalid response (${response.status}).`
    );
  }

  if (!response.ok) {
    const message =
      (data as { message?: string })?.message ||
      `Request failed (${response.status}).`;

    throw new Error(message);
  }

  return data;
}

function toDateTimeLocal(value?: string | null): string {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value.slice(0, 16).replace(" ", "T");
  }

  const offset = date.getTimezoneOffset() * 60000;

  return new Date(date.getTime() - offset)
    .toISOString()
    .slice(0, 16);
}

export default function AdminFlightsPage() {
  const [loading, setLoading] = useState(true);
  const [airlines, setAirlines] = useState<Airline[]>([]);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [search, setSearch] = useState("");

  const [airlineId, setAirlineId] = useState("");
  const [flightNo, setFlightNo] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [departureTime, setDepartureTime] = useState("");
  const [arrivalTime, setArrivalTime] = useState("");
  const [economyFare, setEconomyFare] = useState("");
  const [businessFare, setBusinessFare] = useState("");
  const [availableSeats, setAvailableSeats] = useState("");

  const [editId, setEditId] = useState<number | null>(null);
  const [editAirlineId, setEditAirlineId] = useState("");
  const [editFlightNo, setEditFlightNo] = useState("");
  const [editFrom, setEditFrom] = useState("");
  const [editTo, setEditTo] = useState("");
  const [editDepartureTime, setEditDepartureTime] = useState("");
  const [editArrivalTime, setEditArrivalTime] = useState("");
  const [editEconomyFare, setEditEconomyFare] = useState("");
  const [editBusinessFare, setEditBusinessFare] = useState("");
  const [editAvailableSeats, setEditAvailableSeats] = useState("");
  const [editStatus, setEditStatus] = useState("1");

  const [saving, setSaving] = useState(false);
  const [updating, setUpdating] = useState(false);

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadAirlines = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/airlines`, {
        method: "GET",
        headers: getHeaders(),
        cache: "no-store",
      });

      const data = await parseResponse<ApiResponse<Airline>>(response);

      setAirlines(data.airlines || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load airlines."
      );
    }
  }, []);

  const loadFlights = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/flights`, {
        method: "GET",
        headers: getHeaders(),
        cache: "no-store",
      });

      const data = await parseResponse<ApiResponse<Flight>>(response);

      setFlights(data.flights || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load flights."
      );
    }
  }, []);

  const loadPageData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      await Promise.all([loadAirlines(), loadFlights()]);
    } finally {
      setLoading(false);
    }
  }, [loadAirlines, loadFlights]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPageData();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadPageData]);

  async function saveFlight(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(`${API_URL}/flights`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          airline_id: Number(airlineId),
          flight_no: flightNo.trim().toUpperCase(),
          from: from.trim().toUpperCase(),
          to: to.trim().toUpperCase(),
          departure_time: departureTime,
          arrival_time: arrivalTime,
          economy_fare: Number(economyFare),
          business_fare: Number(businessFare),
          available_seats: Number(availableSeats),
        }),
      });

      const data = await parseResponse<ApiResponse<Flight>>(response);

      setNotice(data.message || "Flight added successfully.");

      setFlightNo("");
      setFrom("");
      setTo("");
      setDepartureTime("");
      setArrivalTime("");
      setEconomyFare("");
      setBusinessFare("");
      setAvailableSeats("");

      await loadFlights();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to add flight."
      );
    } finally {
      setSaving(false);
    }
  }

  function openEditFlight(item: Flight) {
    setEditId(item.id);
    setEditAirlineId(String(item.airline_id ?? item.airline?.id ?? ""));
    setEditFlightNo(item.flight_no || "");
    setEditFrom(item.from || "");
    setEditTo(item.to || "");
    setEditDepartureTime(toDateTimeLocal(item.departure_time));
    setEditArrivalTime(toDateTimeLocal(item.arrival_time));
    setEditEconomyFare(String(item.economy_fare ?? ""));
    setEditBusinessFare(String(item.business_fare ?? ""));
    setEditAvailableSeats(String(item.available_seats ?? ""));
    setEditStatus(
      item.status === true || item.status === 1 ? "1" : "0"
    );
  }

  function closeEditFlight() {
    if (updating) return;
    setEditId(null);
  }

  async function updateFlight() {
    if (!editId || updating) return;

    setUpdating(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(`${API_URL}/flights/${editId}`, {
        method: "PUT",
        headers: getHeaders(),
        body: JSON.stringify({
          airline_id: Number(editAirlineId),
          flight_no: editFlightNo.trim().toUpperCase(),
          from: editFrom.trim().toUpperCase(),
          to: editTo.trim().toUpperCase(),
          departure_time: editDepartureTime,
          arrival_time: editArrivalTime,
          economy_fare: Number(editEconomyFare),
          business_fare: Number(editBusinessFare),
          available_seats: Number(editAvailableSeats),
          status: editStatus === "1",
        }),
      });

      const data = await parseResponse<ApiResponse<Flight>>(response);

      setNotice(data.message || "Flight updated successfully.");
      setEditId(null);

      await loadFlights();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update flight."
      );
    } finally {
      setUpdating(false);
    }
  }

  async function deleteFlight(id: number) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this flight? Flights with booking history cannot be deleted. You can deactivate them instead."
    );

    if (!confirmed) return;

    setError("");
    setNotice("");

    try {
      const response = await fetch(`${API_URL}/flights/${id}`, {
        method: "DELETE",
        headers: getHeaders(),
      });

      const data = await parseResponse<ApiResponse<Flight>>(response);

      setNotice(data.message || "Flight deleted successfully.");

      await loadFlights();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to delete flight."
      );
    }
  }

  return (
    <div className="container-fluid py-4">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h3 className="mb-1">Flight Management</h3>
          <p className="text-muted mb-0">
            Manage admin-uploaded manual flights.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-outline-primary"
          onClick={() => void loadPageData()}
          disabled={loading}
        >
          Refresh
        </button>
      </div>

      {notice && (
        <div className="alert alert-success alert-dismissible">
          {notice}
          <button
            type="button"
            className="btn-close"
            onClick={() => setNotice("")}
            aria-label="Close"
          />
        </div>
      )}

      {error && (
        <div className="alert alert-danger alert-dismissible">
          {error}
          <button
            type="button"
            className="btn-close"
            onClick={() => setError("")}
            aria-label="Close"
          />
        </div>
      )}

      <FlightForm
        airlines={airlines}
        airlineId={airlineId}
        setAirlineId={setAirlineId}
        flightNo={flightNo}
        setFlightNo={setFlightNo}
        from={from}
        setFrom={setFrom}
        to={to}
        setTo={setTo}
        departureTime={departureTime}
        setDepartureTime={setDepartureTime}
        arrivalTime={arrivalTime}
        setArrivalTime={setArrivalTime}
        economyFare={economyFare}
        setEconomyFare={setEconomyFare}
        businessFare={businessFare}
        setBusinessFare={setBusinessFare}
        availableSeats={availableSeats}
        setAvailableSeats={setAvailableSeats}
        onSubmit={saveFlight}
        saving={saving}
      />

      <FlightTable
        loading={loading}
        flights={flights}
        search={search}
        setSearch={setSearch}
        openEditFlight={openEditFlight}
        deleteFlight={deleteFlight}
      />

      <EditFlightModal
        show={editId !== null}
        airlines={airlines}
        onClose={closeEditFlight}
        onUpdate={updateFlight}
        airlineId={editAirlineId}
        setAirlineId={setEditAirlineId}
        flightNo={editFlightNo}
        setFlightNo={setEditFlightNo}
        from={editFrom}
        setFrom={setEditFrom}
        to={editTo}
        setTo={setEditTo}
        departureTime={editDepartureTime}
        setDepartureTime={setEditDepartureTime}
        arrivalTime={editArrivalTime}
        setArrivalTime={setEditArrivalTime}
        economyFare={editEconomyFare}
        setEconomyFare={setEditEconomyFare}
        businessFare={editBusinessFare}
        setBusinessFare={setEditBusinessFare}
        availableSeats={editAvailableSeats}
        setAvailableSeats={setEditAvailableSeats}
        status={editStatus}
        setStatus={setEditStatus}
        updating={updating}
      />
    </div>
  );
}
