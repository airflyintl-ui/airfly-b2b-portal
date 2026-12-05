"use client";

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ChangeEvent,
} from "react";
import { useRouter } from "next/navigation";
import API from "../../../services/api";

type GroupFareDate = {
  id: number;
  departure_date: string;
  airline_name?: string | null;
  flight_number?: string | null;
  fare?: number | string | null;
  currency?: string | null;
  flight_type?: string | null;
  transit_hours?: number | null;
  transit_minutes?: number | null;
  connection_type?: string | null;
  stops?: number | null;
  is_active: boolean;
};

type GroupFareOffer = {
  id: number;
  airline_name?: string | null;
  origin: string;
  destination: string;
  departure_date: string;
  return_date?: string | null;
  fare?: number | string | null;
  currency?: string | null;
  notice_text?: string | null;
  description?: string | null;
  terms_conditions?: string | null;
  dates?: GroupFareDate[];
};

type GroupFareRequestPassenger = {
  id: number;
  passenger_name: string;
};

type GroupFareRequest = {
  id: number;
  group_fare_offer_id: number;
  group_fare_offer_date_id?: number | null;
  passenger_count: number;
  contact_person: string;
  contact_number: string;
  contact_email?: string | null;
  status: string;
  admin_note?: string | null;
  created_at?: string;

  departure_date_snapshot?: string | null;
  airline_name_snapshot?: string | null;
  fare_snapshot?: number | string | null;
  currency_snapshot?: string | null;
  flight_type_snapshot?: string | null;
  transit_hours_snapshot?: number | null;
  transit_minutes_snapshot?: number | null;
  connection_type_snapshot?: string | null;
  stops_snapshot?: number | null;

  passengers?: GroupFareRequestPassenger[];
  offer?: GroupFareOffer;
  offer_date?: GroupFareDate | null;
  offerDate?: GroupFareDate | null;
};

type RequestFormState = {
  offer_id: string;
  offer_date_id: string;
  passenger_count: string;
  contact_person: string;
  contact_number: string;
  contact_email: string;
};

type ApiResponse = {
  success?: boolean;
  message?: string;
  offers?: GroupFareOffer[];
  requests?: GroupFareRequest[];
  request?: GroupFareRequest;
  errors?: Record<string, string[]>;
};

const MAX_PASSENGERS = 100;
const MAX_DOCUMENTS = 10;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_FILE_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
];

const loginUrl = "/login?returnTo=%2Fagent%2Fgroup-fare";

export default function AgentGroupFarePage() {
  const router = useRouter();

  const [offers, setOffers] = useState<GroupFareOffer[]>([]);
  const [requests, setRequests] = useState<GroupFareRequest[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [uploadedDocuments, setUploadedDocuments] = useState<File[]>([]);
  const [passengerNames, setPassengerNames] = useState<string[]>([""]);

  const [form, setForm] = useState<RequestFormState>({
    offer_id: "",
    offer_date_id: "",
    passenger_count: "1",
    contact_person: "",
    contact_number: "",
    contact_email: "",
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const token = localStorage.getItem("token");

      if (!token) {
        router.push(loginUrl);
        return;
      }

      const headers = {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      };

      const [offerResponse, requestResponse] = await Promise.all([
        fetch(`${API}/group-fares`, {
          headers,
          cache: "no-store",
        }),
        fetch(`${API}/group-fare-requests`, {
          headers,
          cache: "no-store",
        }),
      ]);

      if (
        offerResponse.status === 401 ||
        offerResponse.status === 403 ||
        requestResponse.status === 401 ||
        requestResponse.status === 403
      ) {
        localStorage.removeItem("token");
        router.push(loginUrl);
        return;
      }

      const offerData: ApiResponse = await offerResponse.json();
      const requestData: ApiResponse = await requestResponse.json();

      if (!offerResponse.ok) {
        throw new Error(
          offerData.message || "Unable to load Group Fare offers."
        );
      }

      if (!requestResponse.ok) {
        throw new Error(
          requestData.message || "Unable to load your requests."
        );
      }

      setOffers(Array.isArray(offerData.offers) ? offerData.offers : []);

      setRequests(
        Array.isArray(requestData.requests) ? requestData.requests : []
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadData]);

  const selectedOffer = offers.find(
    (offer) => String(offer.id) === form.offer_id
  );

  const selectedDate = selectedOffer?.dates?.find(
    (date) => String(date.id) === form.offer_date_id
  );

  const hasDateOptions = Boolean(
    selectedOffer?.dates && selectedOffer.dates.length > 0
  );

  const formatDate = (date?: string | null) => {
    if (!date) return "-";

    const parsedDate = new Date(`${date.slice(0, 10)}T00:00:00`);

    if (Number.isNaN(parsedDate.getTime())) return date;

    return parsedDate.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatFare = (
    fare?: number | string | null,
    currency?: string | null
  ) => {
    if (fare === undefined || fare === null || String(fare).trim() === "") return "Not set";

    const amount = Number(fare);

    return Number.isFinite(amount)
      ? `${amount.toLocaleString("en-US")} ${currency || ""}`.trim()
      : `${fare} ${currency || ""}`.trim();
  };

  const formatDuration = (
    hours?: number | null,
    minutes?: number | null
  ) => {
    if (hours == null && minutes == null) return "Not set";
    return `${Number(hours ?? 0)}h ${Number(minutes ?? 0)}m`;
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

  const handleOfferChange = (offerId: string) => {
    setForm((previous) => ({
      ...previous,
      offer_id: offerId,
      offer_date_id: "",
      passenger_count: "1",
    }));

    setPassengerNames([""]);
    setError("");
  };

  /**
   * Keep passenger name fields synchronized with passenger count.
   */
  const handlePassengerCountChange = (value: string) => {
    setForm((previous) => ({
      ...previous,
      passenger_count: value,
    }));

    const count = Number(value);

    if (
      !Number.isInteger(count) ||
      count < 1 ||
      count > MAX_PASSENGERS
    ) {
      setPassengerNames([]);
      return;
    }

    setPassengerNames((previous) => {
      const updated = [...previous];

      if (count > updated.length) {
        while (updated.length < count) {
          updated.push("");
        }
      } else {
        updated.length = count;
      }

      return updated;
    });
  };

  const handlePassengerNameChange = (
    index: number,
    value: string
  ) => {
    setPassengerNames((previous) =>
      previous.map((name, currentIndex) =>
        currentIndex === index ? value : name
      )
    );
  };

  const handleDocumentChange = (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    setError("");

    const files = Array.from(event.target.files || []);

    if (files.length > MAX_DOCUMENTS) {
      setError(
        `You can upload a maximum of ${MAX_DOCUMENTS} documents.`
      );

      event.target.value = "";
      setUploadedDocuments([]);
      return;
    }

    const invalidFile = files.find(
      (file) =>
        file.size > MAX_FILE_SIZE ||
        !ALLOWED_FILE_TYPES.includes(file.type)
    );

    if (invalidFile) {
      setError(
        `${invalidFile.name}: Only PDF, JPG, JPEG and PNG files up to 5 MB are allowed.`
      );

      event.target.value = "";
      setUploadedDocuments([]);
      return;
    }

    setUploadedDocuments(files);
  };

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    setError("");
    setMessage("");

    if (!form.offer_id || !selectedOffer) {
      setError("Please select a Group Fare offer.");
      return;
    }

    if (hasDateOptions && !form.offer_date_id) {
      setError("Please select your preferred departure date.");
      return;
    }

    if (hasDateOptions && !selectedDate) {
      setError(
        "Selected departure date is invalid. Please select again."
      );
      return;
    }

    if (!form.contact_person.trim() || !form.contact_number.trim()) {
      setError("Contact person and contact number are required.");
      return;
    }

    const passengerCount = Number(form.passenger_count);

    if (
      !Number.isInteger(passengerCount) ||
      passengerCount < 1 ||
      passengerCount > MAX_PASSENGERS
    ) {
      setError(
        `Passenger count must be between 1 and ${MAX_PASSENGERS}.`
      );
      return;
    }

    if (passengerNames.length !== passengerCount) {
      setError("Passenger name fields do not match passenger count.");
      return;
    }

    const cleanedPassengerNames = passengerNames.map((name) =>
      name.trim()
    );

    const emptyPassengerIndex = cleanedPassengerNames.findIndex(
      (name) => !name
    );

    if (emptyPassengerIndex !== -1) {
      setError(
        `Please enter Passenger ${emptyPassengerIndex + 1} name.`
      );
      return;
    }

    if (uploadedDocuments.length > MAX_DOCUMENTS) {
      setError(
        `You can upload a maximum of ${MAX_DOCUMENTS} documents.`
      );
      return;
    }

    const invalidFile = uploadedDocuments.find(
      (file) =>
        file.size > MAX_FILE_SIZE ||
        !ALLOWED_FILE_TYPES.includes(file.type)
    );

    if (invalidFile) {
      setError(
        `${invalidFile.name}: Only PDF, JPG, JPEG and PNG files up to 5 MB are allowed.`
      );
      return;
    }

    try {
      setSaving(true);

      const token = localStorage.getItem("token");

      if (!token) {
        router.push(loginUrl);
        return;
      }

      const body = new FormData();

      body.append("group_fare_offer_id", form.offer_id);

      if (form.offer_date_id) {
        body.append(
          "group_fare_offer_date_id",
          form.offer_date_id
        );
      }

      body.append("passenger_count", String(passengerCount));

      // Send every passenger name to the backend.
      cleanedPassengerNames.forEach((name) => {
        body.append("passenger_names[]", name);
      });

      body.append("contact_person", form.contact_person.trim());
      body.append("contact_number", form.contact_number.trim());

      if (form.contact_email.trim()) {
        body.append("contact_email", form.contact_email.trim());
      }

      uploadedDocuments.forEach((file) => {
        body.append("documents[]", file);
      });

      const response = await fetch(`${API}/group-fare-requests`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        body,
      });

      const data: ApiResponse = await response.json();

      if (response.status === 401 || response.status === 403) {
        localStorage.removeItem("token");
        router.push(loginUrl);
        return;
      }

      if (!response.ok) {
        const validationErrors = data.errors
          ? Object.values(data.errors).flat().join(" ")
          : "";

        throw new Error(
          data.message ||
            validationErrors ||
            "Request submission failed."
        );
      }

      setMessage(
        data.message || "Group Fare Request submitted successfully."
      );

      setForm({
        offer_id: "",
        offer_date_id: "",
        passenger_count: "1",
        contact_person: "",
        contact_number: "",
        contact_email: "",
      });

      setPassengerNames([""]);
      setUploadedDocuments([]);

      const fileInput = window.document.getElementById(
        "groupFareDocuments"
      ) as HTMLInputElement | null;

      if (fileInput) {
        fileInput.value = "";
      }

      await loadData();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Request submission failed."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="container py-5">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
        <div>
          <h2 className="fw-bold mb-1">Group Fare Management</h2>
          <p className="text-muted mb-0">
            View group fares and submit your booking requests.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-outline-primary"
          onClick={() => void loadData()}
          disabled={loading || saving}
        >
          Refresh
        </button>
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

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status" />
          <p className="text-muted mt-3">
            Loading Group Fare information...
          </p>
        </div>
      ) : (
        <>
          {/* Available Offers */}
          <section className="mb-5">
            <h4 className="fw-bold mb-3">
              Available Group Fare Offers
            </h4>

            {offers.length === 0 ? (
              <div className="border rounded-3 text-center p-4">
                <h5>No Published Offers Available</h5>
                <p className="text-muted mb-0">
                  Please check again later.
                </p>
              </div>
            ) : (
              <div className="row g-3">
                {offers.map((offer) => (
                  <div
                    className="col-12 col-md-6 col-lg-4"
                    key={offer.id}
                  >
                    <div className="card h-100 shadow-sm border-0">
                      <div className="card-body p-4">
                        <span className="badge bg-primary mb-3">
                          GROUP FARE
                        </span>

                        <h5 className="fw-bold">
                          {offer.origin} - {offer.destination}
                        </h5>

                        {offer.notice_text && (
                          <div className="bg-light rounded-3 p-3 my-3">
                            <div className="small fw-semibold mb-1">
                              Group Fare Notice
                            </div>

                            <p
                              className="mb-0"
                              style={{ whiteSpace: "pre-wrap" }}
                            >
                              {offer.notice_text}
                            </p>
                          </div>
                        )}

                        {!offer.dates?.length && (
                          <>
                            <hr />

                            <h6 className="fw-bold">
                              {offer.airline_name}
                            </h6>

                            <p className="mb-2">
                              Departure: {formatDate(offer.departure_date)}
                            </p>

                            {offer.return_date && (
                              <p className="mb-2">
                                Return: {formatDate(offer.return_date)}
                              </p>
                            )}

                            <h5 className="fw-bold text-primary">
                              {formatFare(offer.fare, offer.currency)}
                            </h5>
                          </>
                        )}

                        {offer.dates && offer.dates.length > 0 && (
                          <div className="mt-3">
                            <h6 className="fw-bold mb-3">
                              Departure Dates
                            </h6>

                            {offer.dates.map((date) => (
                              <div
                                key={date.id}
                                className="border rounded-3 p-3 mb-3"
                              >
                                <strong>
                                  {formatDate(date.departure_date)}
                                </strong>

                                <div className="mt-2">
                                  <div>
                                    <strong>{date.airline_name}</strong>
                                  </div>

                                  <div className="small text-muted">
                                    Airline: {date.airline_name || "Not set"}
                                  </div>

                                  {date.flight_type && (
                                    <div className="small text-muted">
                                      Flight: {date.flight_type}
                                    </div>
                                  )}

                                  {date.connection_type && (
                                    <div className="small text-muted">
                                      {date.connection_type}
                                      {date.connection_type.toLowerCase() === "connecting" &&
                                      date.stops != null
                                        ? ` · ${date.stops} stop(s)`
                                        : ""}
                                    </div>
                                  )}

                                  {(date.transit_hours != null ||
                                    date.transit_minutes != null) && (
                                    <div className="small text-muted">
                                      Transit:{" "}
                                      {formatDuration(
                                        date.transit_hours,
                                        date.transit_minutes
                                      )}
                                    </div>
                                  )}
                                </div>

                                <h5 className="fw-bold text-primary mt-2 mb-0">
                                  {formatFare(date.fare, date.currency)}
                                </h5>
                              </div>
                            ))}
                          </div>
                        )}

                        {offer.description && (
                          <p className="small text-muted mt-3 mb-0">
                            {offer.description}
                          </p>
                        )}

                        {offer.terms_conditions && (
                          <details className="small mt-3">
                            <summary className="fw-semibold">
                              Terms & Conditions
                            </summary>

                            <p className="text-muted mt-2 mb-0">
                              {offer.terms_conditions}
                            </p>
                          </details>
                        )}

                        <button
                          type="button"
                          className="btn btn-outline-primary w-100 mt-3"
                          onClick={() => {
                            handleOfferChange(String(offer.id));

                            window.document
                              .getElementById("groupFareRequestForm")
                              ?.scrollIntoView({
                                behavior: "smooth",
                              });
                          }}
                        >
                          Book Now
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Request Form */}
          <section
            id="groupFareRequestForm"
            className="card shadow-sm border-0 mb-5"
          >
            <div className="card-body p-4">
              <h4 className="fw-bold mb-3">
                Submit Group Fare Request
              </h4>

              <form onSubmit={handleSubmit}>
                <div className="mb-3">
                  <label className="form-label fw-semibold">
                    Select Group Fare Offer *
                  </label>

                  <select
                    className="form-select"
                    value={form.offer_id}
                    onChange={(event) =>
                      handleOfferChange(event.target.value)
                    }
                    required
                  >
                    <option value="">Choose an offer</option>

                    {offers.map((offer) => (
                      <option key={offer.id} value={offer.id}>
                        {offer.origin} - {offer.destination}
                        {offer.notice_text
                          ? ` | ${offer.notice_text.slice(0, 45)}`
                          : ` | ${offer.airline_name}`}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedOffer && hasDateOptions && (
                  <div className="mb-3">
                    <label className="form-label fw-semibold">
                      Select Departure Date *
                    </label>

                    <select
                      className="form-select"
                      value={form.offer_date_id}
                      onChange={(event) =>
                        setForm((previous) => ({
                          ...previous,
                          offer_date_id: event.target.value,
                        }))
                      }
                      required
                    >
                      <option value="">Choose departure date</option>

                      {selectedOffer.dates?.map((date) => (
                        <option key={date.id} value={date.id}>
                          {formatDate(date.departure_date)} |{" "}
                          {formatFare(date.fare, date.currency)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {selectedOffer && !hasDateOptions && (
                  <div className="alert alert-warning">
                    This is an older Group Fare offer without date-wise
                    entries. Its original departure date and fare will apply.
                  </div>
                )}

                {selectedOffer && selectedDate && (
                  <div className="alert alert-info">
                    <h6 className="fw-bold mb-2">
                      Selected Flight Details
                    </h6>

                    <div>
                      <strong>Sector:</strong> {selectedOffer.origin} -{" "}
                      {selectedOffer.destination}
                    </div>

                    <div>
                      <strong>Departure:</strong>{" "}
                      {formatDate(selectedDate.departure_date)}
                    </div>

                    <div>
                      <strong>Airline:</strong>{" "}
                      {selectedDate.airline_name}
                    </div>

                    <div>
                      <strong>Airline:</strong>{" "}
                      {selectedDate.airline_name || "Not set"}
                    </div>

                    {selectedDate.flight_type && (
                      <div>
                        <strong>Flight Type:</strong>{" "}
                        {selectedDate.flight_type}
                      </div>
                    )}

                    {selectedDate.connection_type && (
                      <div>
                        <strong>Connection:</strong>{" "}
                        {selectedDate.connection_type}
                        {selectedDate.connection_type.toLowerCase() === "connecting" &&
                        selectedDate.stops != null
                          ? ` (${selectedDate.stops} stop(s))`
                          : ""}
                      </div>
                    )}

                    {(selectedDate.transit_hours != null ||
                      selectedDate.transit_minutes != null) && (
                      <div>
                        <strong>Transit Duration:</strong>{" "}
                        {formatDuration(
                          selectedDate.transit_hours,
                          selectedDate.transit_minutes
                        )}
                      </div>
                    )}

                    <div>
                      <strong>Fare:</strong>{" "}
                      {formatFare(selectedDate.fare, selectedDate.currency)}
                    </div>
                  </div>
                )}

                {selectedOffer && !hasDateOptions && (
                  <div className="alert alert-info">
                    <strong>
                      {selectedOffer.airline_name}: {selectedOffer.origin} -{" "}
                      {selectedOffer.destination}
                    </strong>

                    <br />

                    Departure: {formatDate(selectedOffer.departure_date)}

                    <br />

                    Fare:{" "}
                    {formatFare(selectedOffer.fare, selectedOffer.currency)}
                  </div>
                )}

                <div className="row g-3">
                  {/* Passenger Count */}
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">
                      Number of Passengers *
                    </label>

                    <input
                      type="number"
                      className="form-control"
                      min="1"
                      max={MAX_PASSENGERS}
                      value={form.passenger_count}
                      onChange={(event) =>
                        handlePassengerCountChange(event.target.value)
                      }
                      required
                    />

                    <small className="text-muted">
                      Maximum {MAX_PASSENGERS} passengers per request.
                    </small>
                  </div>

                  {/* Contact Person */}
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">
                      Contact Person *
                    </label>

                    <input
                      type="text"
                      className="form-control"
                      value={form.contact_person}
                      onChange={(event) =>
                        setForm((previous) => ({
                          ...previous,
                          contact_person: event.target.value,
                        }))
                      }
                      required
                    />
                  </div>

                  {/* Contact Number */}
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">
                      Contact Number *
                    </label>

                    <input
                      type="tel"
                      className="form-control"
                      value={form.contact_number}
                      onChange={(event) =>
                        setForm((previous) => ({
                          ...previous,
                          contact_number: event.target.value,
                        }))
                      }
                      required
                    />
                  </div>

                  {/* Contact Email */}
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">
                      Contact Email
                    </label>

                    <input
                      type="email"
                      className="form-control"
                      value={form.contact_email}
                      onChange={(event) =>
                        setForm((previous) => ({
                          ...previous,
                          contact_email: event.target.value,
                        }))
                      }
                    />
                  </div>
                </div>

                {/* Passenger Names */}
                <div className="mt-4">
                  <h5 className="fw-bold mb-2">
                    Passenger Information
                  </h5>

                  <p className="text-muted small">
                    প্রত্যেক Passenger-এর নাম লিখুন। Passenger Count অনুযায়ী
                    নামের ঘর তৈরি হবে।
                  </p>

                  <div className="row g-3">
                    {passengerNames.map((name, index) => (
                      <div className="col-md-6" key={index}>
                        <label className="form-label fw-semibold">
                          Passenger {index + 1} Name *
                        </label>

                        <input
                          type="text"
                          className="form-control"
                          value={name}
                          onChange={(event) =>
                            handlePassengerNameChange(
                              index,
                              event.target.value
                            )
                          }
                          placeholder={`Enter passenger ${index + 1} full name`}
                          maxLength={255}
                          required
                          disabled={saving}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Documents */}
                <div className="mt-4">
                  <label className="form-label fw-semibold">
                    Supporting Documents (Optional)
                  </label>

                  <input
                    id="groupFareDocuments"
                    type="file"
                    className="form-control"
                    accept=".pdf,.jpg,.jpeg,.png"
                    multiple
                    onChange={handleDocumentChange}
                  />

                  <small className="text-muted d-block mt-1">
                    PDF, JPG, JPEG or PNG. Maximum 10 files, 5 MB per file.
                  </small>

                  {uploadedDocuments.length > 0 && (
                    <div className="mt-3">
                      <strong className="small">
                        Selected Documents ({uploadedDocuments.length}/10)
                      </strong>

                      <ul className="small mt-2 mb-0">
                        {uploadedDocuments.map((file, index) => (
                          <li key={`${file.name}-${index}`}>
                            {file.name} (
                            {(file.size / (1024 * 1024)).toFixed(2)} MB)
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  className="btn btn-primary mt-4"
                  disabled={
                    saving ||
                    offers.length === 0 ||
                    (Boolean(selectedOffer?.dates?.length) &&
                      !selectedDate)
                  }
                >
                  {saving ? "Submitting..." : "Confirm Request"}
                </button>
              </form>
            </div>
          </section>

          {/* My Requests */}
          <section>
            <h4 className="fw-bold mb-3">
              My Group Fare Requests
            </h4>

            {requests.length === 0 ? (
              <div className="border rounded-3 text-center p-4">
                <p className="text-muted mb-0">
                  You have not submitted any Group Fare requests yet.
                </p>
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-bordered table-hover align-middle">
                  <thead className="table-light">
                    <tr>
                      <th>Request ID</th>
                      <th>Airline / Sector</th>
                      <th>Departure</th>
                      <th>Fare</th>
                      <th>Passengers</th>
                      <th>Passenger Names</th>
                      <th>Request Date</th>
                      <th>Status</th>
                      <th>Admin Note</th>
                    </tr>
                  </thead>

                  <tbody>
                    {requests.map((request) => {
                      const departure =
                        request.departure_date_snapshot ||
                        request.offerDate?.departure_date ||
                        request.offer_date?.departure_date ||
                        request.offer?.departure_date;

                      const airline =
                        request.airline_name_snapshot ||
                        request.offerDate?.airline_name ||
                        request.offer_date?.airline_name ||
                        request.offer?.airline_name;

                      const fare =
                        request.fare_snapshot ??
                        request.offerDate?.fare ??
                        request.offer_date?.fare ??
                        request.offer?.fare;

                      const currency =
                        request.currency_snapshot ||
                        request.offerDate?.currency ||
                        request.offer_date?.currency ||
                        request.offer?.currency ||
                        "BDT";

                      return (
                        <tr key={request.id}>
                          <td>#{request.id}</td>

                          <td>
                            {airline || "Group Fare"}
                            <br />
                            <small className="text-muted">
                              {request.offer?.origin || ""} -{" "}
                              {request.offer?.destination || ""}
                            </small>
                          </td>

                          <td>{formatDate(departure)}</td>

                          <td>
                            {fare !== null && fare !== undefined
                              ? formatFare(fare, currency)
                              : "-"}
                          </td>

                          <td>{request.passenger_count}</td>

                          <td>
                            {request.passengers &&
                            request.passengers.length > 0 ? (
                              <details>
                                <summary>
                                  View {request.passengers.length} name(s)
                                </summary>

                                <ol className="small mt-2 mb-0 ps-3">
                                  {request.passengers.map((passenger) => (
                                    <li key={passenger.id}>
                                      {passenger.passenger_name}
                                    </li>
                                  ))}
                                </ol>
                              </details>
                            ) : (
                              "-"
                            )}
                          </td>

                          <td>{formatDate(request.created_at)}</td>

                          <td>
                            <span
                              className={`badge ${statusClass(request.status)}`}
                            >
                              {request.status.toUpperCase()}
                            </span>
                          </td>

                          <td>
                            {request.admin_note || "-"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
