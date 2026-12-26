"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import API from "../../services/api";

type Flight = {
  flight_no?: string;
  from?: string;
  to?: string;
  airline_id?: number | string;
  departure_time?: string;
  arrival_time?: string;
};

type Booking = {
  id?: number | string;
  pnr?: string | null;
  ticket_number?: string | null;
  flight?: Flight;
  passenger_name?: string;
  passport?: string;
  nationality?: string;
  date_of_birth?: string;
  gender?: string;
  phone?: string;
  email?: string;
  journey_type?: string;
  travel_class?: string;
  booking_status?: string;
  adults?: number;
  children?: number;
  infants?: number;
  total_amount?: number | string;
  payment_status?: string;
  remarks?: string | null;
};

type BookingConfirmationData = {
  success?: boolean;
  message?: string;
  booking?: Booking;
};

const API_BASE = API.replace(/\/+$/, "");

export default function BookingConfirmationPage() {
  const router = useRouter();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  // =========================================================
  // LOAD LATEST BOOKING FROM BACKEND
  // =========================================================

  const loadBooking = useCallback(async () => {
    const token = localStorage.getItem("token");
    const savedData = localStorage.getItem(
      "booking_confirmation"
    );

    if (!token) {
      router.push("/login");
      return;
    }

    if (!savedData) {
      router.push("/bookings");
      return;
    }

    try {
      const parsedData: BookingConfirmationData =
        JSON.parse(savedData);

      const bookingId = parsedData?.booking?.id;

      if (!bookingId) {
        throw new Error("Booking reference not found.");
      }

      const response = await fetch(
        `${API_BASE}/bookings/${bookingId}`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        }
      );

      if (response.status === 401) {
        localStorage.removeItem("token");
        router.push("/login");
        return;
      }

      const data: BookingConfirmationData =
        await response.json();

      if (response.status === 404) {
        throw new Error("Booking record was not found.");
      }

      if (!response.ok || !data.success || !data.booking) {
        throw new Error(
          data.message ||
            "Unable to load booking information."
        );
      }

      setBooking(data.booking);

      localStorage.setItem(
        "booking_confirmation",
        JSON.stringify(data)
      );

      setError("");
    } catch (loadError) {
      console.error(
        "Booking confirmation error:",
        loadError
      );

      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load booking information."
      );
    }
  }, [router]);

  // =========================================================
  // INITIAL LOAD
  // =========================================================

  useEffect(() => {
    let cancelled = false;

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          await loadBooking();
        } finally {
          if (!cancelled) {
            setLoading(false);
          }
        }
      })();
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [loadBooking]);

  // =========================================================
  // REFRESH LATEST STATUS
  // =========================================================

  const refreshBooking = async () => {
    setRefreshing(true);

    try {
      await loadBooking();
    } finally {
      setRefreshing(false);
    }
  };

  // =========================================================
  // ACTIONS
  // =========================================================

  const printRequest = () => {
    window.print();
  };

  const goToBookings = () => {
    router.push("/bookings");
  };

  const goToDashboard = () => {
    router.push("/dashboard");
  };

  // =========================================================
  // DATE FORMAT
  // =========================================================

  const formatDate = (date?: string) => {
    if (!date) return "-";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "-";
    }

    return parsedDate.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatDateTime = (date?: string) => {
    if (!date) return "-";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "-";
    }

    return parsedDate.toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // =========================================================
  // LOADING
  // =========================================================

  if (loading) {
    return (
      <div className="container py-5 text-center">
        <div className="spinner-border text-primary" />
        <p className="mt-3">
          Loading booking request...
        </p>
      </div>
    );
  }

  // =========================================================
  // ERROR / BOOKING NOT FOUND
  // =========================================================

  if (!booking) {
    return (
      <div className="container py-5">
        <div className="alert alert-danger">
          {error || "Booking information not found."}
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={goToBookings}
        >
          My Bookings
        </button>
      </div>
    );
  }

  // =========================================================
  // BOOKING STATUS
  // =========================================================

  const flight = booking.flight;

  const status = (
    booking.booking_status || "Pending"
  ).toLowerCase();

  const isConfirmed = status === "confirmed";
  const isRejected = status === "rejected";
  const isCancelled =
    status === "cancelled" || status === "canceled";
  const isPending = status === "pending";

  const statusLabel = isConfirmed
    ? "Confirmed"
    : isRejected
      ? "Rejected"
      : isCancelled
        ? "Cancelled"
        : "Pending";

  const statusClass = isConfirmed
    ? "bg-success"
    : isRejected || isCancelled
      ? "bg-danger"
      : "bg-warning text-dark";

  const paymentStatus =
    booking.payment_status || "Pending";

  const paymentClass =
    paymentStatus.toLowerCase() === "paid"
      ? "bg-success"
      : paymentStatus.toLowerCase() === "refunded"
        ? "bg-danger"
        : "bg-warning text-dark";

  return (
    <>
      <style jsx global>{`
        @media print {
          body {
            background: white !important;
          }

          .no-print {
            display: none !important;
          }

          .print-area {
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
          }

          .card {
            box-shadow: none !important;
            border: 1px solid #ddd !important;
          }
        }
      `}</style>

      <div className="container py-5 print-area">
        {/* REQUEST STATUS */}

        <div className="text-center mb-4">
          <div
            className={`rounded-circle ${
              isConfirmed
                ? "bg-success"
                : isRejected || isCancelled
                  ? "bg-danger"
                  : "bg-warning"
            } text-white d-inline-flex align-items-center justify-content-center`}
            style={{
              width: "75px",
              height: "75px",
              fontSize: "38px",
            }}
          >
            {isConfirmed
              ? "✓"
              : isRejected || isCancelled
                ? "×"
                : "!"}
          </div>

          <h2
            className={`mt-3 ${
              isConfirmed
                ? "text-success"
                : isRejected || isCancelled
                  ? "text-danger"
                  : "text-warning"
            }`}
          >
            {isConfirmed
              ? "Booking Confirmed"
              : isRejected
                ? "Booking Request Rejected"
                : isCancelled
                  ? "Booking Cancelled"
                  : "Booking Request Submitted"}
          </h2>

          <p className="text-muted">
            {isConfirmed
              ? "Your booking has been approved by Admin."
              : isRejected
                ? "Your booking request was rejected by Admin."
                : isCancelled
                  ? "This booking request has been cancelled."
                  : "Your booking request is waiting for Admin approval."}
          </p>

          <button
            type="button"
            className="btn btn-sm btn-outline-primary no-print"
            onClick={() => void refreshBooking()}
            disabled={refreshing}
          >
            {refreshing
              ? "Refreshing..."
              : "↻ Refresh Booking Status"}
          </button>

          {error && (
            <div className="alert alert-warning mt-3">
              {error}
            </div>
          )}
        </div>

        {/* BOOKING REFERENCE */}

        <div className="row justify-content-center mb-4">
          <div className="col-lg-10">
            <div className="card shadow-sm">
              <div className="card-body">
                <div className="row text-center">
                  <div className="col-md-4 mb-3 mb-md-0">
                    <small className="text-muted">
                      Booking ID
                    </small>

                    <h4 className="fw-bold text-primary mt-2">
                      {booking.id ?? "-"}
                    </h4>
                  </div>

                  <div className="col-md-4 mb-3 mb-md-0">
                    <small className="text-muted">
                      Booking Status
                    </small>

                    <div className="mt-2">
                      <span
                        className={`badge ${statusClass} fs-6`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                  </div>

                  <div className="col-md-4">
                    <small className="text-muted">
                      PNR / Ticket
                    </small>

                    {isConfirmed ? (
                      <>
                        <div className="fw-bold text-primary mt-2">
                          PNR: {booking.pnr || "Not available"}
                        </div>

                        <div className="fw-bold mt-1">
                          Ticket:{" "}
                          {booking.ticket_number || "Not available"}
                        </div>
                      </>
                    ) : (
                      <div className="text-muted mt-2">
                        Generated after Admin approval
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* PENDING NOTICE */}

        {isPending && (
          <div className="row justify-content-center mb-4">
            <div className="col-lg-10">
              <div className="alert alert-warning">
                <h6 className="fw-bold">
                  Waiting for Admin Approval
                </h6>

                <p className="mb-0">
                  Your request is not a confirmed ticket.
                  No wallet amount has been deducted at this
                  stage. Admin will verify the flight,
                  available seats, current fare and wallet
                  balance before approval. PNR and ticket
                  number will be generated only after
                  successful approval.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* REJECTED NOTICE */}

        {isRejected && (
          <div className="row justify-content-center mb-4">
            <div className="col-lg-10">
              <div className="alert alert-danger">
                <strong>Booking Rejected:</strong>{" "}
                {booking.remarks ||
                  "Please contact AirFly Admin for details."}
                <p className="mb-0 mt-2">
                  No wallet deduction or ticket issuance was
                  made for this rejected request.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* CANCELLED NOTICE */}

        {isCancelled && (
          <div className="row justify-content-center mb-4">
            <div className="col-lg-10">
              <div className="alert alert-danger">
                <strong>Booking Cancelled.</strong>
                {booking.remarks
                  ? ` ${booking.remarks}`
                  : ""}
              </div>
            </div>
          </div>
        )}

        {/* FLIGHT DETAILS */}

        <div className="row justify-content-center">
          <div className="col-lg-10">
            <div className="card shadow-sm mb-4">
              <div className="card-header bg-primary text-white">
                <h5 className="mb-0">
                  Flight Details
                </h5>
              </div>

              <div className="card-body">
                <div className="row">
                  <div className="col-md-3 mb-3">
                    <small className="text-muted">
                      Flight
                    </small>

                    <div className="fw-bold">
                      {flight?.flight_no || "-"}
                    </div>
                  </div>

                  <div className="col-md-3 mb-3">
                    <small className="text-muted">
                      From
                    </small>

                    <div className="fw-bold">
                      {flight?.from || "-"}
                    </div>
                  </div>

                  <div className="col-md-3 mb-3">
                    <small className="text-muted">
                      To
                    </small>

                    <div className="fw-bold">
                      {flight?.to || "-"}
                    </div>
                  </div>

                  <div className="col-md-3 mb-3">
                    <small className="text-muted">
                      Airline ID
                    </small>

                    <div className="fw-bold">
                      {flight?.airline_id ?? "-"}
                    </div>
                  </div>
                </div>

                <hr />

                <div className="row">
                  <div className="col-md-6">
                    <small className="text-muted">
                      Departure
                    </small>

                    <div className="fw-bold">
                      {formatDateTime(flight?.departure_time)}
                    </div>
                  </div>

                  <div className="col-md-6">
                    <small className="text-muted">
                      Arrival
                    </small>

                    <div className="fw-bold">
                      {formatDateTime(flight?.arrival_time)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* PASSENGER DETAILS */}

            <div className="card shadow-sm mb-4">
              <div className="card-header bg-success text-white">
                <h5 className="mb-0">
                  Passenger Information
                </h5>
              </div>

              <div className="card-body">
                <div className="row">
                  <div className="col-md-6 mb-3">
                    <small className="text-muted">
                      Passenger Name
                    </small>

                    <div className="fw-bold">
                      {booking.passenger_name || "-"}
                    </div>
                  </div>

                  <div className="col-md-6 mb-3">
                    <small className="text-muted">
                      Passport
                    </small>

                    <div className="fw-bold">
                      {booking.passport || "-"}
                    </div>
                  </div>

                  <div className="col-md-4 mb-3">
                    <small className="text-muted">
                      Nationality
                    </small>

                    <div className="fw-bold">
                      {booking.nationality || "-"}
                    </div>
                  </div>

                  <div className="col-md-4 mb-3">
                    <small className="text-muted">
                      Date of Birth
                    </small>

                    <div className="fw-bold">
                      {formatDate(booking.date_of_birth)}
                    </div>
                  </div>

                  <div className="col-md-4 mb-3">
                    <small className="text-muted">
                      Gender
                    </small>

                    <div className="fw-bold">
                      {booking.gender || "-"}
                    </div>
                  </div>

                  <div className="col-md-6 mb-3">
                    <small className="text-muted">
                      Phone
                    </small>

                    <div className="fw-bold">
                      {booking.phone || "-"}
                    </div>
                  </div>

                  <div className="col-md-6 mb-3">
                    <small className="text-muted">
                      Email
                    </small>

                    <div className="fw-bold">
                      {booking.email || "-"}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* BOOKING DETAILS */}

            <div className="card shadow-sm mb-4">
              <div className="card-header">
                <h5 className="mb-0">
                  Booking Details
                </h5>
              </div>

              <div className="card-body">
                <div className="row">
                  <div className="col-md-4 mb-3">
                    <small className="text-muted">
                      Journey Type
                    </small>

                    <div className="fw-bold">
                      {booking.journey_type || "-"}
                    </div>
                  </div>

                  <div className="col-md-4 mb-3">
                    <small className="text-muted">
                      Travel Class
                    </small>

                    <div className="fw-bold">
                      {booking.travel_class || "-"}
                    </div>
                  </div>

                  <div className="col-md-4 mb-3">
                    <small className="text-muted">
                      Booking Status
                    </small>

                    <div>
                      <span
                        className={`badge ${statusClass}`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                  </div>

                  <div className="col-md-4 mb-3">
                    <small className="text-muted">
                      Adults
                    </small>

                    <div className="fw-bold">
                      {booking.adults ?? 0}
                    </div>
                  </div>

                  <div className="col-md-4 mb-3">
                    <small className="text-muted">
                      Children
                    </small>

                    <div className="fw-bold">
                      {booking.children ?? 0}
                    </div>
                  </div>

                  <div className="col-md-4 mb-3">
                    <small className="text-muted">
                      Infants
                    </small>

                    <div className="fw-bold">
                      {booking.infants ?? 0}
                    </div>
                  </div>
                </div>

                {booking.remarks && (
                  <div className="alert alert-secondary mb-0">
                    <strong>Remarks:</strong>{" "}
                    {booking.remarks}
                  </div>
                )}
              </div>
            </div>

            {/* PAYMENT INFORMATION */}

            <div className="card shadow-sm mb-4">
              <div className="card-header bg-dark text-white">
                <h5 className="mb-0">
                  Payment Information
                </h5>
              </div>

              <div className="card-body">
                <div className="row">
                  <div className="col-md-6 mb-3">
                    <small className="text-muted">
                      Estimated / Final Amount
                    </small>

                    <h4 className="text-success fw-bold">
                      ৳{" "}
                      {Number(
                        booking.total_amount || 0
                      ).toLocaleString("en-BD")}
                    </h4>
                  </div>

                  <div className="col-md-6 mb-3">
                    <small className="text-muted">
                      Payment Status
                    </small>

                    <div>
                      <span
                        className={`badge ${paymentClass} fs-6`}
                      >
                        {paymentStatus}
                      </span>
                    </div>
                  </div>
                </div>

                {!isConfirmed && (
                  <div className="alert alert-info mb-0">
                    Wallet deduction will take place only
                    after successful Admin approval.
                  </div>
                )}

                {isConfirmed && (
                  <div className="alert alert-success mb-0">
                    Admin has approved this booking and the
                    booking amount has been deducted from
                    the Agent wallet.
                  </div>
                )}
              </div>
            </div>

            {/* ACTION BUTTONS */}

            <div className="d-flex gap-2 justify-content-center no-print flex-wrap">
              <button
                type="button"
                className="btn btn-primary"
                onClick={printRequest}
              >
                🖨 Print Booking Details
              </button>

              <button
                type="button"
                className="btn btn-outline-primary"
                onClick={goToBookings}
              >
                My Bookings
              </button>

              <button
                type="button"
                className="btn btn-outline-success"
                onClick={goToDashboard}
              >
                Dashboard
              </button>
            </div>

            <div className="text-center text-muted mt-5">
              <small>
                Air Fly International
              </small>

              <br />

              <small>
                {isConfirmed
                  ? "Your booking has been approved. Please keep your PNR and ticket number for reference."
                  : "This document is a booking request summary, not a confirmed flight ticket."}
              </small>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
