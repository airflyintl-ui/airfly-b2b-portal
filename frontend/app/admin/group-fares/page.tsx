"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import API from "../../../services/api";

type FareStatus = "draft" | "published" | "unpublished";

type GroupFareDate = {
  id?: number;
  departure_date: string;
  airline_name: string | null;
  flight_number: string | null;
  fare: string | number | null;
  currency: string;
  flight_type: "Morning" | "Day" | "Evening" | "Night" | null;
  transit_hours: string | number;
  transit_minutes: string | number;
  connection_type: "Direct" | "Connecting" | null;
  stops: string | number;
  total_seats: string | number | null;
  available_seats: string | number | null;
  is_active: boolean;
};

type GroupFareOffer = {
  id: number;
  airline_name: string | null;
  origin: string;
  destination: string;
  departure_date: string | null;
  return_date?: string | null;
  fare: number | string | null;
  currency: string;
  total_seats: number;
  available_seats: number;
  notice_text?: string | null;
  description?: string | null;
  terms_conditions?: string | null;
  status: FareStatus;
  dates?: GroupFareDate[];
};

type ApiResponse = {
  success?: boolean;
  message?: string;
  offers?: GroupFareOffer[];
  offer?: GroupFareOffer;
  errors?: Record<string, string[]>;
};

type ParsedSector = {
  origin: string;
  destination: string;
  airlineCode: string;
  noticeLines: string[];
  dates: GroupFareDate[];
};

const MONTHS: Record<string, string> = {
  JAN: "01",
  FEB: "02",
  MAR: "03",
  APR: "04",
  MAY: "05",
  JUN: "06",
  JUL: "07",
  AUG: "08",
  SEP: "09",
  OCT: "10",
  NOV: "11",
  DEC: "12",
};

const MONTH_PATTERN =
  "JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC";

const emptyDate = (): GroupFareDate => ({
  departure_date: "",
  airline_name: "",
  flight_number: "",
  fare: "",
  currency: "BDT",
  flight_type: null,
  transit_hours: 0,
  transit_minutes: 0,
  connection_type: null,
  stops: 0,
  total_seats: "",
  available_seats: "",
  is_active: true,
});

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

function makeDateFromLegacy(offer: GroupFareOffer): GroupFareDate {
  return {
    ...emptyDate(),
    departure_date: dateValue(offer.departure_date),
    airline_name: offer.airline_name || "",
    fare: offer.fare ?? "",
    currency: offer.currency || "BDT",
    total_seats: offer.total_seats ?? "",
    available_seats: offer.available_seats ?? "",
  };
}

/**
 * Parse supported notice lines:
 * DAC MCT OV 09,12 DEC
 * DAC SLL OV 04,10,16 DEC T-3.25
 * DAC DMM OV 09 DEC T-7
 *
 * Year is always supplied separately by the Admin.
 */
function parseNotice(
  notice: string,
  year: number
): { sectors: ParsedSector[]; errors: string[] } {
  const sectorMap = new Map<string, ParsedSector>();
  const errors: string[] = [];

  const lines = notice
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  lines.forEach((line, lineIndex) => {
    const normalized = line.toUpperCase().replace(/\s+/g, " ");

    const routeMatch = normalized.match(
      /^([A-Z]{3})\s+([A-Z]{3})\s+([A-Z0-9]{2,3})\s+(.+)$/
    );

    if (!routeMatch) {
      errors.push(
        `Line ${lineIndex + 1}: Sector format not recognized: ${line}`
      );
      return;
    }

    const origin = routeMatch[1];
    const destination = routeMatch[2];
    const airlineCode = routeMatch[3];
    const remaining = routeMatch[4];

    const monthMatch = remaining.match(
      new RegExp(`\\b(${MONTH_PATTERN})\\b`)
    );

    if (!monthMatch) {
      errors.push(
        `Line ${lineIndex + 1}: Month not found: ${line}`
      );
      return;
    }

    const month = monthMatch[1];
    const beforeMonth = remaining.slice(0, monthMatch.index);

    const dayMatches = beforeMonth.match(/\d{1,2}/g) || [];

    if (!dayMatches.length) {
      errors.push(
        `Line ${lineIndex + 1}: Travel date not found: ${line}`
      );
      return;
    }

    const days = Array.from(
      new Set(dayMatches.map(Number))
    );

    const dates: GroupFareDate[] = [];

    for (const day of days) {
      if (day < 1 || day > 31) {
        errors.push(
          `Line ${lineIndex + 1}: Invalid day ${day}.`
        );
        continue;
      }

      const departureDate =
        `${year}-${MONTHS[month]}-${String(day).padStart(2, "0")}`;

      const parsed = new Date(`${departureDate}T00:00:00Z`);

      if (
        parsed.getUTCFullYear() !== year ||
        parsed.getUTCMonth() + 1 !== Number(MONTHS[month]) ||
        parsed.getUTCDate() !== day
      ) {
        errors.push(
          `Line ${lineIndex + 1}: Invalid calendar date ${departureDate}.`
        );
        continue;
      }

      dates.push({
        ...emptyDate(),
        departure_date: departureDate,
      });
    }

    if (!dates.length) return;

    const transitMatch = remaining.match(
      /\bT-(\d{1,2})(?:[.:](\d{1,2}))?\b/
    );

    if (transitMatch) {
      const hours = Number(transitMatch[1]);
      const minutes = Number(transitMatch[2] || 0);

      if (minutes > 59) {
        errors.push(
          `Line ${lineIndex + 1}: Invalid transit minutes.`
        );
      } else {
        dates.forEach((date) => {
          date.transit_hours = hours;
          date.transit_minutes = minutes;
          date.connection_type = "Connecting";
        });
      }
    }

    const key = `${origin}-${destination}`;

    const existing = sectorMap.get(key);

    if (existing) {
      existing.noticeLines.push(line);
      existing.dates.push(...dates);
    } else {
      sectorMap.set(key, {
        origin,
        destination,
        airlineCode,
        noticeLines: [line],
        dates,
      });
    }
  });

  const sectors = Array.from(sectorMap.values());

  sectors.forEach((sector) => {
    const uniqueDates = new Map<string, GroupFareDate>();

    sector.dates.forEach((date) => {
      uniqueDates.set(date.departure_date, date);
    });

    sector.dates = Array.from(uniqueDates.values()).sort(
      (a, b) =>
        a.departure_date.localeCompare(b.departure_date)
    );
  });

  return { sectors, errors };
}

export default function AdminGroupFaresPage() {
  const router = useRouter();

  const [offers, setOffers] = useState<GroupFareOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const [noticeText, setNoticeText] = useState("");
  const [travelYear, setTravelYear] = useState("");
  const [parsedSectors, setParsedSectors] = useState<ParsedSector[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingOffer, setEditingOffer] = useState<GroupFareOffer | null>(
    null
  );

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

  function runParser() {
    setParseErrors([]);
    setParsedSectors([]);

    if (!noticeText.trim()) {
      setError("Please paste the Group Fare notice first.");
      return;
    }

    const year = Number(travelYear);

    if (!/^\d{4}$/.test(travelYear) || year < 2020 || year > 2100) {
      setError("Please enter a valid travel year.");
      return;
    }

    const result = parseNotice(noticeText, year);

    setParsedSectors(result.sectors);
    setParseErrors(result.errors);
    setError("");

    if (!result.sectors.length) {
      setError(
        "No valid sector/date entries found. Please check the notice format."
      );
    }
  }

  function updateParsedDate(
    sectorIndex: number,
    dateIndex: number,
    field: keyof GroupFareDate,
    value: string | number | boolean | null
  ) {
    setParsedSectors((previous) =>
      previous.map((sector, index) =>
        index === sectorIndex
          ? {
              ...sector,
              dates: sector.dates.map((date, currentDateIndex) =>
                currentDateIndex === dateIndex
                  ? { ...date, [field]: value }
                  : date
              ),
            }
          : sector
      )
    );
  }

  function updateExistingDate(
    dateIndex: number,
    field: keyof GroupFareDate,
    value: string | number | boolean | null
  ) {
    setEditingOffer((previous) => {
      if (!previous) return previous;

      return {
        ...previous,
        dates: (previous.dates || []).map((date, index) =>
          index === dateIndex
            ? { ...date, [field]: value }
            : date
        ),
      };
    });
  }

  function openEditForm(offer: GroupFareOffer) {
    const dates =
      offer.dates && offer.dates.length
        ? offer.dates.map((date) => ({
            ...date,
            departure_date: dateValue(date.departure_date),
            airline_name: date.airline_name || "",
            flight_number: date.flight_number || "",
            fare: date.fare ?? "",
            currency: date.currency || "BDT",
            transit_hours: date.transit_hours ?? 0,
            transit_minutes: date.transit_minutes ?? 0,
            stops: date.stops ?? 0,
            total_seats: date.total_seats ?? "",
            available_seats: date.available_seats ?? "",
          }))
        : [makeDateFromLegacy(offer)];

    setEditingId(offer.id);
    setEditingOffer({
      ...offer,
      dates,
    });

    setError("");
  }

  function closeEditForm() {
    setEditingId(null);
    setEditingOffer(null);
  }

  function validateDates(
    dates: GroupFareDate[],
    requireComplete: boolean
  ): string | null {
    if (!dates.length) return "At least one travel date is required.";

    for (let index = 0; index < dates.length; index++) {
      const date = dates[index];

      if (!date.departure_date) {
        return `Departure date ${index + 1} is required.`;
      }

      if (!requireComplete) continue;

      if (
        !date.airline_name?.trim() ||
        !date.flight_number?.trim() ||
        date.fare === "" ||
        date.fare === null ||
        date.fare === undefined
      ) {
        return `Please complete Airline, Flight Number and Fare for date ${index + 1}.`;
      }

      if (
        date.total_seats === "" ||
        date.total_seats === null ||
        date.available_seats === "" ||
        date.available_seats === null
      ) {
        return `Please enter seat inventory for date ${index + 1}.`;
      }

      if (
        Number(date.available_seats) > Number(date.total_seats)
      ) {
        return `Available seats cannot exceed total seats for date ${index + 1}.`;
      }
    }

    return null;
  }

  async function saveDrafts() {
    const token = localStorage.getItem("admin_token");

    if (!token) {
      router.push("/admin/login");
      return;
    }

    if (!parsedSectors.length) {
      setError("Please parse a notice before saving.");
      return;
    }

    for (const sector of parsedSectors) {
      const validation = validateDates(sector.dates, false);

      if (validation) {
        setError(`${sector.origin}-${sector.destination}: ${validation}`);
        return;
      }
    }

    const confirmed = window.confirm(
      `Save ${parsedSectors.length} separate sector draft(s)?`
    );

    if (!confirmed) return;

    try {
      setSaving(true);
      setError("");

      let savedCount = 0;

      for (const sector of parsedSectors) {
        const payload = {
          origin: sector.origin,
          destination: sector.destination,
          notice_text: sector.noticeLines.join("\n"),
          description: "",
          terms_conditions: "",
          status: "draft",
          dates: sector.dates.map((date) => ({
            departure_date: date.departure_date,
            airline_name: date.airline_name?.trim() || null,
            flight_number: date.flight_number?.trim().toUpperCase() || null,
            fare:
              date.fare === "" || date.fare === null
                ? null
                : Number(date.fare),
            currency: date.currency || "BDT",
            flight_type: date.flight_type || null,
            transit_hours: Number(date.transit_hours || 0),
            transit_minutes: Number(date.transit_minutes || 0),
            connection_type: date.connection_type || null,
            stops: Number(date.stops || 0),
            total_seats:
              date.total_seats === "" || date.total_seats === null
                ? null
                : Number(date.total_seats),
            available_seats:
              date.available_seats === "" || date.available_seats === null
                ? null
                : Number(date.available_seats),
            is_active: date.is_active,
          })),
        };

        const res = await fetch(`${API}/admin/group-fares`, {
          method: "POST",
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
            `${sector.origin}-${sector.destination}: ${getErrorMessage(
              data,
              "Could not save draft."
            )}`
          );
        }

        savedCount++;
      }

      alert(`${savedCount} sector draft(s) saved successfully.`);

      setParsedSectors([]);
      setParseErrors([]);
      setNoticeText("");
      setTravelYear("");

      await loadOffers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Draft save failed."
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveEditedOffer(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!editingOffer || !editingId) return;

    const token = localStorage.getItem("admin_token");

    if (!token) {
      router.push("/admin/login");
      return;
    }

    const dates = editingOffer.dates || [];
    const validation = validateDates(dates, false);

    if (validation) {
      setError(validation);
      return;
    }

    const payload = {
      origin: editingOffer.origin,
      destination: editingOffer.destination,
      notice_text: editingOffer.notice_text || "",
      return_date: editingOffer.return_date || null,
      description: editingOffer.description || "",
      terms_conditions: editingOffer.terms_conditions || "",
      status: editingOffer.status,
      dates: dates.map((date) => ({
        ...(date.id ? { id: date.id } : {}),
        departure_date: date.departure_date,
        airline_name: date.airline_name?.trim() || null,
        flight_number: date.flight_number?.trim().toUpperCase() || null,
        fare:
          date.fare === "" || date.fare === null
            ? null
            : Number(date.fare),
        currency: date.currency || "BDT",
        flight_type: date.flight_type || null,
        transit_hours: Number(date.transit_hours || 0),
        transit_minutes: Number(date.transit_minutes || 0),
        connection_type: date.connection_type || null,
        stops: Number(date.stops || 0),
        total_seats:
          date.total_seats === "" || date.total_seats === null
            ? null
            : Number(date.total_seats),
        available_seats:
          date.available_seats === "" || date.available_seats === null
            ? null
            : Number(date.available_seats),
        is_active: date.is_active,
      })),
    };

    try {
      setSaving(true);
      setError("");

      const res = await fetch(`${API}/admin/group-fares/${editingId}`, {
        method: "PUT",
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
          getErrorMessage(data, "Could not update Group Fare offer.")
        );
      }

      alert(data.message || "Offer updated successfully.");

      closeEditForm();
      await loadOffers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Update failed."
      );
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

    if (status === "published") {
      const dates =
        offer.dates?.length
          ? offer.dates
          : [makeDateFromLegacy(offer)];

      const validation = validateDates(dates, true);

      if (validation) {
        alert(
          `Cannot publish this offer yet.\n\n${validation}\n\nPlease edit the offer and complete the missing details first.`
        );
        return;
      }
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
      !window.confirm(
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
      (offer.airline_name || "").toLowerCase().includes(keyword) ||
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
            Paste notices, create sector-wise drafts and manage fares.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-outline-primary"
          onClick={() => router.push("/admin/dashboard")}
        >
          ← Back to Dashboard
        </button>
      </div>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      {/* Notice Parser */}
      <div className="card shadow-sm border-0 mb-4">
        <div className="card-body p-4">
          <h5 className="fw-bold mb-2">
            Paste Group Fare Notice
          </h5>

          <p className="text-muted small">
            Paste one sector/date entry per line. The parser will group
            dates under separate sectors.
          </p>

          <div className="row g-3">
            <div className="col-md-3">
              <label className="form-label fw-semibold">
                Travel Year *
              </label>
              <input
                type="number"
                className="form-control"
                placeholder="e.g. 2026"
                min="2020"
                max="2100"
                value={travelYear}
                onChange={(e) => setTravelYear(e.target.value)}
              />
              <small className="text-muted">
                Year is not guessed automatically.
              </small>
            </div>

            <div className="col-12">
              <label className="form-label fw-semibold">
                Notice Text *
              </label>
              <textarea
                className="form-control"
                rows={7}
                placeholder={
                  "DAC MCT OV 09,12 DEC\nDAC SLL OV 04,10,16 DEC T-3.25\nDAC DMM OV 09 DEC T-7"
                }
                value={noticeText}
                onChange={(e) => setNoticeText(e.target.value)}
              />
            </div>

            <div className="col-12">
              <button
                type="button"
                className="btn btn-primary"
                onClick={runParser}
              >
                Parse Notice & Preview Sectors
              </button>
            </div>
          </div>

          {parseErrors.length > 0 && (
            <div className="alert alert-warning mt-3">
              <strong>Some lines need attention:</strong>
              <ul className="mb-0 mt-2">
                {parseErrors.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {parsedSectors.length > 0 && (
            <div className="mt-4">
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                <div>
                  <h5 className="fw-bold mb-1">
                    Draft Preview
                  </h5>
                  <small className="text-muted">
                    {parsedSectors.length} sector(s) detected. Review dates
                    before saving.
                  </small>
                </div>

                <button
                  type="button"
                  className="btn btn-success"
                  onClick={() => void saveDrafts()}
                  disabled={saving}
                >
                  {saving ? "Saving Drafts..." : "Save All as Draft"}
                </button>
              </div>

              {parsedSectors.map((sector, sectorIndex) => (
                <div
                  className="card border mb-3"
                  key={`${sector.origin}-${sector.destination}-${sectorIndex}`}
                >
                  <div className="card-header bg-light">
                    <strong>
                      {sector.origin} → {sector.destination}
                    </strong>
                    <span className="badge bg-secondary ms-2">
                      Draft
                    </span>
                    <div className="small text-muted mt-1">
                      Airline code in notice: {sector.airlineCode}
                    </div>
                  </div>

                  <div className="card-body">
                    {sector.dates.map((date, dateIndex) => (
                      <div
                        className="border rounded p-3 mb-3"
                        key={`${date.departure_date}-${dateIndex}`}
                      >
                        <div className="fw-semibold mb-3">
                          Travel Date: {date.departure_date}
                        </div>

                        <div className="row g-3">
                          <div className="col-md-3">
                            <label className="form-label">
                              Departure Date
                            </label>
                            <input
                              type="date"
                              className="form-control"
                              value={date.departure_date}
                              onChange={(e) =>
                                updateParsedDate(
                                  sectorIndex,
                                  dateIndex,
                                  "departure_date",
                                  e.target.value
                                )
                              }
                            />
                          </div>

                          <div className="col-md-3">
                            <label className="form-label">
                              Airline Name
                            </label>
                            <input
                              className="form-control"
                              placeholder="Fill later"
                              value={date.airline_name || ""}
                              onChange={(e) =>
                                updateParsedDate(
                                  sectorIndex,
                                  dateIndex,
                                  "airline_name",
                                  e.target.value
                                )
                              }
                            />
                          </div>

                          <div className="col-md-3">
                            <label className="form-label">
                              Flight Number
                            </label>
                            <input
                              className="form-control"
                              placeholder="Fill later"
                              value={date.flight_number || ""}
                              onChange={(e) =>
                                updateParsedDate(
                                  sectorIndex,
                                  dateIndex,
                                  "flight_number",
                                  e.target.value
                                )
                              }
                            />
                          </div>

                          <div className="col-md-3">
                            <label className="form-label">
                              Fare
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className="form-control"
                              placeholder="Fill later"
                              value={date.fare ?? ""}
                              onChange={(e) =>
                                updateParsedDate(
                                  sectorIndex,
                                  dateIndex,
                                  "fare",
                                  e.target.value
                                )
                              }
                            />
                          </div>

                          <div className="col-md-3">
                            <label className="form-label">
                              Currency
                            </label>
                            <select
                              className="form-select"
                              value={date.currency}
                              onChange={(e) =>
                                updateParsedDate(
                                  sectorIndex,
                                  dateIndex,
                                  "currency",
                                  e.target.value
                                )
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
                            <label className="form-label">
                              Flight Type
                            </label>
                            <select
                              className="form-select"
                              value={date.flight_type || ""}
                              onChange={(e) =>
                                updateParsedDate(
                                  sectorIndex,
                                  dateIndex,
                                  "flight_type",
                                  e.target.value || null
                                )
                              }
                            >
                              <option value="">Not set</option>
                              <option value="Morning">Morning</option>
                              <option value="Day">Day</option>
                              <option value="Evening">Evening</option>
                              <option value="Night">Night</option>
                            </select>
                          </div>

                          <div className="col-md-3">
                            <label className="form-label">
                              Connection
                            </label>
                            <select
                              className="form-select"
                              value={date.connection_type || ""}
                              onChange={(e) =>
                                updateParsedDate(
                                  sectorIndex,
                                  dateIndex,
                                  "connection_type",
                                  e.target.value || null
                                )
                              }
                            >
                              <option value="">Not set</option>
                              <option value="Direct">Direct</option>
                              <option value="Connecting">Connecting</option>
                            </select>
                          </div>

                          <div className="col-md-3">
                            <label className="form-label">
                              Transit Hours
                            </label>
                            <input
                              type="number"
                              min="0"
                              className="form-control"
                              value={date.transit_hours}
                              onChange={(e) =>
                                updateParsedDate(
                                  sectorIndex,
                                  dateIndex,
                                  "transit_hours",
                                  e.target.value
                                )
                              }
                            />
                          </div>

                          <div className="col-md-3">
                            <label className="form-label">
                              Transit Minutes
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="59"
                              className="form-control"
                              value={date.transit_minutes}
                              onChange={(e) =>
                                updateParsedDate(
                                  sectorIndex,
                                  dateIndex,
                                  "transit_minutes",
                                  e.target.value
                                )
                              }
                            />
                          </div>

                          <div className="col-md-3">
                            <label className="form-label">
                              Stops
                            </label>
                            <input
                              type="number"
                              min="0"
                              className="form-control"
                              value={date.stops}
                              onChange={(e) =>
                                updateParsedDate(
                                  sectorIndex,
                                  dateIndex,
                                  "stops",
                                  e.target.value
                                )
                              }
                            />
                          </div>

                          <div className="col-md-3">
                            <label className="form-label">
                              Total Seats (Admin)
                            </label>
                            <input
                              type="number"
                              min="0"
                              className="form-control"
                              value={date.total_seats ?? ""}
                              onChange={(e) =>
                                updateParsedDate(
                                  sectorIndex,
                                  dateIndex,
                                  "total_seats",
                                  e.target.value
                                )
                              }
                            />
                          </div>

                          <div className="col-md-3">
                            <label className="form-label">
                              Available Seats (Admin)
                            </label>
                            <input
                              type="number"
                              min="0"
                              className="form-control"
                              value={date.available_seats ?? ""}
                              onChange={(e) =>
                                updateParsedDate(
                                  sectorIndex,
                                  dateIndex,
                                  "available_seats",
                                  e.target.value
                                )
                              }
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              <button
                type="button"
                className="btn btn-success"
                onClick={() => void saveDrafts()}
                disabled={saving}
              >
                {saving ? "Saving..." : "Save All Sector Drafts"}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Edit Existing Offer */}
      {editingOffer && (
        <div className="card shadow-sm border-0 mb-4">
          <div className="card-body p-4">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="fw-bold mb-0">
                Edit {editingOffer.origin} → {editingOffer.destination}
              </h5>

              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={closeEditForm}
              >
                Close
              </button>
            </div>

            <form onSubmit={saveEditedOffer}>
              <div className="row g-3 mb-3">
                <div className="col-md-6">
                  <label className="form-label">Origin</label>
                  <input
                    className="form-control text-uppercase"
                    value={editingOffer.origin}
                    onChange={(e) =>
                      setEditingOffer({
                        ...editingOffer,
                        origin: e.target.value.toUpperCase(),
                      })
                    }
                    required
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label">Destination</label>
                  <input
                    className="form-control text-uppercase"
                    value={editingOffer.destination}
                    onChange={(e) =>
                      setEditingOffer({
                        ...editingOffer,
                        destination: e.target.value.toUpperCase(),
                      })
                    }
                    required
                  />
                </div>

                <div className="col-12">
                  <label className="form-label">Notice Text</label>
                  <textarea
                    className="form-control"
                    rows={3}
                    value={editingOffer.notice_text || ""}
                    onChange={(e) =>
                      setEditingOffer({
                        ...editingOffer,
                        notice_text: e.target.value,
                      })
                    }
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label">Return Date</label>
                  <input
                    type="date"
                    className="form-control"
                    value={dateValue(editingOffer.return_date)}
                    onChange={(e) =>
                      setEditingOffer({
                        ...editingOffer,
                        return_date: e.target.value || null,
                      })
                    }
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label">Status</label>
                  <select
                    className="form-select"
                    value={editingOffer.status}
                    onChange={(e) =>
                      setEditingOffer({
                        ...editingOffer,
                        status: e.target.value as FareStatus,
                      })
                    }
                  >
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                    <option value="unpublished">Unpublished</option>
                  </select>
                </div>
              </div>

              <h6 className="fw-bold mb-3">
                Flight and Fare Details
              </h6>

              {(editingOffer.dates || []).map((date, index) => (
                <div className="border rounded p-3 mb-3" key={date.id ?? index}>
                  <strong className="d-block mb-3">
                    Date #{index + 1}
                  </strong>

                  <div className="row g-3">
                    <div className="col-md-3">
                      <label className="form-label">Departure Date</label>
                      <input
                        type="date"
                        className="form-control"
                        value={date.departure_date}
                        onChange={(e) =>
                          updateExistingDate(
                            index,
                            "departure_date",
                            e.target.value
                          )
                        }
                        required
                      />
                    </div>

                    <div className="col-md-3">
                      <label className="form-label">Airline Name</label>
                      <input
                        className="form-control"
                        value={date.airline_name || ""}
                        onChange={(e) =>
                          updateExistingDate(
                            index,
                            "airline_name",
                            e.target.value
                          )
                        }
                      />
                    </div>

                    <div className="col-md-3">
                      <label className="form-label">Flight Number</label>
                      <input
                        className="form-control"
                        value={date.flight_number || ""}
                        onChange={(e) =>
                          updateExistingDate(
                            index,
                            "flight_number",
                            e.target.value.toUpperCase()
                          )
                        }
                      />
                    </div>

                    <div className="col-md-3">
                      <label className="form-label">Fare</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="form-control"
                        value={date.fare ?? ""}
                        onChange={(e) =>
                          updateExistingDate(index, "fare", e.target.value)
                        }
                      />
                    </div>

                    <div className="col-md-3">
                      <label className="form-label">Currency</label>
                      <select
                        className="form-select"
                        value={date.currency || "BDT"}
                        onChange={(e) =>
                          updateExistingDate(
                            index,
                            "currency",
                            e.target.value
                          )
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
                      <label className="form-label">Flight Type</label>
                      <select
                        className="form-select"
                        value={date.flight_type || ""}
                        onChange={(e) =>
                          updateExistingDate(
                            index,
                            "flight_type",
                            e.target.value || null
                          )
                        }
                      >
                        <option value="">Not set</option>
                        <option value="Morning">Morning</option>
                        <option value="Day">Day</option>
                        <option value="Evening">Evening</option>
                        <option value="Night">Night</option>
                      </select>
                    </div>

                    <div className="col-md-3">
                      <label className="form-label">Connection</label>
                      <select
                        className="form-select"
                        value={date.connection_type || ""}
                        onChange={(e) =>
                          updateExistingDate(
                            index,
                            "connection_type",
                            e.target.value || null
                          )
                        }
                      >
                        <option value="">Not set</option>
                        <option value="Direct">Direct</option>
                        <option value="Connecting">Connecting</option>
                      </select>
                    </div>

                    <div className="col-md-3">
                      <label className="form-label">Transit Hours</label>
                      <input
                        type="number"
                        min="0"
                        className="form-control"
                        value={date.transit_hours}
                        onChange={(e) =>
                          updateExistingDate(
                            index,
                            "transit_hours",
                            e.target.value
                          )
                        }
                      />
                    </div>

                    <div className="col-md-3">
                      <label className="form-label">Transit Minutes</label>
                      <input
                        type="number"
                        min="0"
                        max="59"
                        className="form-control"
                        value={date.transit_minutes}
                        onChange={(e) =>
                          updateExistingDate(
                            index,
                            "transit_minutes",
                            e.target.value
                          )
                        }
                      />
                    </div>

                    <div className="col-md-3">
                      <label className="form-label">Stops</label>
                      <input
                        type="number"
                        min="0"
                        className="form-control"
                        value={date.stops}
                        onChange={(e) =>
                          updateExistingDate(index, "stops", e.target.value)
                        }
                      />
                    </div>

                    <div className="col-md-3">
                      <label className="form-label">Total Seats</label>
                      <input
                        type="number"
                        min="0"
                        className="form-control"
                        value={date.total_seats ?? ""}
                        onChange={(e) =>
                          updateExistingDate(
                            index,
                            "total_seats",
                            e.target.value
                          )
                        }
                      />
                    </div>

                    <div className="col-md-3">
                      <label className="form-label">Available Seats</label>
                      <input
                        type="number"
                        min="0"
                        className="form-control"
                        value={date.available_seats ?? ""}
                        onChange={(e) =>
                          updateExistingDate(
                            index,
                            "available_seats",
                            e.target.value
                          )
                        }
                      />
                    </div>

                    <div className="col-md-3 d-flex align-items-end">
                      <label className="form-check-label">
                        <input
                          type="checkbox"
                          className="form-check-input me-2"
                          checked={date.is_active}
                          onChange={(e) =>
                            updateExistingDate(
                              index,
                              "is_active",
                              e.target.checked
                            )
                          }
                        />
                        Active
                      </label>
                    </div>
                  </div>
                </div>
              ))}

              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Existing Offers */}
      <div className="card shadow-sm border-0">
        <div className="card-body p-4">
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-3">
            <h5 className="fw-bold mb-0">
              Group Fare Notices
            </h5>

            <div className="d-flex gap-2">
              <input
                type="search"
                className="form-control"
                placeholder="Search sector or notice..."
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
              <p className="text-muted mt-2">
                Loading Group Fare offers...
              </p>
            </div>
          ) : filteredOffers.length === 0 ? (
            <div className="alert alert-info mb-0">
              No Group Fare offers found.
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle">
                <thead className="table-light">
                  <tr>
                    <th>Sector / Notice</th>
                    <th>Travel Dates</th>
                    <th>Fare</th>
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
                          {offer.notice_text || offer.description || ""}
                        </small>
                      </td>

                      <td>
                        {(offer.dates || []).length > 0 ? (
                          offer.dates?.map((date, index) => (
                            <div key={date.id ?? index} className="small mb-1">
                              {dateValue(date.departure_date)}
                            </div>
                          ))
                        ) : (
                          dateValue(offer.departure_date)
                        )}
                      </td>

                      <td>
                        {(offer.dates || []).length > 0 ? (
                          offer.dates?.map((date, index) => (
                            <div key={date.id ?? index} className="small mb-1">
                              {date.fare === null || date.fare === ""
                                ? "Fare not set"
                                : `${Number(date.fare).toLocaleString()} ${date.currency}`}
                            </div>
                          ))
                        ) : offer.fare === null ? (
                          "Fare not set"
                        ) : (
                          `${Number(offer.fare).toLocaleString()} ${offer.currency}`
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
