"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import API from "../../../services/api";

type FareStatus = "draft" | "published" | "unpublished";
type FlightType = "Morning" | "Day" | "Evening" | "Night";
type ConnectionType = "Direct" | "Connecting";

type GroupFareDate = {
  id?: number;
  departure_date: string;
  airline_name: string | null;
  flight_number: string | null;
  fare: string | number | null;
  currency: string;
  flight_type: FlightType | null;
  transit_hours: number | string;
  transit_minutes: number | string;
  connection_type: ConnectionType | null;
  stops: number | string;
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
  airline_name: string | null;
  departure_date: string | null;
  return_date?: string | null;
  fare: number | string | null;
  currency: string;
  total_seats: number | null;
  available_seats: number | null;
  notice_text?: string | null;
  description?: string | null;
  terms_conditions?: string | null;
  status: FareStatus;
  dates?: GroupFareDate[];
  created_at?: string;
};

type SectorForm = {
  origin: string;
  destination: string;
  dates: ParsedDate[];
};

type OfferForm = {
  notice_text: string;
  year: string;
  return_date: string;
  description: string;
  terms_conditions: string;
  status: FareStatus;
  sectors: SectorForm[];
};

type ApiResponse = {
  success?: boolean;
  message?: string;
  offers?: GroupFareOffer[];
  offer?: GroupFareOffer;
  errors?: Record<string, string[]>;
};

type ParseResult = {
  sectors: SectorForm[];
  warnings: string[];
};

const MONTHS: Record<string, number> = {
  JAN: 0,
  FEB: 1,
  MAR: 2,
  APR: 3,
  MAY: 4,
  JUN: 5,
  JUL: 6,
  AUG: 7,
  SEP: 8,
  OCT: 9,
  NOV: 10,
  DEC: 11,
};

const emptyDate = (): ParsedDate => ({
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
  total_seats: null,
  available_seats: null,
  is_active: true,
});

const emptyForm: OfferForm = {
  notice_text: "",
  year: String(new Date().getFullYear()),
  return_date: "",
  description: "",
  terms_conditions: "",
  status: "draft",
  sectors: [],
};

function getErrorMessage(
  data: ApiResponse,
  fallback: string
): string {
  if (data.errors) {
    const messages = Object.values(data.errors).flat();

    if (messages.length) {
      return messages.join(" ");
    }
  }

  return data.message || fallback;
}

function dateValue(value?: string | null): string {
  return value ? value.slice(0, 10) : "";
}

function formatDate(value?: string | null): string {
  if (!value) return "-";

  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`);

  if (Number.isNaN(parsed.getTime())) return value;

  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function emptySector(
  origin = "",
  destination = ""
): SectorForm {
  return {
    origin,
    destination,
    dates: [emptyDate()],
  };
}

/**
 * Supported examples:
 *
 * DAC MCT OV 09,12 DEC
 * DAC SLL OV 04,10,16 DEC T-3.25
 * DAC DMM OV 09 DEC T-7
 * DAC RUH OV 07 & 08 DEC T-2/5
 * CGP MCT OV 14,16-28 DEC (M)
 * CGP DXB FZ 15 DEC with food
 *
 * Transit:
 * T-3.25 = 3 hours 25 minutes
 * T-2:30 = 2 hours 30 minutes
 * T-2/5  = 2 hours 5 minutes
 * T-3/6  = 3 hours 6 minutes
 */

function parseNotice(
  notice: string,
  year: number
): ParseResult {
  const grouped = new Map<string, SectorForm>();
  const warnings: string[] = [];

  const lines = notice
    .split(/\r?\n/)
    .map((line) => line.trim().toUpperCase())
    .filter(Boolean);

  for (const line of lines) {
    if (/^FROM\s+[A-Z\s]+$/.test(line)) {
      continue;
    }

    const header = line.match(
      /^([A-Z]{3})\s+([A-Z]{3})\s+([A-Z0-9]{2,3})\s+(.+)$/i
    );

    if (!header) {
      warnings.push(`Unsupported notice line: ${line}`);
      continue;
    }

    const origin = header[1];
    const destination = header[2];
    const airlineCode = header[3];
    const remaining = header[4];

    const monthMatch = remaining.match(
      /\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/i
    );

    if (!monthMatch || monthMatch.index === undefined) {
      warnings.push(`Month not found: ${line}`);
      continue;
    }

    const month = MONTHS[monthMatch[1]];

    if (month === undefined) {
      warnings.push(`Unsupported month: ${line}`);
      continue;
    }

    const dayText = remaining.slice(0, monthMatch.index);

    const dayMatches = Array.from(
      dayText.matchAll(
        /(\d{1,2})(?:\s*-\s*(\d{1,2}))?/g
      )
    );

    const days: number[] = [];

    for (const dayMatch of dayMatches) {
      const startDay = Number(dayMatch[1]);

      const endDay = dayMatch[2]
        ? Number(dayMatch[2])
        : startDay;

      if (
        startDay < 1 ||
        startDay > 31 ||
        endDay < 1 ||
        endDay > 31 ||
        endDay < startDay
      ) {
        warnings.push(`Invalid date range: ${line}`);
        continue;
      }

      for (let day = startDay; day <= endDay; day++) {
        if (!days.includes(day)) {
          days.push(day);
        }
      }
    }

    if (!days.length) {
      warnings.push(`No valid travel dates: ${line}`);
      continue;
    }

    const afterMonth = remaining.slice(
      monthMatch.index + monthMatch[0].length
    );

    const transitMatch = afterMonth.match(
      /\bT-(\d{1,2})(?:\s*[.:/]\s*(\d{1,2}))?\b/i
    );

    const transitHours = transitMatch
      ? Number(transitMatch[1])
      : 0;

    const transitMinutes = transitMatch?.[2]
      ? Number(transitMatch[2])
      : 0;

    if (transitMinutes > 59) {
      warnings.push(`Invalid transit minutes: ${line}`);
      continue;
    }

    const flightTagMatch = afterMonth.match(/\(([MN])\)/i);

    let flightType: FlightType | null = null;

    if (flightTagMatch?.[1] === "M") {
      flightType = "Morning";
    } else if (flightTagMatch?.[1] === "N") {
      flightType = "Night";
    }

    let foodText = "";

    if (/\b2\s*FOOD\b/i.test(afterMonth)) {
      foodText = "2 food";
    } else if (/\bWITH\s+FOOD\b/i.test(afterMonth)) {
      foodText = "With food";
    } else if (/\bFOOD\b/i.test(afterMonth)) {
      foodText = "Food";
    }

    const key = `${origin}-${destination}`;

    if (!grouped.has(key)) {
      grouped.set(key, {
        origin,
        destination,
        dates: [],
      });
    }

    const sector = grouped.get(key);

    if (!sector) continue;

    for (const day of days) {
      const date = new Date(Date.UTC(year, month, day));

      if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month ||
        date.getUTCDate() !== day
      ) {
        warnings.push(
          `Invalid calendar date: ${day} ${monthMatch[1]} ${year}`
        );
        continue;
      }

      const departureDate = [
        year,
        String(month + 1).padStart(2, "0"),
        String(day).padStart(2, "0"),
      ].join("-");

      const existing = sector.dates.find(
        (item) => item.departure_date === departureDate
      );

      if (existing) {
        const sameEntry =
          existing.airline_code === airlineCode &&
          Number(existing.transit_hours) === transitHours &&
          Number(existing.transit_minutes) === transitMinutes &&
          existing.flight_type === flightType &&
          existing.notice_food === foodText;

        warnings.push(
          sameEntry
            ? `Duplicate date: ${origin}-${destination} on ${departureDate}.`
            : `Conflicting entry: ${origin}-${destination} on ${departureDate}. The notice contains different airline, transit, flight type or food details.`
        );

        continue;
      }

      sector.dates.push({
        ...emptyDate(),
        departure_date: departureDate,
        airline_code: airlineCode,
        transit_hours: transitHours,
        transit_minutes: transitMinutes,
        flight_type: flightType,
        notice_food: foodText,
        notice_tag: flightTagMatch?.[0] || "",
      });
    }
  }

  return {
    sectors: Array.from(grouped.values())
      .map((sector) => ({
        ...sector,
        dates: sector.dates.sort((a, b) =>
          a.departure_date.localeCompare(b.departure_date)
        ),
      }))
      .filter((sector) => sector.dates.length > 0),

    warnings,
  };
}

function makeDateFromLegacy(
  offer: GroupFareOffer
): ParsedDate {
  return {
    ...emptyDate(),
    departure_date: dateValue(offer.departure_date),
    airline_name: offer.airline_name || "",
    fare: offer.fare ?? "",
    currency: offer.currency || "BDT",
    total_seats: offer.total_seats,
    available_seats: offer.available_seats,
  };
}

function normalizeDate(
  date: GroupFareDate
): ParsedDate {
  return {
    ...emptyDate(),
    ...date,
    departure_date: dateValue(date.departure_date),
    airline_name: date.airline_name ?? "",
    flight_number: date.flight_number ?? "",
    fare: date.fare == null ? "" : String(date.fare),
    currency: date.currency || "BDT",
    flight_type: date.flight_type ?? null,
    transit_hours: date.transit_hours ?? 0,
    transit_minutes: date.transit_minutes ?? 0,
    connection_type: date.connection_type ?? null,
    stops: date.stops ?? 0,
    total_seats:
      date.total_seats == null
        ? null
        : String(date.total_seats),
    available_seats:
      date.available_seats == null
        ? null
        : String(date.available_seats),
    is_active: date.is_active ?? true,
  };
}

function validateDateForPublish(
  date: ParsedDate,
  index: number
): string | null {
  if (!date.departure_date) {
    return `Departure Date ${index + 1}: departure date is required.`;
  }

  if (!date.airline_name?.trim()) {
    return `Departure Date ${index + 1}: airline name is required.`;
  }

  if (!date.flight_number?.trim()) {
    return `Departure Date ${index + 1}: flight number is required.`;
  }

  if (date.fare === "" || date.fare === null) {
    return `Departure Date ${index + 1}: fare is required.`;
  }

  const fare = Number(date.fare);

  if (!Number.isFinite(fare) || fare < 0) {
    return `Departure Date ${index + 1}: enter a valid fare.`;
  }

  if (!date.flight_type) {
    return `Departure Date ${index + 1}: flight type is required.`;
  }

  if (!date.connection_type) {
    return `Departure Date ${index + 1}: connection type is required.`;
  }

  if (
    date.total_seats === "" ||
    date.total_seats === null
  ) {
    return `Departure Date ${index + 1}: total seats are required.`;
  }

  if (
    date.available_seats === "" ||
    date.available_seats === null
  ) {
    return `Departure Date ${index + 1}: available seats are required.`;
  }

  const total = Number(date.total_seats);
  const available = Number(date.available_seats);

  if (
    !Number.isInteger(total) ||
    !Number.isInteger(available) ||
    total < 0 ||
    available < 0 ||
    available > total
  ) {
    return `Departure Date ${index + 1}: check the seat inventory.`;
  }

  return null;
}

function validateSectorForPublish(
  sector: SectorForm
): string | null {
  if (
    !sector.origin.trim() ||
    !sector.destination.trim()
  ) {
    return "Origin and destination are required.";
  }

  const activeDates = sector.dates.filter(
    (date) => date.is_active
  );

  if (!activeDates.length) {
    return "At least one active departure date is required.";
  }

  for (let index = 0; index < activeDates.length; index++) {
    const message = validateDateForPublish(
      activeDates[index],
      index
    );

    if (message) return message;
  }

  return null;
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
  const [noticePreview, setNoticePreview] = useState(false);
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);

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

      const response = await fetch(`${API}/admin/group-fares`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      const data: ApiResponse = await response.json();

      if (
        response.status === 401 ||
        response.status === 403
      ) {
        router.push("/admin/login");
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(
          getErrorMessage(
            data,
            "Failed to load Group Fare offers."
          )
        );
      }

      setOffers(
        Array.isArray(data.offers) ? data.offers : []
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load offers."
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
    sectorIndex: number,
    dateIndex: number,
    field: keyof ParsedDate,
    value: string | number | boolean | null
  ) {
    setForm((previous) => ({
      ...previous,
      sectors: previous.sectors.map(
        (sector, currentSectorIndex) => {
          if (currentSectorIndex !== sectorIndex) {
            return sector;
          }

          return {
            ...sector,
            dates: sector.dates.map(
              (date, currentDateIndex) =>
                currentDateIndex === dateIndex
                  ? { ...date, [field]: value }
                  : date
            ),
          };
        }
      ),
    }));
  }

  function parseAndPreview() {
    const year = Number(form.year);

    if (
      !Number.isInteger(year) ||
      year < 2020 ||
      year > 2100
    ) {
      alert("Please enter a valid travel year.");
      return;
    }

    const result = parseNotice(form.notice_text, year);

    if (!result.sectors.length) {
      alert(
        "No supported sector/date lines were found. Please check the notice format."
      );
      return;
    }

    setForm((previous) => ({
      ...previous,
      sectors: result.sectors,
      status: "draft",
    }));

    setParseWarnings(result.warnings);
    setNoticePreview(true);
    setError("");
  }

  function addSector() {
    setForm((previous) => ({
      ...previous,
      sectors: [
        ...previous.sectors,
        emptySector(),
      ],
    }));
  }

  function removeSector(index: number) {
    setForm((previous) => ({
      ...previous,
      sectors: previous.sectors.filter(
        (_, sectorIndex) => sectorIndex !== index
      ),
    }));
  }

  function addDate(sectorIndex: number) {
    setForm((previous) => ({
      ...previous,
      sectors: previous.sectors.map((sector, index) =>
        index === sectorIndex
          ? {
              ...sector,
              dates: [...sector.dates, emptyDate()],
            }
          : sector
      ),
    }));
  }

  function removeDate(
    sectorIndex: number,
    dateIndex: number
  ) {
    setForm((previous) => ({
      ...previous,
      sectors: previous.sectors.map((sector, index) => {
        if (index !== sectorIndex) return sector;

        if (sector.dates[dateIndex]?.id) {
          return {
            ...sector,
            dates: sector.dates.map(
              (date, currentIndex) =>
                currentIndex === dateIndex
                  ? { ...date, is_active: false }
                  : date
            ),
          };
        }

        return {
          ...sector,
          dates: sector.dates.filter(
            (_, currentIndex) =>
              currentIndex !== dateIndex
          ),
        };
      }),
    }));
  }

  function resetForm() {
    setForm({
      ...emptyForm,
      year: String(new Date().getFullYear()),
    });

    setEditingId(null);
    setShowForm(false);
    setNoticePreview(false);
    setParseWarnings([]);
    setError("");
  }

  function openAddForm() {
    resetForm();
    setShowForm(true);
  }

  function openEditForm(offer: GroupFareOffer) {
    const dates =
      offer.dates && offer.dates.length > 0
        ? offer.dates.map(normalizeDate)
        : [makeDateFromLegacy(offer)];

    setEditingId(offer.id);

    setForm({
      notice_text:
        offer.notice_text || offer.description || "",
      year: String(
        dates[0]?.departure_date
          ? dates[0].departure_date.slice(0, 4)
          : new Date().getFullYear()
      ),
      return_date: dateValue(offer.return_date),
      description: offer.description || "",
      terms_conditions: offer.terms_conditions || "",
      status: offer.status || "draft",
      sectors: [
        {
          origin: offer.origin || "",
          destination: offer.destination || "",
          dates,
        },
      ],
    });

    setParseWarnings([]);
    setNoticePreview(true);
    setShowForm(true);
    setError("");
  }

  function buildDatePayload(date: ParsedDate) {
    return {
      ...(date.id ? { id: date.id } : {}),
      departure_date: date.departure_date,
      airline_name: date.airline_name?.trim() || null,
      flight_number:
        date.flight_number?.trim().toUpperCase() || null,
      fare:
        date.fare === "" || date.fare === null
          ? null
          : Number(date.fare),
      currency: (date.currency || "BDT").toUpperCase(),
      flight_type: date.flight_type || null,
      transit_hours: Number(date.transit_hours || 0),
      transit_minutes: Number(date.transit_minutes || 0),
      connection_type: date.connection_type || null,
      stops: Number(date.stops || 0),
      total_seats:
        date.total_seats === "" ||
        date.total_seats === null
          ? null
          : Number(date.total_seats),
      available_seats:
        date.available_seats === "" ||
        date.available_seats === null
          ? null
          : Number(date.available_seats),
      is_active: date.is_active,
    };
  }

  async function saveDrafts() {
    if (parseWarnings.length > 0) {
      alert(
        "Please resolve the notice warnings before saving. Correct the original notice and parse it again."
      );
      return;
    }

    const token = localStorage.getItem("admin_token");

    if (!token) {
      router.push("/admin/login");
      return;
    }

    if (!form.sectors.length) {
      alert("Please parse the notice or add a sector first.");
      return;
    }

    for (const sector of form.sectors) {
      if (
        !sector.origin.trim() ||
        !sector.destination.trim()
      ) {
        alert(
          "Every sector needs an Origin and Destination."
        );
        return;
      }

      if (!sector.dates.length) {
        alert(
          `Please add at least one date for ${sector.origin}-${sector.destination}.`
        );
        return;
      }

      if (
        sector.dates.some((date) => !date.departure_date)
      ) {
        alert(
          `A departure date is missing in ${sector.origin}-${sector.destination}.`
        );
        return;
      }
    }

    let savedCount = 0;
    const savedSectors: string[] = [];

    try {
      setSaving(true);
      setError("");

      for (const sector of form.sectors) {
        const sectorName =
          `${sector.origin}-${sector.destination}`;

        const payload = {
          origin: sector.origin.trim().toUpperCase(),
          destination: sector.destination.trim().toUpperCase(),
          notice_text: form.notice_text,
          return_date: form.return_date || null,
          description: form.description,
          terms_conditions: form.terms_conditions,
          status: "draft",
          dates: sector.dates.map(buildDatePayload),
        };

        const isEditingThisOffer =
          editingId !== null &&
          form.sectors.length === 1;

        const response = await fetch(
          isEditingThisOffer
            ? `${API}/admin/group-fares/${editingId}`
            : `${API}/admin/group-fares`,
          {
            method: isEditingThisOffer ? "PUT" : "POST",
            headers: {
              Accept: "application/json",
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
          }
        );

        const data: ApiResponse = await response.json();

        if (
          response.status === 401 ||
          response.status === 403
        ) {
          router.push("/admin/login");
          return;
        }

        if (!response.ok || !data.success) {
          throw new Error(
            getErrorMessage(
              data,
              `Could not save ${sectorName}.`
            )
          );
        }

        savedCount++;
        savedSectors.push(sectorName);
      }

      alert(
        "Group Fare Draft(s) saved successfully."
      );

      resetForm();
      await loadOffers();
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Draft save failed.";

      const finalMessage =
        savedCount > 0
          ? `${savedCount} sector(s) saved successfully (${savedSectors.join(
              ", "
            )}). Another sector failed: ${message}. Please refresh and check saved offers before retrying.`
          : message;

      setError(finalMessage);
      alert(finalMessage);

      if (savedCount > 0) {
        await loadOffers();
      }
    } finally {
      setSaving(false);
    }
  }

  async function saveOffer(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (parseWarnings.length > 0) {
      alert(
        "Please resolve the notice warnings before saving."
      );
      return;
    }

    if (form.sectors.length !== 1) {
      alert(
        "Please save multiple parsed sectors as Drafts first. Edit each sector separately before publishing."
      );
      return;
    }

    const sector = form.sectors[0];

    if (
      !sector.origin.trim() ||
      !sector.destination.trim()
    ) {
      alert("Origin and Destination are required.");
      return;
    }

    if (!sector.dates.length) {
      alert("Please add at least one departure date.");
      return;
    }

    const token = localStorage.getItem("admin_token");

    if (!token) {
      router.push("/admin/login");
      return;
    }

    if (form.status === "published") {
      const validationMessage =
        validateSectorForPublish(sector);

      if (validationMessage) {
        alert(validationMessage);
        return;
      }
    }

    for (const date of sector.dates) {
      if (!date.departure_date) {
        alert(
          "Every date entry must have a departure date."
        );
        return;
      }
    }

    const payload = {
      origin: sector.origin.trim().toUpperCase(),
      destination: sector.destination.trim().toUpperCase(),
      notice_text: form.notice_text,
      return_date: form.return_date || null,
      description: form.description,
      terms_conditions: form.terms_conditions,
      status: form.status,
      dates: sector.dates.map(buildDatePayload),
    };

    try {
      setSaving(true);
      setError("");

      const response = await fetch(
        editingId
          ? `${API}/admin/group-fares/${editingId}`
          : `${API}/admin/group-fares`,
        {
          method: editingId ? "PUT" : "POST",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      const data: ApiResponse = await response.json();

      if (
        response.status === 401 ||
        response.status === 403
      ) {
        router.push("/admin/login");
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(
          getErrorMessage(
            data,
            "Could not save Group Fare offer."
          )
        );
      }

      alert(
        data.message ||
          "Group Fare offer saved successfully."
      );

      resetForm();
      await loadOffers();
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Save failed.";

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

    if (status === "published") {
      const dates = offer.dates || [];

      if (dates.length) {
        const activeDates = dates.filter(
          (date) => date.is_active
        );

        if (!activeDates.length) {
          alert(
            "At least one active departure date is required."
          );
          openEditForm(offer);
          return;
        }

        for (
          let index = 0;
          index < activeDates.length;
          index++
        ) {
          const message = validateDateForPublish(
            normalizeDate(activeDates[index]),
            index
          );

          if (message) {
            alert(message);
            openEditForm(offer);
            return;
          }
        }
      } else if (
        !offer.airline_name ||
        !offer.departure_date ||
        offer.fare == null ||
        offer.total_seats == null ||
        offer.available_seats == null
      ) {
        alert(
          "Please complete all required fare details before publishing."
        );

        openEditForm(offer);
        return;
      }
    }

    try {
      const response = await fetch(
        `${API}/admin/group-fares/${offer.id}`,
        {
          method: "PUT",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ status }),
        }
      );

      const data: ApiResponse = await response.json();

      if (
        response.status === 401 ||
        response.status === 403
      ) {
        router.push("/admin/login");
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(
          getErrorMessage(
            data,
            "Could not update offer status."
          )
        );
      }

      alert(data.message || "Offer status updated.");
      await loadOffers();
    } catch (err: unknown) {
      alert(
        err instanceof Error
          ? err.message
          : "Status update failed."
      );
    }
  }

  async function deleteOffer(
    offer: GroupFareOffer
  ) {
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
      const response = await fetch(
        `${API}/admin/group-fares/${offer.id}`,
        {
          method: "DELETE",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data: ApiResponse = await response.json();

      if (
        response.status === 401 ||
        response.status === 403
      ) {
        router.push("/admin/login");
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(
          getErrorMessage(
            data,
            "Could not delete offer."
          )
        );
      }

      alert(data.message || "Offer deleted successfully.");
      await loadOffers();
    } catch (err: unknown) {
      alert(
        err instanceof Error
          ? err.message
          : "Delete failed."
      );
    }
  }

  const filteredOffers = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) return offers;

    return offers.filter((offer) =>
      [
        offer.origin,
        offer.destination,
        offer.airline_name,
        offer.notice_text,
        offer.description,
        offer.status,
      ].some((value) =>
        String(value ?? "")
          .toLowerCase()
          .includes(keyword)
      )
    );
  }, [offers, search]);

  return (
    <main className="container-fluid py-4">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
        <div>
          <h2 className="fw-bold mb-1">
            Group Fare Management
          </h2>

          <p className="text-muted mb-0">
            Manage group fare notices, sectors, travel dates and fares.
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
        <section className="card shadow-sm border-0 mb-4">
          <div className="card-body p-4">
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
              <h5 className="fw-bold mb-0">
                {editingId
                  ? "Edit Group Fare Offer"
                  : "Create Group Fare Notice"}
              </h5>

              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={resetForm}
                disabled={saving}
              >
                Close
              </button>
            </div>

            <form onSubmit={saveOffer}>
              <div className="row g-3">
                <div className="col-12">
                  <label className="form-label fw-semibold">
                    Group Fare Notice
                  </label>

                  <textarea
                    className="form-control"
                    rows={5}
                    placeholder={
                      "DAC MCT OV 09,12 DEC\nDAC SLL OV 04,10,16 DEC T-3.25"
                    }
                    value={form.notice_text}
                    onChange={(e) =>
                      updateField(
                        "notice_text",
                        e.target.value
                      )
                    }
                  />

                  <small className="text-muted">
                    Paste your group fare notice. Each supported sector
                    will be grouped separately.
                  </small>
                </div>

                <div className="col-md-4">
                  <label className="form-label fw-semibold">
                    Travel Year *
                  </label>

                  <input
                    type="number"
                    className="form-control"
                    min="2020"
                    max="2100"
                    value={form.year}
                    onChange={(e) =>
                      updateField("year", e.target.value)
                    }
                    required
                  />

                  <small className="text-muted">
                    Year is entered by Admin; it is not guessed by the parser.
                  </small>
                </div>

                <div className="col-md-4">
                  <label className="form-label fw-semibold">
                    Return Date (Optional)
                  </label>

                  <input
                    type="date"
                    className="form-control"
                    value={form.return_date}
                    onChange={(e) =>
                      updateField(
                        "return_date",
                        e.target.value
                      )
                    }
                  />
                </div>

                <div className="col-md-4">
                  <label className="form-label fw-semibold">
                    Publication Status
                  </label>

                  <select
                    className="form-select"
                    value={form.status}
                    onChange={(e) =>
                      updateField(
                        "status",
                        e.target.value as FareStatus
                      )
                    }
                    disabled={!editingId}
                  >
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                    <option value="unpublished">Unpublished</option>
                  </select>

                  {!editingId && (
                    <small className="text-muted">
                      New parsed notices are first saved as Drafts.
                    </small>
                  )}
                </div>

                <div className="col-12">
                  <button
                    type="button"
                    className="btn btn-outline-primary"
                    onClick={parseAndPreview}
                    disabled={!form.notice_text.trim() || saving}
                  >
                    Parse Notice & Preview Sectors
                  </button>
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
                      updateField(
                        "description",
                        e.target.value
                      )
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
                      updateField(
                        "terms_conditions",
                        e.target.value
                      )
                    }
                  />
                </div>
              </div>

              {noticePreview && (
                <>
                  <hr className="my-4" />

                  {parseWarnings.length > 0 && (
                    <div
                      className="alert alert-warning"
                      role="alert"
                    >
                      <h6 className="fw-bold">
                        Notice Review Required
                      </h6>

                      <p className="mb-2">
                        Duplicate or unsupported entries were found.
                        Review the original notice and correct it before saving.
                      </p>

                      <ul className="mb-0">
                        {parseWarnings.map(
                          (warning, index) => (
                            <li key={`${index}-${warning}`}>
                              {warning}
                            </li>
                          )
                        )}
                      </ul>
                    </div>
                  )}

                  <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                    <div>
                      <h5 className="fw-bold mb-1">
                        Sector-wise Flight & Fare Details
                      </h5>

                      <small className="text-muted">
                        Add fare and flight details separately for each date.
                        Blank fare fields are allowed in Draft.
                      </small>
                    </div>

                    <button
                      type="button"
                      className="btn btn-outline-primary"
                      onClick={addSector}
                    >
                      + Add Sector Manually
                    </button>
                  </div>

                  {form.sectors.map(
                    (sector, sectorIndex) => (
                      <div
                        className="card border mb-4"
                        key={`${sector.origin}-${sector.destination}-${sectorIndex}`}
                      >
                        <div className="card-header bg-light d-flex justify-content-between align-items-center flex-wrap gap-2">
                          <strong>
                            Sector #{sectorIndex + 1}
                          </strong>

                          {form.sectors.length > 1 && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={() =>
                                removeSector(sectorIndex)
                              }
                            >
                              Remove Sector
                            </button>
                          )}
                        </div>

                        <div className="card-body">
                          <div className="row g-3 mb-3">
                            <div className="col-md-6">
                              <label className="form-label fw-semibold">
                                Origin *
                              </label>

                              <input
                                className="form-control text-uppercase"
                                maxLength={10}
                                value={sector.origin}
                                onChange={(e) =>
                                  setForm((previous) => ({
                                    ...previous,
                                    sectors: previous.sectors.map(
                                      (item, index) =>
                                        index === sectorIndex
                                          ? {
                                              ...item,
                                              origin:
                                                e.target.value.toUpperCase(),
                                            }
                                          : item
                                    ),
                                  }))
                                }
                                required
                              />
                            </div>

                            <div className="col-md-6">
                              <label className="form-label fw-semibold">
                                Destination *
                              </label>

                              <input
                                className="form-control text-uppercase"
                                maxLength={10}
                                value={sector.destination}
                                onChange={(e) =>
                                  setForm((previous) => ({
                                    ...previous,
                                    sectors: previous.sectors.map(
                                      (item, index) =>
                                        index === sectorIndex
                                          ? {
                                              ...item,
                                              destination:
                                                e.target.value.toUpperCase(),
                                            }
                                          : item
                                    ),
                                  }))
                                }
                                required
                              />
                            </div>
                          </div>

                          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                            <strong>
                              {sector.origin || "Origin"} →{" "}
                              {sector.destination || "Destination"}
                            </strong>

                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary"
                              onClick={() =>
                                addDate(sectorIndex)
                              }
                            >
                              + Add Travel Date
                            </button>
                          </div>

                          {sector.dates.map(
                            (date, dateIndex) => (
                              <div
                                className="border rounded p-3 mb-3"
                                key={
                                  date.id ??
                                  `${sectorIndex}-${dateIndex}`
                                }
                              >
                                <div className="d-flex justify-content-between align-items-center mb-3">
                                  <strong>
                                    Travel Date #{dateIndex + 1}
                                  </strong>

                                  <label className="form-check-label small">
                                    <input
                                      type="checkbox"
                                      className="form-check-input me-1"
                                      checked={date.is_active}
                                      onChange={(e) =>
                                        updateDate(
                                          sectorIndex,
                                          dateIndex,
                                          "is_active",
                                          e.target.checked
                                        )
                                      }
                                    />
                                    Active
                                  </label>
                                </div>

                                <div className="row g-3">
                                  <div className="col-md-4">
                                    <label className="form-label">
                                      Departure Date *
                                    </label>

                                    <input
                                      type="date"
                                      className="form-control"
                                      value={date.departure_date}
                                      onChange={(e) =>
                                        updateDate(
                                          sectorIndex,
                                          dateIndex,
                                          "departure_date",
                                          e.target.value
                                        )
                                      }
                                      required
                                    />
                                  </div>

                                  <div className="col-md-4">
                                    <label className="form-label">
                                      Airline Name
                                    </label>

                                    <input
                                      className="form-control"
                                      value={date.airline_name ?? ""}
                                      placeholder="Enter airline name later"
                                      onChange={(e) =>
                                        updateDate(
                                          sectorIndex,
                                          dateIndex,
                                          "airline_name",
                                          e.target.value
                                        )
                                      }
                                    />
                                  </div>

                                  <div className="col-md-4">
                                    <label className="form-label">
                                      Flight Number
                                    </label>

                                    <input
                                      className="form-control text-uppercase"
                                      value={date.flight_number ?? ""}
                                      placeholder="Enter flight number later"
                                      onChange={(e) =>
                                        updateDate(
                                          sectorIndex,
                                          dateIndex,
                                          "flight_number",
                                          e.target.value.toUpperCase()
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
                                      value={date.fare ?? ""}
                                      placeholder="Enter fare later"
                                      onChange={(e) =>
                                        updateDate(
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
                                        updateDate(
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
                                      value={date.flight_type ?? ""}
                                      onChange={(e) =>
                                        updateDate(
                                          sectorIndex,
                                          dateIndex,
                                          "flight_type",
                                          (e.target.value ||
                                            null) as FlightType | null
                                        )
                                      }
                                    >
                                      <option value="">
                                        Not set
                                      </option>
                                      <option value="Morning">
                                        Morning
                                      </option>
                                      <option value="Day">
                                        Day
                                      </option>
                                      <option value="Evening">
                                        Evening
                                      </option>
                                      <option value="Night">
                                        Night
                                      </option>
                                    </select>
                                  </div>

                                  <div className="col-md-3">
                                    <label className="form-label">
                                      Connection Type
                                    </label>

                                    <select
                                      className="form-select"
                                      value={date.connection_type ?? ""}
                                      onChange={(e) =>
                                        updateDate(
                                          sectorIndex,
                                          dateIndex,
                                          "connection_type",
                                          (e.target.value ||
                                            null) as ConnectionType | null
                                        )
                                      }
                                    >
                                      <option value="">
                                        Not set
                                      </option>
                                      <option value="Direct">
                                        Direct
                                      </option>
                                      <option value="Connecting">
                                        Connecting
                                      </option>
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
                                        updateDate(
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
                                        updateDate(
                                          sectorIndex,
                                          dateIndex,
                                          "transit_minutes",
                                          e.target.value
                                        )
                                      }
                                    />
                                  </div>

                                  <div className="col-md-2">
                                    <label className="form-label">
                                      Stops
                                    </label>

                                    <input
                                      type="number"
                                      min="0"
                                      className="form-control"
                                      value={date.stops}
                                      onChange={(e) =>
                                        updateDate(
                                          sectorIndex,
                                          dateIndex,
                                          "stops",
                                          e.target.value
                                        )
                                      }
                                    />
                                  </div>

                                  <div className="col-md-2">
                                    <label className="form-label">
                                      Total Seats
                                    </label>

                                    <input
                                      type="number"
                                      min="0"
                                      className="form-control"
                                      value={date.total_seats ?? ""}
                                      placeholder="Later"
                                      onChange={(e) =>
                                        updateDate(
                                          sectorIndex,
                                          dateIndex,
                                          "total_seats",
                                          e.target.value
                                        )
                                      }
                                    />
                                  </div>

                                  <div className="col-md-2">
                                    <label className="form-label">
                                      Available Seats
                                    </label>

                                    <input
                                      type="number"
                                      min="0"
                                      className="form-control"
                                      value={date.available_seats ?? ""}
                                      placeholder="Later"
                                      onChange={(e) =>
                                        updateDate(
                                          sectorIndex,
                                          dateIndex,
                                          "available_seats",
                                          e.target.value
                                        )
                                      }
                                    />
                                  </div>
                                </div>

                                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mt-3">
                                  <small className="text-muted">
                                    {date.airline_code
                                      ? `Notice airline code: ${date.airline_code}`
                                      : "Airline code: Not set"}
                                    {" · "}
                                    Transit: {date.transit_hours}h{" "}
                                    {date.transit_minutes}m
                                    {" · "}
                                    {date.notice_tag || "No M/N tag"}
                                    {" · "}
                                    {date.notice_food ||
                                      "Food not specified"}
                                    {" · "}
                                    {date.connection_type ||
                                      "Connection not set"}
                                    {" · "}
                                    {date.stops} stop(s)
                                  </small>

                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-danger"
                                    onClick={() =>
                                      removeDate(
                                        sectorIndex,
                                        dateIndex
                                      )
                                    }
                                    disabled={
                                      sector.dates.length <= 1
                                    }
                                  >
                                    Remove Date
                                  </button>
                                </div>
                              </div>
                            )
                          )}
                        </div>
                      </div>
                    )
                  )}
                </>
              )}

              <div className="d-flex gap-2 flex-wrap mt-3">
                <button
                  type="button"
                  className="btn btn-primary px-4"
                  onClick={saveDrafts}
                  disabled={
                    saving ||
                    !form.sectors.length ||
                    parseWarnings.length > 0
                  }
                >
                  {saving ? "Saving..." : "Save as Draft"}
                </button>

                {editingId !== null && (
                  <button
                    type="submit"
                    className="btn btn-success px-4"
                    disabled={
                      saving || parseWarnings.length > 0
                    }
                  >
                    {saving ? "Saving..." : "Save Changes"}
                  </button>
                )}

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
        </section>
      )}

      <section className="card shadow-sm border-0">
        <div className="card-body">
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-3">
            <div>
              <h5 className="fw-bold mb-1">
                Existing Group Fare Offers
              </h5>

              <small className="text-muted">
                Manage Draft, Published and Unpublished offers.
              </small>
            </div>

            <div className="d-flex gap-2">
              <input
                className="form-control"
                placeholder="Search sector or notice..."
                value={search}
                onChange={(e) =>
                  setSearch(e.target.value)
                }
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
              <div
                className="spinner-border text-primary"
                role="status"
              />

              <p className="text-muted mt-2 mb-0">
                Loading offers...
              </p>
            </div>
          ) : filteredOffers.length === 0 ? (
            <div className="alert alert-light border mb-0">
              No Group Fare offers found.
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle">
                <thead className="table-light">
                  <tr>
                    <th>Sector</th>
                    <th>Travel Dates</th>
                    <th>Notice</th>
                    <th>Status</th>
                    <th style={{ minWidth: 250 }}>
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {filteredOffers.map((offer) => {
                    const dates = offer.dates || [];

                    return (
                      <tr key={offer.id}>
                        <td>
                          <strong>
                            {offer.origin} → {offer.destination}
                          </strong>
                        </td>

                        <td>
                          {dates.length ? (
                            <div className="d-flex flex-column gap-1">
                              {dates.map((date, index) => (
                                <small
                                  key={date.id ?? index}
                                >
                                  {formatDate(
                                    date.departure_date
                                  )}
                                </small>
                              ))}
                            </div>
                          ) : (
                            formatDate(offer.departure_date)
                          )}
                        </td>

                        <td>
                          <span
                            className="d-inline-block text-truncate"
                            style={{ maxWidth: 260 }}
                            title={offer.notice_text || ""}
                          >
                            {offer.notice_text ||
                              offer.description ||
                              "-"}
                          </span>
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
                          <div className="d-flex gap-2 flex-wrap">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary"
                              onClick={() =>
                                openEditForm(offer)
                              }
                            >
                              Edit
                            </button>

                            {offer.status !== "published" ? (
                              <button
                                type="button"
                                className="btn btn-sm btn-success"
                                onClick={() =>
                                  void changeStatus(
                                    offer,
                                    "published"
                                  )
                                }
                              >
                                Publish
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary"
                                onClick={() =>
                                  void changeStatus(
                                    offer,
                                    "unpublished"
                                  )
                                }
                              >
                                Unpublish
                              </button>
                            )}

                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={() =>
                                void deleteOffer(offer)
                              }
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
