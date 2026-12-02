"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import API from "../../../services/api";

type GroupFareOffer = {
  id: number;
  airline_name: string;
  origin: string;
  destination: string;
  departure_date: string;
  return_date?: string | null;
  fare: number | string;
  currency: string;
  available_seats: number;
  total_seats: number;
};

type GroupFareRequestPassenger = {
  id: number;
  passenger_name: string;
};

type GroupFareRequestDocument = {
  id: number;
  original_name: string;
  mime_type?: string | null;
  file_size?: number | null;
};

type GroupFareRequest = {
  id: number;
  group_fare_offer_id: number;
  group_fare_offer_date_id?: number | null;
  agent_id: number;
  passenger_count: number;

  // Request-time snapshot fields
  departure_date?: string | null;
  airline_name?: string | null;
  flight_number?: string | null;
  fare?: number | string | null;
  currency?: string | null;
  flight_type?: string | null;
  transit_hours?: number | null;
  transit_minutes?: number | null;
  connection_type?: string | null;
  stops?: number | null;
  total_seats?: number | null;
  available_seats?: number | null;

  contact_person: string;
  contact_number: string;
  contact_email?: string | null;
  document_path?: string | null;
  passengers?: GroupFareRequestPassenger[];
  documents?: GroupFareRequestDocument[];
  status: string;
  admin_note?: string | null;
  created_at?: string;
  updated_at?: string;
  offer?: GroupFareOffer;
  agent?: {
    id: number;
    name?: string;
    agency_name?: string;
    email?: string;
    phone?: string;
  };
};

type ApiResponse = {
  success?: boolean;
  message?: string;
  requests?: GroupFareRequest[];
  request?: GroupFareRequest;
};

export default function AdminGroupFareRequestsPage() {
  const router = useRouter();

  const [requests, setRequests] = useState<GroupFareRequest[]>([]);
  const [selected, setSelected] = useState<GroupFareRequest | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [documentLoading, setDocumentLoading] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadRequests = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const token = localStorage.getItem("admin_token");

      if (!token) {
        router.push("/admin/login");
        return;
      }

      const response = await fetch(`${API}/admin/group-fare-requests`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      if (response.status === 401 || response.status === 403) {
        localStorage.removeItem("admin_token");
        router.push("/admin/login");
        return;
      }

      const data: ApiResponse = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load Group Fare Requests.");
      }

      setRequests(Array.isArray(data.requests) ? data.requests : []);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading requests."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadRequests();
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [loadRequests]);

  const formatDate = (date?: string | null) => {
    if (!date) return "-";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) return date;

    return parsedDate.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatFare = (fare?: number | string | null, currency?: string) => {
    if (fare === undefined || fare === null) return "-";

    const amount = Number(fare);

    return Number.isFinite(amount)
      ? `${amount.toLocaleString("en-US")} ${currency || ""}`.trim()
      : `${fare} ${currency || ""}`.trim();
  };

  const statusClass = (status: string) => {
    switch (status.toLowerCase()) {
      case "approved":
        return "bg-success";
      case "rejected":
        return "bg-danger";
      default:
        return "bg-warning text-dark";
    }
  };

  // Use the saved request snapshot first.
  // Fall back to the related offer for older requests.
  const getRequestAirline = (request: GroupFareRequest) =>
    request.airline_name || request.offer?.airline_name || "Group Fare";

  const getRequestDate = (request: GroupFareRequest) =>
    request.departure_date || request.offer?.departure_date || null;

  const getRequestFare = (request: GroupFareRequest) =>
    formatFare(
      request.fare ?? request.offer?.fare,
      request.currency || request.offer?.currency
    );

  const getRequestRoute = (request: GroupFareRequest) =>
    `${request.offer?.origin || "-"} → ${request.offer?.destination || "-"}`;

  const handleDocument = async (
    action: "preview" | "download",
    documentId?: number,
    originalName?: string
  ) => {
    if (!selected) return;
    if (documentId === undefined && !selected.document_path) return;

    const loadingKey = `${documentId ?? "legacy"}-${action}`;
    const previewWindow =
      action === "preview" ? window.open("about:blank", "_blank") : null;

    try {
      setDocumentLoading(loadingKey);
      setError("");

      const token = localStorage.getItem("admin_token");

      if (!token) {
        previewWindow?.close();
        router.push("/admin/login");
        return;
      }

      const endpoint = action === "preview" ? "preview" : "download";

      const documentUrl =
        documentId !== undefined
          ? `${API}/admin/group-fare-requests/${selected.id}/documents/${documentId}/${endpoint}`
          : `${API}/admin/group-fare-requests/${selected.id}/document/${endpoint}`;

      const response = await fetch(documentUrl, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "*/*",
        },
        cache: "no-store",
      });

      if (response.status === 401 || response.status === 403) {
        previewWindow?.close();
        localStorage.removeItem("admin_token");
        router.push("/admin/login");
        return;
      }

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as
          | ApiResponse
          | null;

        throw new Error(
          data?.message || "Unable to access the uploaded document."
        );
      }

      const blob = await response.blob();
      const fileUrl = URL.createObjectURL(blob);

      if (action === "preview") {
        if (previewWindow) {
          previewWindow.location.href = fileUrl;
        } else {
          window.open(fileUrl, "_blank");
        }
      } else {
        const link = document.createElement("a");
        link.href = fileUrl;
        link.download =
          originalName || `group-fare-request-${selected.id}-document`;

        document.body.appendChild(link);
        link.click();
        link.remove();
      }

      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 60000);
    } catch (err: unknown) {
      previewWindow?.close();

      setError(
        err instanceof Error
          ? err.message
          : "Unable to access the uploaded document."
      );
    } finally {
      setDocumentLoading(null);
    }
  };

  const updateRequest = async (status: "approved" | "rejected") => {
    if (!selected) return;

    const actionLabel = status === "approved" ? "approve" : "reject";

    // Rejection reason is mandatory.
    if (status === "rejected" && !adminNote.trim()) {
      setError("Please enter a rejection reason before rejecting this request.");
      return;
    }

    if (
      !window.confirm(
        `Are you sure you want to ${actionLabel} Request #${selected.id}?`
      )
    ) {
      return;
    }

    try {
      setProcessing(true);
      setError("");
      setMessage("");

      const token = localStorage.getItem("admin_token");

      if (!token) {
        router.push("/admin/login");
        return;
      }

      const response = await fetch(
        `${API}/admin/group-fare-requests/${selected.id}`,
        {
          method: "PUT",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status,
            admin_note: adminNote.trim() || null,
          }),
        }
      );

      if (response.status === 401 || response.status === 403) {
        localStorage.removeItem("admin_token");
        router.push("/admin/login");
        return;
      }

      const data: ApiResponse = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || `Unable to ${actionLabel} this request.`
        );
      }

      setMessage(
        data.message ||
          `Group Fare Request #${selected.id} ${status} successfully.`
      );

      setSelected(null);
      setAdminNote("");

      await loadRequests();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update this request."
      );
    } finally {
      setProcessing(false);
    }
  };

  const filteredRequests =
    filter === "all"
      ? requests
      : requests.filter(
          (request) => request.status.toLowerCase() === filter
        );

  const pendingCount = requests.filter(
    (request) => request.status.toLowerCase() === "pending"
  ).length;

  const approvedCount = requests.filter(
    (request) => request.status.toLowerCase() === "approved"
  ).length;

  const rejectedCount = requests.filter(
    (request) => request.status.toLowerCase() === "rejected"
  ).length;

  return (
    <main className="container-fluid py-4">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
        <div>
          <h2 className="fw-bold mb-1">Group Fare Requests</h2>
          <p className="text-muted mb-0">
            Review and manage agent Group Fare booking requests.
          </p>
        </div>

        <div className="d-flex gap-2 flex-wrap">
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={() => router.push("/admin/group-fares")}
          >
            Manage Offers
          </button>

          <button
            type="button"
            className="btn btn-outline-primary"
            onClick={() => void loadRequests()}
            disabled={loading || processing}
          >
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      {message && (
        <div className="alert alert-success" role="alert">
          {message}
        </div>
      )}

      <div className="row g-3 mb-4">
        <div className="col-6 col-md-3">
          <div className="card border-0 shadow-sm h-100">
            <div className="card-body">
              <small className="text-muted">Total Requests</small>
              <h3 className="fw-bold mb-0">{requests.length}</h3>
            </div>
          </div>
        </div>

        <div className="col-6 col-md-3">
          <div className="card border-0 shadow-sm h-100">
            <div className="card-body">
              <small className="text-muted">Pending</small>
              <h3 className="fw-bold text-warning mb-0">{pendingCount}</h3>
            </div>
          </div>
        </div>

        <div className="col-6 col-md-3">
          <div className="card border-0 shadow-sm h-100">
            <div className="card-body">
              <small className="text-muted">Approved</small>
              <h3 className="fw-bold text-success mb-0">{approvedCount}</h3>
            </div>
          </div>
        </div>

        <div className="col-6 col-md-3">
          <div className="card border-0 shadow-sm h-100">
            <div className="card-body">
              <small className="text-muted">Rejected</small>
              <h3 className="fw-bold text-danger mb-0">{rejectedCount}</h3>
            </div>
          </div>
        </div>
      </div>

      <div className="card border-0 shadow-sm">
        <div className="card-body">
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-3">
            <h5 className="fw-bold mb-0">All Agent Requests</h5>

            <select
              className="form-select"
              style={{ maxWidth: "200px" }}
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              aria-label="Filter requests by status"
            >
              <option value="all">All Requests</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          {loading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary" role="status" />
              <p className="text-muted mt-3">Loading requests...</p>
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="text-center py-5">
              <h6 className="fw-bold">No Group Fare Requests Found</h6>
              <p className="text-muted mb-0">
                No requests are available for this filter.
              </p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover table-bordered align-middle">
                <thead className="table-light">
                  <tr>
                    <th>Request ID</th>
                    <th>Agent</th>
                    <th>Airline / Sector</th>
                    <th>Passengers</th>
                    <th>Fare</th>
                    <th>Request Date</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredRequests.map((request) => (
                    <tr key={request.id}>
                      <td className="fw-semibold">#{request.id}</td>

                      <td>
                        <strong>
                          {request.agent?.agency_name ||
                            request.agent?.name ||
                            `Agent #${request.agent_id}`}
                        </strong>

                        {request.agent?.email && (
                          <small className="d-block text-muted">
                            {request.agent.email}
                          </small>
                        )}
                      </td>

                      <td>
                        <strong>{getRequestAirline(request)}</strong>
                        <small className="d-block text-muted">
                          {getRequestRoute(request)}
                        </small>
                      </td>

                      <td>{request.passenger_count}</td>

                      <td>{getRequestFare(request)}</td>

                      <td>{formatDate(request.created_at)}</td>

                      <td>
                        <span
                          className={`badge ${statusClass(request.status)}`}
                        >
                          {request.status.toUpperCase()}
                        </span>
                      </td>

                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          onClick={() => {
                            setSelected(request);
                            setAdminNote(request.admin_note || "");
                            setError("");
                            setMessage("");
                          }}
                        >
                          View / Manage
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {selected && (
        <div
          className="modal d-block"
          role="dialog"
          aria-modal="true"
          aria-labelledby="requestDetailsTitle"
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        >
          <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
            <div className="modal-content">
              <div className="modal-header">
                <h5
                  className="modal-title fw-bold"
                  id="requestDetailsTitle"
                >
                  Request Details #{selected.id}
                </h5>

                <button
                  type="button"
                  className="btn-close"
                  aria-label="Close"
                  onClick={() => setSelected(null)}
                />
              </div>

              <div className="modal-body">
                <h6 className="fw-bold border-bottom pb-2 mb-3">
                  Agent Information
                </h6>

                <div className="row g-3 mb-4">
                  <div className="col-md-6">
                    <small className="text-muted">Agent / Agency</small>
                    <p className="fw-semibold mb-0">
                      {selected.agent?.agency_name ||
                        selected.agent?.name ||
                        `Agent #${selected.agent_id}`}
                    </p>
                  </div>

                  <div className="col-md-6">
                    <small className="text-muted">Agent Email</small>
                    <p className="fw-semibold mb-0">
                      {selected.agent?.email || "-"}
                    </p>
                  </div>

                  <div className="col-md-6">
                    <small className="text-muted">Contact Person</small>
                    <p className="fw-semibold mb-0">
                      {selected.contact_person}
                    </p>
                  </div>

                  <div className="col-md-6">
                    <small className="text-muted">Contact Number</small>
                    <p className="fw-semibold mb-0">
                      {selected.contact_number}
                    </p>
                  </div>

                  <div className="col-12">
                    <small className="text-muted">Contact Email</small>
                    <p className="fw-semibold mb-0">
                      {selected.contact_email || "-"}
                    </p>
                  </div>
                </div>

                <h6 className="fw-bold border-bottom pb-2 mb-3">
                  Passenger Details
                </h6>

                <div className="border rounded p-3 mb-4">
                  {selected.passengers && selected.passengers.length > 0 ? (
                    <div className="table-responsive">
                      <table className="table table-sm table-bordered align-middle mb-0">
                        <thead className="table-light">
                          <tr>
                            <th style={{ width: "70px" }}>#</th>
                            <th>Passenger Name</th>
                          </tr>
                        </thead>

                        <tbody>
                          {selected.passengers.map((passenger, index) => (
                            <tr key={passenger.id}>
                              <td>{index + 1}</td>
                              <td className="fw-semibold">
                                {passenger.passenger_name}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-muted mb-0">
                      No individual passenger names are available for this request.
                    </p>
                  )}

                  <small className="text-muted d-block mt-2">
                    Passenger count: {selected.passenger_count}
                  </small>
                </div>

                <h6 className="fw-bold border-bottom pb-2 mb-3">
                  Requested Flight Details
                </h6>

                <div className="row g-3 mb-4">
                  <div className="col-md-6">
                    <small className="text-muted">Airline</small>
                    <p className="fw-semibold mb-0">
                      {getRequestAirline(selected)}
                    </p>
                  </div>

                  <div className="col-md-6">
                    <small className="text-muted">Flight Number</small>
                    <p className="fw-semibold mb-0">
                      {selected.flight_number || "-"}
                    </p>
                  </div>

                  <div className="col-md-6">
                    <small className="text-muted">Route</small>
                    <p className="fw-semibold mb-0">
                      {getRequestRoute(selected)}
                    </p>
                  </div>

                  <div className="col-md-6">
                    <small className="text-muted">Departure Date</small>
                    <p className="fw-semibold mb-0">
                      {formatDate(getRequestDate(selected))}
                    </p>
                  </div>

                  <div className="col-md-6">
                    <small className="text-muted">Group Fare at Request Time</small>
                    <p className="fw-semibold mb-0">
                      {getRequestFare(selected)}
                    </p>
                  </div>

                  <div className="col-md-6">
                    <small className="text-muted">Flight Type</small>
                    <p className="fw-semibold mb-0">
                      {selected.flight_type || "-"}
                    </p>
                  </div>

                  <div className="col-md-6">
                    <small className="text-muted">Transit Duration</small>
                    <p className="fw-semibold mb-0">
                      {selected.transit_hours != null ||
                      selected.transit_minutes != null
                        ? `${selected.transit_hours || 0}h ${
                            selected.transit_minutes || 0
                          }m`
                        : "-"}
                    </p>
                  </div>

                  <div className="col-md-6">
                    <small className="text-muted">Connection Type</small>
                    <p className="fw-semibold mb-0">
                      {selected.connection_type || "-"}
                    </p>
                  </div>

                  <div className="col-md-6">
                    <small className="text-muted">Stops</small>
                    <p className="fw-semibold mb-0">
                      {selected.stops ?? "-"}
                    </p>
                  </div>

                  <div className="col-md-6">
                    <small className="text-muted">Total Seats</small>
                    <p className="fw-semibold mb-0">
                      {selected.total_seats ?? "-"}
                    </p>
                  </div>

                  <div className="col-md-6">
                    <small className="text-muted">
                      Available Seats at Request Time
                    </small>
                    <p className="fw-semibold mb-0">
                      {selected.available_seats ?? "-"}
                    </p>
                  </div>

                  <div className="col-md-6">
                    <small className="text-muted">Passenger Count</small>
                    <p className="fw-semibold mb-0">
                      {selected.passenger_count}
                    </p>
                  </div>

                  <div className="col-md-6">
                    <small className="text-muted">Request Date</small>
                    <p className="fw-semibold mb-0">
                      {formatDate(selected.created_at)}
                    </p>
                  </div>
                </div>

                <h6 className="fw-bold border-bottom pb-2 mb-3">
                  Agent Uploaded Documents
                </h6>

                <div className="border rounded p-3 mb-4">
                  {selected.documents && selected.documents.length > 0 ? (
                    <div className="d-flex flex-column gap-3">
                      {selected.documents.map((uploadedDocument) => {
                        const previewKey = `${uploadedDocument.id}-preview`;
                        const downloadKey = `${uploadedDocument.id}-download`;

                        return (
                          <div
                            key={uploadedDocument.id}
                            className="d-flex align-items-center justify-content-between flex-wrap gap-3 border-bottom pb-3"
                          >
                            <div>
                              <strong className="d-block">
                                {uploadedDocument.original_name ||
                                  `Document #${uploadedDocument.id}`}
                              </strong>

                              <small className="text-muted">
                                {uploadedDocument.mime_type || "Uploaded file"}
                                {uploadedDocument.file_size
                                  ? ` · ${(uploadedDocument.file_size / 1024 / 1024).toFixed(2)} MB`
                                  : ""}
                              </small>
                            </div>

                            <div className="d-flex gap-2 flex-wrap">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary"
                                onClick={() =>
                                  void handleDocument(
                                    "preview",
                                    uploadedDocument.id,
                                    uploadedDocument.original_name
                                  )
                                }
                                disabled={documentLoading !== null}
                              >
                                {documentLoading === previewKey
                                  ? "Opening..."
                                  : "Preview"}
                              </button>

                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                onClick={() =>
                                  void handleDocument(
                                    "download",
                                    uploadedDocument.id,
                                    uploadedDocument.original_name
                                  )
                                }
                                disabled={documentLoading !== null}
                              >
                                {documentLoading === downloadKey
                                  ? "Downloading..."
                                  : "Download"}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}

                  {selected.document_path && (
                    <div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mt-2">
                      <div>
                        <strong>Legacy uploaded document</strong>
                        <small className="d-block text-muted">
                          PDF, JPG, JPEG or PNG
                        </small>
                      </div>

                      <div className="d-flex gap-2 flex-wrap">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          onClick={() => void handleDocument("preview")}
                          disabled={documentLoading !== null}
                        >
                          {documentLoading === "legacy-preview"
                            ? "Opening..."
                            : "Preview"}
                        </button>

                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => void handleDocument("download")}
                          disabled={documentLoading !== null}
                        >
                          {documentLoading === "legacy-download"
                            ? "Downloading..."
                            : "Download"}
                        </button>
                      </div>
                    </div>
                  )}

                  {(!selected.documents || selected.documents.length === 0) &&
                  !selected.document_path ? (
                    <p className="text-muted mb-0">
                      No document uploaded by the agent. Document upload is optional.
                    </p>
                  ) : null}
                </div>

                <h6 className="fw-bold border-bottom pb-2 mb-3">
                  Request Status
                </h6>

                <div className="mb-3">
                  <span className={`badge ${statusClass(selected.status)}`}>
                    {selected.status.toUpperCase()}
                  </span>
                </div>

                {selected.status.toLowerCase() !== "pending" &&
                  selected.admin_note && (
                    <div className="alert alert-info">
                      <strong>Admin Note / Rejection Reason:</strong>
                      <p className="mb-0 mt-1">{selected.admin_note}</p>
                    </div>
                  )}

                <div>
                  <label className="form-label fw-semibold">
                    Admin Note
                  </label>

                  <textarea
                    className="form-control"
                    rows={3}
                    value={adminNote}
                    onChange={(event) => setAdminNote(event.target.value)}
                    placeholder={
                      selected.status.toLowerCase() === "pending"
                        ? "Enter a note. Rejection reason is required when rejecting."
                        : "Admin note"
                    }
                    disabled={
                      selected.status.toLowerCase() !== "pending" ||
                      processing
                    }
                  />

                  {selected.status.toLowerCase() === "pending" && (
                    <small className="text-muted">
                      Rejection করলে এই ঘরে কারণ লিখতে হবে।
                    </small>
                  )}
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setSelected(null)}
                  disabled={processing || documentLoading !== null}
                >
                  Close
                </button>

                {selected.status.toLowerCase() === "pending" && (
                  <>
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => void updateRequest("rejected")}
                      disabled={processing || documentLoading !== null}
                    >
                      {processing ? "Processing..." : "Reject Request"}
                    </button>

                    <button
                      type="button"
                      className="btn btn-success"
                      onClick={() => void updateRequest("approved")}
                      disabled={processing || documentLoading !== null}
                    >
                      {processing ? "Processing..." : "Approve Request"}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
