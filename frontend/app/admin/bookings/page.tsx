"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import API from "../../../services/api";

type Flight = {
  id: number;
  flight_no?: string;
  from?: string;
  to?: string;
  departure_time?: string;
  arrival_time?: string;
  economy_fare?: string | number;
  business_fare?: string | number;
  available_seats?: number;
  status?: boolean | number;
};

type Agent = {
  id: number;
  name?: string;
  agency_name?: string;
  company_name?: string;
  email?: string;
  phone?: string;
};

type Booking = {
  id: number;
  agent_id: number;
  flight_id: number;
  pnr: string | null;
  passenger_name: string;
  passport: string;
  nationality: string;
  date_of_birth: string;
  gender: string;
  phone: string;
  email: string;
  journey_type: string;
  travel_class: string;
  adults: number;
  children: number;
  infants: number;
  total_amount: string | number;
  ticket_number: string | null;
  payment_status: string;
  booking_status: string;
  remarks?: string | null;
  created_at: string;
  updated_at: string;
  flight?: Flight;
  agent?: Agent;
};

type StatusFilter =
  | "All"
  | "Pending"
  | "Confirmed"
  | "Rejected"
  | "Cancelled";

type ApiResponse = {
  success?: boolean;
  message?: string;
  bookings?: Booking[];
};

export default function AdminBookingsPage() {
  const router = useRouter();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("Pending");
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectRemarks, setRejectRemarks] = useState("");

  const getToken = useCallback(() => {
    return localStorage.getItem("admin_token");
  }, []);

  const fetchBookings = useCallback(async () => {
    const token = getToken();

    if (!token) {
      router.push("/admin/login");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API.replace(/\/+$/, "")}/admin/bookings`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        }
      );

      const data: ApiResponse = await response.json();

      if (response.status === 401 || response.status === 403) {
        localStorage.removeItem("admin_token");
        router.push("/admin/login");
        return;
      }

      if (response.ok && data.success) {
        setBookings(
          Array.isArray(data.bookings) ? data.bookings : []
        );
      } else {
        setError(data.message || "Unable to load booking requests.");
      }
    } catch (err) {
      console.error("Admin bookings error:", err);
      setError(
        "Cannot connect to Laravel API. Please check the backend connection."
      );
    } finally {
      setLoading(false);
    }
  }, [getToken, router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchBookings();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [fetchBookings]);

  const approveBooking = async (booking: Booking) => {
    const confirmed = window.confirm(
      `Approve Booking #${booking.id} for ${booking.passenger_name}?\n\nWallet will be debited and seats will be deducted after successful approval.`
    );

    if (!confirmed) return;

    const token = getToken();

    if (!token) {
      router.push("/admin/login");
      return;
    }

    setProcessingId(booking.id);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `${API.replace(/\/+$/, "")}/admin/bookings/${booking.id}/approve`,
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      const data: {
        success?: boolean;
        message?: string;
        booking?: Booking;
      } = await response.json();

      if (response.status === 401 || response.status === 403) {
        localStorage.removeItem("admin_token");
        router.push("/admin/login");
        return;
      }

      if (!response.ok || !data.success) {
        setError(data.message || "Booking approval failed.");
        return;
      }

      setSuccess(
        data.message || `Booking #${booking.id} approved successfully.`
      );

      await fetchBookings();
    } catch (err) {
      console.error("Approve booking error:", err);
      setError("Unable to approve booking. Please try again.");
    } finally {
      setProcessingId(null);
    }
  };

  const rejectBooking = async (booking: Booking) => {
    const token = getToken();

    if (!token) {
      router.push("/admin/login");
      return;
    }

    setProcessingId(booking.id);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `${API.replace(/\/+$/, "")}/admin/bookings/${booking.id}/reject`,
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            remarks: rejectRemarks.trim() || null,
          }),
        }
      );

      const data: {
        success?: boolean;
        message?: string;
      } = await response.json();

      if (response.status === 401 || response.status === 403) {
        localStorage.removeItem("admin_token");
        router.push("/admin/login");
        return;
      }

      if (!response.ok || !data.success) {
        setError(data.message || "Booking rejection failed.");
        return;
      }

      setSuccess(
        data.message || `Booking #${booking.id} rejected successfully.`
      );

      setRejectingId(null);
      setRejectRemarks("");

      await fetchBookings();
    } catch (err) {
      console.error("Reject booking error:", err);
      setError("Unable to reject booking. Please try again.");
    } finally {
      setProcessingId(null);
    }
  };

  const formatDate = (date?: string) => {
    if (!date) return "N/A";

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) {
      return date;
    }

    return parsed.toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatMoney = (amount?: string | number) => {
    const value = Number(amount || 0);

    return value.toLocaleString("en-BD", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const getStatusClass = (status?: string) => {
    const value = (status || "").toLowerCase();

    if (value === "confirmed") return "bg-success";
    if (value === "pending") return "bg-warning text-dark";
    if (value === "rejected" || value === "cancelled") {
      return "bg-danger";
    }

    return "bg-secondary";
  };

  const filteredBookings = useMemo(() => {
    if (filter === "All") return bookings;

    return bookings.filter(
      (booking) =>
        booking.booking_status?.toLowerCase() === filter.toLowerCase()
    );
  }, [bookings, filter]);

  const pendingCount = bookings.filter(
    (booking) => booking.booking_status?.toLowerCase() === "pending"
  ).length;

  const confirmedCount = bookings.filter(
    (booking) => booking.booking_status?.toLowerCase() === "confirmed"
  ).length;

  const rejectedCount = bookings.filter(
    (booking) => booking.booking_status?.toLowerCase() === "rejected"
  ).length;

  const cancelledCount = bookings.filter(
    (booking) => booking.booking_status?.toLowerCase() === "cancelled"
  ).length;

  const getAgentName = (booking: Booking) => {
    return (
      booking.agent?.agency_name ||
      booking.agent?.company_name ||
      booking.agent?.name ||
      `Agent #${booking.agent_id}`
    );
  };

  return (
    <div
      className="container-fluid py-4"
      style={{ background: "#f8f9fa", minHeight: "100vh" }}
    >
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
        <div>
          <h2 className="fw-bold mb-1">Booking Approval</h2>
          <p className="text-muted mb-0">
            Review and manage agent flight booking requests
          </p>
        </div>

        <button
          type="button"
          className="btn btn-outline-primary"
          onClick={() => void fetchBookings()}
          disabled={loading || processingId !== null}
        >
          {loading ? "Refreshing..." : "↻ Refresh"}
        </button>
      </div>

      <div className="alert alert-info">
        <strong>Admin Approval Policy:</strong> Wallet deduction, seat
        deduction, PNR generation and ticket generation happen only after
        successful approval.
      </div>

      {success && (
        <div className="alert alert-success" role="alert">
          {success}
        </div>
      )}

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      <div className="row g-3 mb-4">
        <div className="col-md-3">
          <div className="card border-0 shadow-sm h-100">
            <div className="card-body">
              <small className="text-muted">Pending</small>
              <h3 className="fw-bold text-warning mb-0 mt-2">
                {pendingCount}
              </h3>
            </div>
          </div>
        </div>

        <div className="col-md-3">
          <div className="card border-0 shadow-sm h-100">
            <div className="card-body">
              <small className="text-muted">Confirmed</small>
              <h3 className="fw-bold text-success mb-0 mt-2">
                {confirmedCount}
              </h3>
            </div>
          </div>
        </div>

        <div className="col-md-3">
          <div className="card border-0 shadow-sm h-100">
            <div className="card-body">
              <small className="text-muted">Rejected</small>
              <h3 className="fw-bold text-danger mb-0 mt-2">
                {rejectedCount}
              </h3>
            </div>
          </div>
        </div>

        <div className="col-md-3">
          <div className="card border-0 shadow-sm h-100">
            <div className="card-body">
              <small className="text-muted">Cancelled</small>
              <h3 className="fw-bold text-secondary mb-0 mt-2">
                {cancelledCount}
              </h3>
            </div>
          </div>
        </div>
      </div>

      <div className="card border-0 shadow-sm">
        <div className="card-header bg-white py-3">
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-3">
            <h5 className="fw-bold mb-0">All Booking Requests</h5>

            <div className="d-flex align-items-center gap-2">
              <label htmlFor="booking-filter" className="text-muted">
                Status:
              </label>

              <select
                id="booking-filter"
                className="form-select form-select-sm"
                style={{ width: "160px" }}
                value={filter}
                onChange={(event) =>
                  setFilter(event.target.value as StatusFilter)
                }
              >
                <option value="Pending">Pending</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Rejected">Rejected</option>
                <option value="Cancelled">Cancelled</option>
                <option value="All">All Bookings</option>
              </select>
            </div>
          </div>
        </div>

        <div className="card-body p-0">
          {loading && (
            <div className="text-center py-5">
              <div
                className="spinner-border text-primary mb-3"
                role="status"
              />
              <p className="text-muted mb-0">Loading booking requests...</p>
            </div>
          )}

          {!loading && filteredBookings.length === 0 && (
            <div className="text-center py-5">
              <div style={{ fontSize: "48px" }}>✈️</div>
              <h5 className="mt-3">No bookings found</h5>
              <p className="text-muted mb-0">
                No {filter === "All" ? "" : filter.toLowerCase() + " "}
                booking requests are available.
              </p>
            </div>
          )}

          {!loading && filteredBookings.length > 0 && (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th className="px-3">Booking</th>
                    <th>Agent</th>
                    <th>Passenger</th>
                    <th>Flight</th>
                    <th>Passengers</th>
                    <th>Amount</th>
                    <th>Payment</th>
                    <th>Status</th>
                    <th className="text-center">Action</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredBookings.map((booking) => (
                    <tr key={booking.id}>
                      <td className="px-3">
                        <div className="fw-bold">#{booking.id}</div>
                        <small className="text-muted">
                          {formatDate(booking.created_at)}
                        </small>
                        <br />
                        <small className="text-muted">
                          {booking.pnr
                            ? `PNR: ${booking.pnr}`
                            : "PNR: Not generated"}
                        </small>
                      </td>

                      <td>
                        <div className="fw-semibold">
                          {getAgentName(booking)}
                        </div>
                        <small className="text-muted">
                          Agent ID: {booking.agent_id}
                        </small>
                        {booking.agent?.email && (
                          <>
                            <br />
                            <small className="text-muted">
                              {booking.agent.email}
                            </small>
                          </>
                        )}
                      </td>

                      <td>
                        <div className="fw-semibold">
                          {booking.passenger_name}
                        </div>
                        <small className="text-muted">
                          Passport: {booking.passport}
                        </small>
                        <br />
                        <small className="text-muted">
                          {booking.phone}
                        </small>
                        <br />
                        <small className="text-muted">
                          {booking.nationality}
                        </small>
                      </td>

                      <td>
                        <div className="fw-bold">
                          {booking.flight?.flight_no || "N/A"}
                        </div>
                        <div>
                          {booking.flight?.from || "N/A"} →{" "}
                          {booking.flight?.to || "N/A"}
                        </div>
                        <small className="text-muted">
                          {formatDate(booking.flight?.departure_time)}
                        </small>
                        <br />
                        <small className="text-muted">
                          Seats available:{" "}
                          {booking.flight?.available_seats ?? "N/A"}
                        </small>
                      </td>

                      <td>
                        <span className="badge bg-light text-dark border">
                          {booking.journey_type}
                        </span>
                        <br />
                        <small className="text-muted">
                          {booking.travel_class}
                        </small>
                        <br />
                        <small className="text-muted">
                          Adult: {booking.adults}
                          <br />
                          Child: {booking.children}
                          <br />
                          Infant: {booking.infants}
                        </small>
                      </td>

                      <td>
                        <div className="fw-bold text-success">
                          ৳ {formatMoney(booking.total_amount)}
                        </div>
                        {booking.ticket_number && (
                          <small className="text-muted">
                            Ticket: {booking.ticket_number}
                          </small>
                        )}
                      </td>

                      <td>
                        <span
                          className={`badge ${getStatusClass(
                            booking.payment_status
                          )}`}
                        >
                          {booking.payment_status || "Pending"}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`badge ${getStatusClass(
                            booking.booking_status
                          )}`}
                        >
                          {booking.booking_status}
                        </span>
                        {booking.remarks && (
                          <div
                            className="small text-muted mt-1"
                            style={{ maxWidth: "160px" }}
                          >
                            {booking.remarks}
                          </div>
                        )}
                      </td>

                      <td className="text-center">
                        {booking.booking_status?.toLowerCase() ===
                          "pending" && (
                          <div className="d-flex flex-column gap-2">
                            <button
                              type="button"
                              className="btn btn-sm btn-success"
                              disabled={processingId !== null}
                              onClick={() => void approveBooking(booking)}
                            >
                              {processingId === booking.id
                                ? "Processing..."
                                : "✓ Approve"}
                            </button>

                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              disabled={processingId !== null}
                              onClick={() => {
                                setRejectingId(booking.id);
                                setRejectRemarks("");
                              }}
                            >
                              ✕ Reject
                            </button>
                          </div>
                        )}

                        {booking.booking_status?.toLowerCase() !==
                          "pending" && (
                          <span className="text-muted small">
                            No action
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {rejectingId !== null && (
        <div
          className="modal d-block"
          tabIndex={-1}
          role="dialog"
          style={{ background: "rgba(0,0,0,0.5)" }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title fw-bold">
                  Reject Booking #{rejectingId}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  aria-label="Close"
                  disabled={processingId !== null}
                  onClick={() => {
                    setRejectingId(null);
                    setRejectRemarks("");
                  }}
                />
              </div>

              <div className="modal-body">
                <label
                  htmlFor="reject-remarks"
                  className="form-label fw-semibold"
                >
                  Rejection Remarks
                </label>
                <textarea
                  id="reject-remarks"
                  className="form-control"
                  rows={4}
                  maxLength={1000}
                  placeholder="Write the reason for rejecting this booking (optional)"
                  value={rejectRemarks}
                  onChange={(event) =>
                    setRejectRemarks(event.target.value)
                  }
                />
                <small className="text-muted">
                  This remark will be saved with the booking request.
                </small>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={processingId !== null}
                  onClick={() => {
                    setRejectingId(null);
                    setRejectRemarks("");
                  }}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={processingId !== null}
                  onClick={() => {
                    const booking = bookings.find(
                      (item) => item.id === rejectingId
                    );

                    if (booking) {
                      void rejectBooking(booking);
                    }
                  }}
                >
                  {processingId === rejectingId
                    ? "Rejecting..."
                    : "Confirm Rejection"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
