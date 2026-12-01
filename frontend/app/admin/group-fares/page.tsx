"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import API from "../../../services/api";

type FareStatus = "draft" | "published" | "unpublished";

type GroupFareDate = {
  id?: number;
  departure_date: string;
  airline_name: string;
  flight_number: string;
  fare: string | number;
  currency: string;
  flight_type: "Morning" | "Day" | "Evening" | "Night";
  transit_hours: string | number;
  transit_minutes: string | number;
  connection_type: "Direct" | "Connecting";
  stops: string | number;
  total_seats: string | number;
  available_seats: string | number;
  is_active: boolean;
};

type GroupFareOffer = {
  id: number;
  airline_name: string;
  origin: string;
  destination: string;
  departure_date: string;
  return_date?: string | null;
  fare: number | string;
  currency: string;
  total_seats: number;
  available_seats: number;
  notice_text?: string | null;
  description?: string | null;
  terms_conditions?: string | null;
  status: FareStatus;
  dates?: GroupFareDate[];
  created_at?: string;
};

type ApiResponse = {
  success?: boolean;
  message?: string;
  offers?: GroupFareOffer[];
  offer?: GroupFareOffer;
  errors?: Record<string, string[]>;
};

type OfferForm = {
  origin: string;
  destination: string;
  notice_text: string;
  return_date: string;
  description: string;
  terms_conditions: string;
  status: FareStatus;
  dates: GroupFareDate[];
};

const emptyDate = (): GroupFareDate => ({
  departure_date: "",
  airline_name: "",
  flight_number: "",
  fare: "",
  currency: "BDT",
  flight_type: "Morning",
  transit_hours: 0,
  transit_minutes: 0,
  connection_type: "Direct",
  stops: 0,
  total_seats: 0,
  available_seats: 0,
  is_active: true,
});

const emptyForm: OfferForm = {
  origin: "",
  destination: "",
  notice_text: "",
  return_date: "",
  description: "",
  terms_conditions: "",
  status: "draft",
  dates: [emptyDate()],
};

function getErrorMessage(data: ApiResponse, fallback: string) {
  if (data.message) return data.message;

  if (data.errors) {
    const firstError = Object.values(data.errors)[0];
    if (firstError?.length) return firstError[0];
  }

  return fallback;
}

function dateValue(value?: string | null) {
  return value ? value.slice(0, 10) : "";
}

function formatDuration(hours: number | string, minutes: number | string) {
  return `${hours}h ${minutes}m`;
}

function makeDateFromLegacy(offer: GroupFareOffer): GroupFareDate {
  return {
    departure_date: dateValue(offer.departure_date),
    airline_name: offer.airline_name || "",
    flight_number: "",
    fare: offer.fare,
    currency: offer.currency || "BDT",
    flight_type: "Morning",
    transit_hours: 0,
    transit_minutes: 0,
    connection_type: "Direct",
    stops: 0,
    total_seats: offer.total_seats,
    available_seats: offer.available_seats,
    is_active: true,
  };
}

export default function AdminGroupFaresPage() {
  const router = useRouter();

  const [offers, setOffers] = useState<GroupFareOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<OfferForm>(emptyForm);

  const loadOffers = useCallback(async () => {
    const token = localStorage.getItem("admin_token");

    if (!token) {
      router.push("/admin/login");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");

      const res = await fetch(`${API}/admin/group-fares`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      const data: ApiResponse = await res.json();

      if (res.status === 401 || res.status === 403) {
        router.push("/admin/login");
        return;
      }

      if (!res.ok || !data.success) {
        throw new Error(
          getErrorMessage(data, "Failed to load Group Fare offers.")
        );
      }

      setOffers(Array.isArray(data.offers) ? data.offers : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load offers."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadOffers();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadOffers]);

  function updateField<K extends keyof OfferForm>(
    field: K,
    value: OfferForm[K]
  ) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  function updateDate(
    index: number,
    field: keyof GroupFareDate,
    value: string | number | boolean
  ) {
    setForm((previous) => ({
      ...previous,
      dates: previous.dates.map((date, dateIndex) =>
        dateIndex === index
          ? { ...date, [field]: value }
          : date
      ),
    }));
  }

  function addDate() {
    setForm((previous) => ({
      ...previous,
      dates: [...previous.dates, emptyDate()],
    }));
  }

  function removeDate(index: number) {
    if (form.dates.length <= 1) {
      alert("At least one departure date is required.");
      return;
    }

    const selectedDate = form.dates[index];

    if (selectedDate.id) {
      alert(
        "Existing date entries cannot be deleted from this screen. You can deactivate them instead."
      );
      return;
    }

    setForm((previous) => ({
      ...previous,
      dates: previous.dates.filter((_, dateIndex) => dateIndex !== index),
    }));
  }

  function resetForm() {
    setForm({
      ...emptyForm,
      dates: [emptyDate()],
    });
    setEditingId(null);
    setShowForm(false);
  }

  function openAddForm() {
    setForm({
      ...emptyForm,
      dates: [emptyDate()],
    });
    setEditingId(null);
    setShowForm(true);
  }

  function openEditForm(offer: GroupFareOffer) {
    const existingDates =
      offer.dates && offer.dates.length > 0
        ? offer.dates.map((date) => ({
            ...date,
            departure_date: dateValue(date.departure_date),
            fare: String(date.fare),
            transit_hours: String(date.transit_hours),
            transit_minutes: String(date.transit_minutes),
            stops: String(date.stops),
            total_seats: String(date.total_seats),
            available_seats: String(date.available_seats),
          }))
        : [makeDateFromLegacy(offer)];

    setEditingId(offer.id);

    setForm({
      origin: offer.origin,
      destination: offer.destination,
      notice_text: offer.notice_text || offer.description || "",
      return_date: dateValue(offer.return_date),
      description: offer.description || "",
      terms_conditions: offer.terms_conditions || "",
      status: offer.status,
      dates: existingDates,
    });

    setShowForm(true);
  }

  async function saveOffer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const token = localStorage.getItem("admin_token");

    if (!token) {
      router.push("/admin/login");
      return;
    }

    if (!form.dates.length) {
      alert("Please add at least one departure date.");
      return;
    }

    for (let index = 0; index < form.dates.length; index++) {
      const date = form.dates[index];

      const fare = Number(date.fare);
      const hours = Number(date.transit_hours);
      const minutes = Number(date.transit_minutes);
      const stops = Number(date.stops);
      const totalSeats = Number(date.total_seats);
      const availableSeats = Number(date.available_seats);

      if (
        !date.departure_date ||
        !date.airline_name.trim() ||
        !date.flight_number.trim() ||
        !Number.isFinite(fare) ||
        fare < 0 ||
        !Number.isInteger(hours) ||
        hours < 0 ||
        !Number.isInteger(minutes) ||
        minutes < 0 ||
        minutes > 59 ||
        !Number.isInteger(stops) ||
        stops < 0 ||
        !Number.isInteger(totalSeats) ||
        totalSeats < 0 ||
        !Number.isInteger(availableSeats) ||
        availableSeats < 0 ||
        availableSeats > totalSeats
      ) {
        alert(
          `Please check the information in Departure Date ${index + 1}.`
        );
        return;
      }
    }

    const datesPayload = form.dates.map((date) => ({
      ...(date.id ? { id: date.id } : {}),
      departure_date: date.departure_date,
      airline_name: date.airline_name.trim(),
      flight_number: date.flight_number.trim().toUpperCase(),
      fare: Number(date.fare),
      currency: date.currency.toUpperCase(),
      flight_type: date.flight_type,
      transit_hours: Number(date.transit_hours),
      transit_minutes: Number(date.transit_minutes),
      connection_type: date.connection_type,
      stops: Number(date.stops),
      total_seats: Number(date.total_seats),
      available_seats: Number(date.available_seats),
      is_active: date.is_active,
    }));

    const payload = {
      origin: form.origin.trim().toUpperCase(),
      destination: form.destination.trim().toUpperCase(),
      notice_text: form.notice_text,
      return_date: form.return_date || null,
      description: form.description,
      terms_conditions: form.terms_conditions,
      status: form.status,
      dates: datesPayload,
    };

    try {
      setSaving(true);
      setError("");

      const url = editingId
        ? `${API}/admin/group-fares/${editingId}`
        : `${API}/admin/group-fares`;

      const res = await fetch(url, {
        method: editingId ? "PUT" : "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data: ApiResponse = await res.json();

      if (res.status === 401 || res.status === 403) {
        router.push("/admin/login");
        return;
      }

      if (!res.ok || !data.success) {
        throw new Error(
          getErrorMessage(data, "Could not save Group Fare offer.")
        );
      }

      alert(data.message || "Group Fare offer saved successfully.");

      resetForm();
      await loadOffers();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Save failed.";

      setError(message);
      alert(message);
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(
    offer: GroupFareOffer,
    status: "published" | "unpublished"
  ) {
    const token = localStorage.getItem("admin_token");

    if (!token) {
      router.push("/admin/login");
      return;
    }

    try {
      const res = await fetch(`${API}/admin/group-fares/${offer.id}`, {
        method: "PUT",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status }),
      });

      const data: ApiResponse = await res.json();

      if (res.status === 401 || res.status === 403) {
        router.push("/admin/login");
        return;
      }

      if (!res.ok || !data.success) {
        throw new Error(
          getErrorMessage(data, "Could not update offer status.")
        );
      }

      await loadOffers();
    } catch (err) {
      alert(
        err instanceof Error ? err.message : "Status update failed."
      );
    }
  }

  async function deleteOffer(offer: GroupFareOffer) {
    if (
      !confirm(
        `Delete Group Fare Notice for ${offer.origin}-${offer.destination}?`
      )
    ) {
      return;
    }

    const token = localStorage.getItem("admin_token");

    if (!token) {
      router.push("/admin/login");
      return;
    }

    try {
      const res = await fetch(`${API}/admin/group-fares/${offer.id}`, {
        method: "DELETE",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      const data: ApiResponse = await res.json();

      if (res.status === 401 || res.status === 403) {
        router.push("/admin/login");
        return;
      }

      if (!res.ok || !data.success) {
        throw new Error(
          getErrorMessage(data, "Could not delete offer.")
        );
      }

      alert(data.message || "Offer deleted successfully.");
      await loadOffers();
    } catch (err) {
      alert(
        err instanceof Error ? err.message : "Delete failed."
      );
    }
  }

  const filteredOffers = offers.filter((offer) => {
    const keyword = search.toLowerCase();

    return (
      offer.airline_name.toLowerCase().includes(keyword) ||
      offer.origin.toLowerCase().includes(keyword) ||
      offer.destination.toLowerCase().includes(keyword) ||
      (offer.notice_text || "").toLowerCase().includes(keyword) ||
      offer.status.toLowerCase().includes(keyword)
    );
  });

  return (
    <div className="container-fluid py-4">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
        <div>
          <h2 className="fw-bold mb-1">Group Fare Management</h2>
          <p className="text-muted mb-0">
            Manage notices, multiple travel dates, airline fares and seats.
          </p>
        </div>

        <div className="d-flex gap-2 flex-wrap">
          <button
            type="button"
            className="btn btn-outline-primary"
            onClick={() => router.push("/admin/dashboard")}
          >
            ← Back to Dashboard
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={openAddForm}
          >
            + Add New Group Fare
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      {showForm && (
        <div className="card shadow-sm border-0 mb-4">
          <div className="card-body p-4">
            <div className="d-flex justify-content-between align-items-center mb-4">
              <h5 className="fw-bold mb-0">
                {editingId ? "Edit Group Fare Notice" : "Create Group Fare Notice"}
              </h5>

              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={resetForm}
              >
                Close
              </button>
            </div>

            <form onSubmit={saveOffer}>
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label fw-semibold">
                    Origin *
                  </label>
                  <input
                    className="form-control text-uppercase"
                    placeholder="DAC"
                    value={form.origin}
                    onChange={(e) =>
                      updateField("origin", e.target.value.toUpperCase())
                    }
                    required
                    maxLength={10}
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label fw-semibold">
                    Destination *
                  </label>
                  <input
                    className="form-control text-uppercase"
                    placeholder="MCT"
                    value={form.destination}
                    onChange={(e) =>
                      updateField("destination", e.target.value.toUpperCase())
                    }
                    required
                    maxLength={10}
                  />
                </div>

                <div className="col-12">
                  <label className="form-label fw-semibold">
                    Group Fare Notice *
                  </label>
                  <textarea
                    className="form-control"
                    rows={4}
                    placeholder="Example: DAC MCT OV 09, 12 DEC&#10;DAC SLL OV 04, 10, 16 DEC"
                    value={form.notice_text}
                    onChange={(e) =>
                      updateField("notice_text", e.target.value)
                    }
                    required
                  />
                  <small className="text-muted">
                    Write the notice that Agents will see on the Homepage and
                    Agent Portal.
                  </small>
                </div>

                <div className="col-md-6">
                  <label className="form-label fw-semibold">
                    Return Date (Optional)
                  </label>
                  <input
                    type="date"
                    className="form-control"
                    value={form.return_date}
                    onChange={(e) =>
                      updateField("return_date", e.target.value)
                    }
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label fw-semibold">
                    Publication Status
                  </label>
                  <select
                    className="form-select"
                    value={form.status}
                    onChange={(e) =>
                      updateField("status", e.target.value as FareStatus)
                    }
                  >
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                    <option value="unpublished">Unpublished</option>
                  </select>
                </div>

                <div className="col-12">
                  <label className="form-label fw-semibold">
                    Description
                  </label>
                  <textarea
                    className="form-control"
                    rows={2}
                    value={form.description}
                    onChange={(e) =>
                      updateField("description", e.target.value)
                    }
                  />
                </div>

                <div className="col-12">
                  <label className="form-label fw-semibold">
                    Terms & Conditions
                  </label>
                  <textarea
                    className="form-control"
                    rows={2}
                    value={form.terms_conditions}
                    onChange={(e) =>
                      updateField("terms_conditions", e.target.value)
                    }
                  />
                </div>
              </div>

              <hr className="my-4" />

              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                <div>
                  <h5 className="fw-bold mb-1">Date-wise Flight & Fare Details</h5>
                  <small className="text-muted">
                    Add a separate fare and flight information for each date.
                  </small>
                </div>

                <button
                  type="button"
                  className="btn btn-outline-primary"
                  onClick={addDate}
                >
                  + Add Another Date
                </button>
              </div>

              {form.dates.map((date, index) => (
                <div
                  className="card border mb-4"
                  key={date.id ?? `new-date-${index}`}
                >
                  <div className="card-header bg-light d-flex justify-content-between align-items-center">
                    <strong>Departure Date #{index + 1}</strong>

                    <div className="d-flex gap-2 align-items-center">
                      <label className="form-check-label small">
                        <input
                          type="checkbox"
                          className="form-check-input me-1"
                          checked={date.is_active}
                          onChange={(e) =>
                            updateDate(index, "is_active", e.target.checked)
                          }
                        />
                        Active
                      </label>

                      {!date.id && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => removeDate(index)}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="card-body">
                    <div className="row g-3">
                      <div className="col-md-4">
                        <label className="form-label fw-semibold">
                          Departure Date *
                        </label>
                        <input
                          type="date"
                          className="form-control"
                          value={date.departure_date}
                          onChange={(e) =>
                            updateDate(index, "departure_date", e.target.value)
                          }
                          required
                        />
                      </div>

                      <div className="col-md-4">
                        <label className="form-label fw-semibold">
                          Airline Name *
                        </label>
                        <input
                          className="form-control"
                          value={date.airline_name}
                          onChange={(e) =>
                            updateDate(index, "airline_name", e.target.value)
                          }
                          required
                        />
                      </div>

                      <div className="col-md-4">
                        <label className="form-label fw-semibold">
                          Flight Number *
                        </label>
                        <input
                          className="form-control text-uppercase"
                          placeholder="OV 402"
                          value={date.flight_number}
                          onChange={(e) =>
                            updateDate(
                              index,
                              "flight_number",
                              e.target.value.toUpperCase()
                            )
                          }
                          required
                        />
                      </div>

                      <div className="col-md-3">
                        <label className="form-label fw-semibold">
                          Fare *
                        </label>
                        <input
                          type="number"
                          className="form-control"
                          min="0"
                          step="0.01"
                          value={date.fare}
                          onChange={(e) =>
                            updateDate(index, "fare", e.target.value)
                          }
                          required
                        />
                      </div>

                      <div className="col-md-3">
                        <label className="form-label fw-semibold">
                          Currency *
                        </label>
                        <select
                          className="form-select"
                          value={date.currency}
                          onChange={(e) =>
                            updateDate(index, "currency", e.target.value)
                          }
                        >
                          <option value="BDT">BDT</option>
                          <option value="USD">USD</option>
                          <option value="EUR">EUR</option>
                          <option value="SAR">SAR</option>
                          <option value="AED">AED</option>
                        </select>
                      </div>

                      <div className="col-md-3">
                        <label className="form-label fw-semibold">
                          Flight Type *
                        </label>
                        <select
                          className="form-select"
                          value={date.flight_type}
                          onChange={(e) =>
                            updateDate(
                              index,
                              "flight_type",
                              e.target.value as GroupFareDate["flight_type"]
                            )
                          }
                        >
                          <option value="Morning">Morning</option>
                          <option value="Day">Day</option>
                          <option value="Evening">Evening</option>
                          <option value="Night">Night</option>
                        </select>
                      </div>

                      <div className="col-md-3">
                        <label className="form-label fw-semibold">
                          Connection Type *
                        </label>
                        <select
                          className="form-select"
                          value={date.connection_type}
                          onChange={(e) =>
                            updateDate(
                              index,
                              "connection_type",
                              e.target.value as GroupFareDate["connection_type"]
                            )
                          }
                        >
                          <option value="Direct">Direct</option>
                          <option value="Connecting">Connecting</option>
                        </select>
                      </div>

                      <div className="col-md-3">
                        <label className="form-label fw-semibold">
                          Transit Hours *
                        </label>
                        <input
                          type="number"
                          className="form-control"
                          min="0"
                          value={date.transit_hours}
                          onChange={(e) =>
                            updateDate(index, "transit_hours", e.target.value)
                          }
                          required
                        />
                      </div>

                      <div className="col-md-3">
                        <label className="form-label fw-semibold">
                          Transit Minutes *
                        </label>
                        <input
                          type="number"
                          className="form-control"
                          min="0"
                          max="59"
                          value={date.transit_minutes}
                          onChange={(e) =>
                            updateDate(index, "transit_minutes", e.target.value)
                          }
                          required
                        />
                      </div>

                      <div className="col-md-3">
                        <label className="form-label fw-semibold">
                          Stops *
                        </label>
                        <input
                          type="number"
                          className="form-control"
                          min="0"
                          value={date.stops}
                          onChange={(e) =>
                            updateDate(index, "stops", e.target.value)
                          }
                          required
                        />
                      </div>

                      <div className="col-md-3">
                        <label className="form-label fw-semibold">
                          Total Seats *
                        </label>
                        <input
                          type="number"
                          className="form-control"
                          min="0"
                          value={date.total_seats}
                          onChange={(e) =>
                            updateDate(index, "total_seats", e.target.value)
                          }
                          required
                        />
                      </div>

                      <div className="col-md-3">
                        <label className="form-label fw-semibold">
                          Available Seats *
                        </label>
                        <input
                          type="number"
                          className="form-control"
                          min="0"
                          max={date.total_seats}
                          value={date.available_seats}
                          onChange={(e) =>
                            updateDate(
                              index,
                              "available_seats",
                              e.target.value
                            )
                          }
                          required
                        />
                      </div>
                    </div>

                    <div className="mt-3 p-2 bg-light rounded small text-muted">
                      Transit Duration:{" "}
                      <strong>
                        {formatDuration(
                          date.transit_hours,
                          date.transit_minutes
                        )}
                      </strong>
                      {" | "}
                      {date.connection_type}
                      {" | "}
                      {date.stops} Stop(s)
                    </div>
                  </div>
                </div>
              ))}

              <div className="d-flex gap-2 flex-wrap">
                <button
                  type="submit"
                  className="btn btn-primary px-4"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Save Changes"
                      : "Create Group Fare Notice"}
                </button>

                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={resetForm}
                  disabled={saving}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="card shadow-sm border-0">
        <div className="card-body p-4">
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-3">
            <h5 className="fw-bold mb-0">Group Fare Notices</h5>

            <div className="d-flex gap-2">
              <input
                type="search"
                className="form-control"
                placeholder="Search airline, sector or notice..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />

              <button
                type="button"
                className="btn btn-outline-primary"
                onClick={() => void loadOffers()}
                disabled={loading}
              >
                Refresh
              </button>
            </div>
          </div>

          {loading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary" role="status" />
              <p className="text-muted mt-2 mb-0">
                Loading Group Fare offers...
              </p>
            </div>
          ) : filteredOffers.length === 0 ? (
            <div className="alert alert-info mb-0">
              {offers.length === 0
                ? "No Group Fare offers found. Click Add New Group Fare to create your first notice."
                : "No offers match your search."}
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle">
                <thead className="table-light">
                  <tr>
                    <th>Notice / Sector</th>
                    <th>Departure Dates</th>
                    <th>Fare Information</th>
                    <th>Status</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredOffers.map((offer) => (
                    <tr key={offer.id}>
                      <td>
                        <div className="fw-semibold">
                          {offer.origin} → {offer.destination}
                        </div>
                        <small className="text-muted">
                          {offer.notice_text || offer.description || offer.airline_name}
                        </small>
                      </td>

                      <td>
                        {offer.dates && offer.dates.length > 0 ? (
                          <div>
                            {offer.dates.map((date, index) => (
                              <div
                                key={date.id ?? index}
                                className="small mb-1"
                              >
                                {dateValue(date.departure_date)}
                                {!date.is_active && (
                                  <span className="text-danger ms-1">
                                    (Inactive)
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          dateValue(offer.departure_date)
                        )}
                      </td>

                      <td>
                        {offer.dates && offer.dates.length > 0 ? (
                          <div>
                            {offer.dates.map((date, index) => (
                              <div
                                key={date.id ?? index}
                                className="small mb-1"
                              >
                                {Number(date.fare).toLocaleString()}{" "}
                                {date.currency}
                                <span className="text-muted">
                                  {" "}({date.available_seats}/{date.total_seats})
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <>
                            {Number(offer.fare).toLocaleString()} {offer.currency}
                            <div className="small text-muted">
                              {offer.available_seats}/{offer.total_seats} seats
                            </div>
                          </>
                        )}
                      </td>

                      <td>
                        <span
                          className={`badge ${
                            offer.status === "published"
                              ? "bg-success"
                              : offer.status === "unpublished"
                                ? "bg-secondary"
                                : "bg-warning text-dark"
                          }`}
                        >
                          {offer.status.toUpperCase()}
                        </span>
                      </td>

                      <td>
                        <div className="d-flex justify-content-end gap-2 flex-wrap">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            onClick={() => openEditForm(offer)}
                          >
                            Edit
                          </button>

                          {offer.status === "published" ? (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-warning"
                              onClick={() =>
                                void changeStatus(offer, "unpublished")
                              }
                            >
                              Unpublish
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-success"
                              onClick={() =>
                                void changeStatus(offer, "published")
                              }
                            >
                              Publish
                            </button>
                          )}

                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => void deleteOffer(offer)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
