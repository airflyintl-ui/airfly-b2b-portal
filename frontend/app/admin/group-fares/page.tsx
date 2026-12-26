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
  // Original notice lines belonging only to this sector.
  // Keep the user's spelling, punctuation and line order unchanged.
  notice_lines: string[];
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

const AIRLINE_NAMES: Record<string, string> = {
  OV: "SalamAir",
  WY: "Oman Air",
  FZ: "flydubai",
  G9: "Air Arabia",
};

const emptyDate = (): ParsedDate => ({
  departure_date: "",
  airline_name: "",
  flight_number: null,
  fare: "",
  currency: "BDT",
  flight_type: null,
  meal_info: null,
  transit_hours: "",
  transit_minutes: "",
  connection_type: null,
  stops: "",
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

async function readApiResponse(
  response: Response,
  fallback: string
): Promise<ApiResponse> {
  const raw = await response.text();

  if (!raw.trim()) {
    return {};
  }

  try {
    return JSON.parse(raw) as ApiResponse;
  } catch {
    const readable = raw
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 240);

    throw new Error(
      `${fallback} Server returned a non-JSON response (HTTP ${response.status}).${
        readable ? ` Response: ${readable}` : ""
      }`
    );
  }
}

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
    notice_lines: [],
    dates: [emptyDate()],
  };
}

function parseNotice(
  notice: string,
  year: number
): ParseResult {
  const grouped = new Map<string, SectorForm>();
  const warnings: string[] = [];
  const unassignedLines: string[] = [];

  // Keep every non-empty source line exactly as the admin typed it.
  const lines = notice
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);

  for (const rawLine of lines) {
    const line = rawLine.trim().toUpperCase();

    let origin = "";
    let destination = "";
    let airlineCode = "";
    let remaining = "";

    // Hyphen format: FZ-CGP-DXB-08/10/14DEC.33500
    // Also accepts spaces or mixed separators: FZ CGP-DXB 08/10 DEC.
    const hyphenHeader = line.match(
      /^([A-Z0-9]{2,3})[\s-]+([A-Z]{3})[\s-]+([A-Z]{3})[-.:\s]+(.+)$/i
    );

    // Airline-first format: OV CGP MCT 12,14 DEC M 37,000
    const airlineFirstHeader = line.match(
      /^([A-Z0-9]{2,3})\s+([A-Z]{3})\s+([A-Z]{3})\s+(.+)$/i
    );

    // Existing format: CGP MCT OV 12,14 DEC FARE-37000
    const legacyHeader = line.match(
      /^([A-Z]{3})\s+([A-Z]{3})\s+([A-Z0-9]{2,3})\s+(.+)$/i
    );

    if (hyphenHeader) {
      airlineCode = hyphenHeader[1];
      origin = hyphenHeader[2];
      destination = hyphenHeader[3];
      remaining = hyphenHeader[4];
    } else if (airlineFirstHeader) {
      airlineCode = airlineFirstHeader[1];
      origin = airlineFirstHeader[2];
      destination = airlineFirstHeader[3];
      remaining = airlineFirstHeader[4];
    } else if (legacyHeader) {
      origin = legacyHeader[1];
      destination = legacyHeader[2];
      airlineCode = legacyHeader[3];
      remaining = legacyHeader[4];
    } else {
      unassignedLines.push(rawLine);
      warnings.push(`Could not identify sector/airline: ${rawLine.trim()}`);
      continue;
    }

    const key = `${origin}-${destination}`;
    if (!grouped.has(key)) {
      grouped.set(key, {
        origin,
        destination,
        notice_lines: [],
        dates: [],
      });
    }

    const sector = grouped.get(key);
    if (!sector) {
      unassignedLines.push(rawLine);
      continue;
    }

    // Preserve this source line even when some details cannot be parsed.
    sector.notice_lines.push(rawLine);

    const monthMatch = remaining.match(
      /(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)/i
    );

    if (!monthMatch || monthMatch.index === undefined) {
      warnings.push(`Month/date not recognized; line preserved: ${rawLine.trim()}`);
      continue;
    }

    const month = MONTHS[monthMatch[1].toUpperCase()];
    if (month === undefined) {
      warnings.push(`Month not supported; line preserved: ${rawLine.trim()}`);
      continue;
    }

    // Date list is normally before the month: 03,06,09-12 JAN.
    // Also tolerate a month followed by days: JAN 03,06,09-12.
    const beforeMonth = remaining.slice(0, monthMatch.index);
    const afterMonthToken = remaining.slice(
      monthMatch.index + monthMatch[0].length
    );
    const beforeDayMatches = Array.from(
      beforeMonth.matchAll(/(\d{1,2})(?:\s*-\s*(\d{1,2}))?/g)
    );
    const afterDayMatches = Array.from(
      afterMonthToken.matchAll(/(?:^|[\s,/.])(\d{1,2})(?:\s*-\s*(\d{1,2}))?(?=$|[\s,/.])/g)
    );
    const dayMatches = beforeDayMatches.length
      ? beforeDayMatches
      : afterDayMatches;
    const daySource = beforeDayMatches.length ? beforeMonth : afterMonthToken;
    const days: number[] = [];
    let invalidDatePart = false;

    for (const dayMatch of dayMatches) {
      const startDay = Number(dayMatch[1]);
      const endDay = dayMatch[2] ? Number(dayMatch[2]) : startDay;

      if (
        startDay < 1 ||
        startDay > 31 ||
        endDay < 1 ||
        endDay > 31 ||
        endDay < startDay
      ) {
        invalidDatePart = true;
        continue;
      }

      for (let day = startDay; day <= endDay; day++) {
        if (!days.includes(day)) days.push(day);
      }
    }

    if (invalidDatePart) {
      warnings.push(`Invalid date part; valid dates on the line were retained: ${rawLine.trim()}`);
    }

    if (!days.length) {
      warnings.push(`Travel date not recognized; line preserved: ${rawLine.trim()}`);
      continue;
    }

    // Remove the date portion before checking optional flight details.
    let detailsText = `${beforeMonth} ${afterMonthToken}`;
    if (beforeDayMatches.length) {
      detailsText = afterMonthToken;
    } else {
      detailsText = afterMonthToken.replace(
        /(?:^|[\s,/.])\d{1,2}(?:\s*-\s*\d{1,2})?(?=$|[\s,/.])/g,
        " "
      );
    }

    // Accept FARE-37000, 37,000, .42000 and 42000 at the end.
    const fareMatch = detailsText.match(
      /(?:\bFARE\s*[-:]?\s*|\s+|(?<!\d)\.)([\d,]+(?:\.\d{1,2})?)\s*$/i
    );
    const fare: number | "" = fareMatch
      ? Number(fareMatch[1].replace(/,/g, ""))
      : "";

    if (fareMatch && !Number.isFinite(fare)) {
      warnings.push(`Fare not recognized; line preserved: ${rawLine.trim()}`);
    }

    if (fareMatch && fareMatch.index !== undefined) {
      detailsText = detailsText.slice(0, fareMatch.index);
    }

    // Accept T-04H, (T-02), T-3.25 and T 03 H.
    const transitMatch = detailsText.match(
      /\bT\s*[-:]?\s*(\d{1,2})(?:\s*[.:/]\s*(\d{1,2}))?\s*H?\b/i
    );
    const transitHours: number | "" = transitMatch
      ? Number(transitMatch[1])
      : "";
    const transitMinutes: number | "" = transitMatch?.[2]
      ? Number(transitMatch[2])
      : "";

    if (Number(transitMinutes || 0) > 59) {
      warnings.push(`Transit minutes are invalid; transit left blank: ${rawLine.trim()}`);
    }

    const flightTagMatch = detailsText.match(
      /(?:^|[\s(])(M\s*\/\s*N|M|N|E|D)(?=$|[\s)])/i
    );
    const flightCode = flightTagMatch?.[1]
      ?.replace(/\s+/g, "")
      .toUpperCase();

    let flightType: FlightType | null = null;
    if (flightCode === "M") flightType = "Morning";
    else if (flightCode === "N") flightType = "Night";
    else if (flightCode === "M/N") flightType = "Morning/Night";
    else if (flightCode === "E") flightType = "Evening";
    else if (flightCode === "D") flightType = "Day";

    let foodText = "";
    if (/\b2\s*FOOD\b/i.test(detailsText)) {
      foodText = "2 FOOD";
    } else if (/\bWITH\s+FOOD\b/i.test(detailsText)) {
      foodText = "WITH FOOD";
    } else if (/\bFOOD\b/i.test(detailsText)) {
      foodText = "FOOD";
    }

    const direct = /\bDIRECT\b/i.test(detailsText);
    const validTransit = transitMatch &&
      Number(transitMinutes || 0) <= 59;
    const connectionType: ConnectionType | null = direct
      ? "Direct"
      : validTransit
        ? "Connecting"
        : null;

   for (const day of days) {
  const explicitYearMatch = remaining.match(/\b(20\d{2})\b/);

  const today = new Date();
  const todayMonth = today.getMonth();
  const todayDay = today.getDate();

  // Explicit year always takes priority.
  // Otherwise, dates before today's month/day move to next year.
  const dateYear = explicitYearMatch
    ? Number(explicitYearMatch[1])
    : (
        month < todayMonth ||
        (month === todayMonth && day < todayDay)
      )
      ? year + 1
      : year;

  const date = new Date(Date.UTC(dateYear, month, day));

  if (
    date.getUTCFullYear() !== dateYear ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== day
  ) {
    warnings.push(
      `Invalid calendar date skipped: ${day} ${monthMatch[1]} ${dateYear}`
    );
    continue;
  }

  const departureDate = [
    dateYear,
    String(month + 1).padStart(2, "0"),
    String(day).padStart(2, "0"),
  ].join("-");

      // Do not silently discard repeated source entries.
      sector.dates.push({
        ...emptyDate(),
        departure_date: departureDate,
        airline_code: airlineCode,
        airline_name: AIRLINE_NAMES[airlineCode] || airlineCode,
        fare: fare === "" ? "" : fare,
        currency: "BDT",
        transit_hours: transitHours,
        transit_minutes:
          Number(transitMinutes || 0) <= 59 ? transitMinutes : "",
        connection_type: connectionType,
        flight_type: flightType,
        meal_info: foodText || null,
        notice_food: foodText,
        notice_tag: flightCode || "",
        stops: direct ? 0 : "",
      });
    }
  }

  const sectors = Array.from(grouped.values());

  // Any line that cannot safely be assigned to a sector is still saved
  // with the first sector's notice. If no sector was recognized, show a
  // manual-entry sector so the admin can complete it without losing text.
  if (unassignedLines.length) {
    if (sectors.length) {
      sectors[0].notice_lines.push(...unassignedLines);
    } else {
      sectors.push({
        origin: "",
        destination: "",
        notice_lines: [...unassignedLines],
        dates: [emptyDate()],
      });
    }
  }

  return {
    sectors: sectors.map((sector) => ({
      ...sector,
      // Preserve the order in which travel dates appeared in the notice.
      dates: sector.dates,
    })),
    warnings,
  };
}
function extractSectorNoticeLines(
  notice: string,
  origin: string,
  destination: string
): string[] {
  const wantedOrigin = origin.trim().toUpperCase();
  const wantedDestination = destination.trim().toUpperCase();

  const allLines = notice
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const matchingLines = allLines.filter((rawLine) => {
    const line = rawLine.toUpperCase();

    // Hyphen format: FZ-CGP-DXB-08/10/14DEC.33500
    const hyphenHeader = line.match(
      /^([A-Z0-9]{2,3})-([A-Z]{3})-([A-Z]{3})[-.]/
    );

    // Airline-first format: OV CGP MCT 12,14 DEC M 37,000
    const airlineFirstHeader = line.match(
      /^([A-Z0-9]{2,3})\s+([A-Z]{3})\s+([A-Z]{3})\s+/
    );

    // Existing format: CGP MCT OV 09,12 DEC FARE-37000
    const legacyHeader = line.match(
      /^([A-Z]{3})\s+([A-Z]{3})\s+([A-Z0-9]{2,3})\s+/
    );

    const lineOrigin = hyphenHeader
      ? hyphenHeader[2]
      : airlineFirstHeader
        ? airlineFirstHeader[2]
        : legacyHeader
          ? legacyHeader[1]
          : "";

    const lineDestination = hyphenHeader
      ? hyphenHeader[3]
      : airlineFirstHeader
        ? airlineFirstHeader[3]
        : legacyHeader
          ? legacyHeader[2]
          : "";

    return (
      lineOrigin === wantedOrigin &&
      lineDestination === wantedDestination
    );
  });

  // For manually written/nonstandard notices, keep the original text
  // instead of silently deleting it.
  return matchingLines.length ? matchingLines : allLines;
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
    flight_number: null,
    fare: date.fare == null ? "" : String(date.fare),
    currency: date.currency || "BDT",
    flight_type: date.flight_type ?? null,
    meal_info: date.meal_info ?? null,
    notice_food: date.meal_info ?? "",
    transit_hours:
      date.transit_hours == null ? "" : date.transit_hours,
    transit_minutes:
      date.transit_minutes == null ? "" : date.transit_minutes,
    connection_type: date.connection_type ?? null,
    stops: date.stops == null ? "" : date.stops,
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
  const [selectedOfferIds, setSelectedOfferIds] = useState<number[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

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

      const data: ApiResponse = await readApiResponse(
        response,
        "The server could not complete this request."
      );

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

    const sectorNoticeLines = extractSectorNoticeLines(
      offer.notice_text || offer.description || "",
      offer.origin || "",
      offer.destination || ""
    );

    setEditingId(offer.id);

    setForm({
      notice_text: sectorNoticeLines.join("\n"),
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
          notice_lines: sectorNoticeLines,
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

      // Flight Number UI থেকে সরানো হয়েছে।
      // Database column অক্ষত থাকবে।
      flight_number: null,

      fare:
        date.fare === "" || date.fare === null
          ? null
          : Number(date.fare),

      currency: (date.currency || "BDT").toUpperCase(),
      flight_type: date.flight_type || null,
      meal_info:
        date.meal_info == null
          ? date.notice_food || null
          : date.meal_info.trim() || null,

      transit_hours:
        date.transit_hours === "" ||
        date.transit_hours === null
          ? null
          : Number(date.transit_hours),

      transit_minutes:
        date.transit_minutes === "" ||
        date.transit_minutes === null
          ? null
          : Number(date.transit_minutes),

      connection_type: date.connection_type || null,

      stops:
        date.stops === "" || date.stops === null
          ? null
          : Number(date.stops),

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
          notice_text:
            sector.notice_lines.length > 0
              ? sector.notice_lines.join("\n")
              : form.notice_text,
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

        const data: ApiResponse = await readApiResponse(
        response,
        "The server could not complete this request."
      );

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

      alert("Group Fare Draft(s) saved successfully.");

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
      notice_text:
        sector.notice_lines.length > 0
          ? sector.notice_lines.join("\n")
          : form.notice_text,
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

      const data: ApiResponse = await readApiResponse(
        response,
        "The server could not complete this request."
      );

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
      } else if (!offer.departure_date) {
        alert("At least one departure date is required.");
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

      const data: ApiResponse = await readApiResponse(
        response,
        "The server could not complete this request."
      );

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

      const data: ApiResponse = await readApiResponse(
        response,
        "The server could not complete this request."
      );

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

  async function runBulkAction(
    action: "published" | "unpublished" | "delete"
  ) {
    const targets = filteredOffers.filter((offer) =>
      selectedOfferIds.includes(offer.id)
    );

    if (!targets.length) {
      alert("Please select at least one offer.");
      return;
    }

    if (action === "published") {
      for (const offer of targets) {
        const dates = offer.dates || [];
        if (dates.length) {
          const activeDates = dates.filter((date) => date.is_active);
          if (!activeDates.length) {
            alert(
              `${offer.origin}-${offer.destination}: at least one active departure date is required.`
            );
            return;
          }

          for (let index = 0; index < activeDates.length; index++) {
            const message = validateDateForPublish(
              normalizeDate(activeDates[index]),
              index
            );
            if (message) {
              alert(`${offer.origin}-${offer.destination}: ${message}`);
              return;
            }
          }
        } else if (!offer.departure_date) {
          alert(
            `${offer.origin}-${offer.destination}: at least one departure date is required.`
          );
          return;
        }
      }
    }

    const actionLabel =
      action === "published"
        ? "publish"
        : action === "unpublished"
          ? "unpublish"
          : "delete";

    const confirmed = confirm(
      `Are you sure you want to ${actionLabel} ${targets.length} selected Group Fare offer(s)?`
    );
    if (!confirmed) return;

    const token = localStorage.getItem("admin_token");
    if (!token) {
      router.push("/admin/login");
      return;
    }

    let succeeded = 0;
    const failures: string[] = [];

    try {
      setBulkBusy(true);
      setError("");

      for (const offer of targets) {
        try {
          const response = await fetch(
            `${API}/admin/group-fares/${offer.id}`,
            {
              method: action === "delete" ? "DELETE" : "PUT",
              headers: {
                Accept: "application/json",
                Authorization: `Bearer ${token}`,
                ...(action === "delete"
                  ? {}
                  : { "Content-Type": "application/json" }),
              },
              ...(action === "delete"
                ? {}
                : { body: JSON.stringify({ status: action }) }),
            }
          );

          const data: ApiResponse = await readApiResponse(
            response,
            "The server could not complete this request."
          );

          if (response.status === 401 || response.status === 403) {
            router.push("/admin/login");
            return;
          }

          if (!response.ok || !data.success) {
            throw new Error(
              getErrorMessage(
                data,
                `Could not ${actionLabel} ${offer.origin}-${offer.destination}.`
              )
            );
          }

          succeeded++;
        } catch (err: unknown) {
          failures.push(
            `${offer.origin}-${offer.destination} (ID ${offer.id}): ${
              err instanceof Error ? err.message : "Request failed"
            }`
          );
        }
      }

      setSelectedOfferIds([]);
      await loadOffers();

      if (failures.length) {
        alert(
          `${succeeded} offer(s) ${actionLabel}ed successfully.\n\nFailed: ${failures.length}\n${failures.join("\n")}`
        );
      } else {
        alert(
          `${succeeded} selected offer(s) ${
            action === "published"
              ? "published"
              : action === "unpublished"
                ? "unpublished"
                : "deleted"
          } successfully.`
        );
      }
    } finally {
      setBulkBusy(false);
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
                      "DAC MCT OV 09,12 DEC FARE-37000\nOV CGP MCT 12,14 DEC M 37,000\nFZ-CGP-DOH-08/10/13DEC. (T-02) FOOD.42000"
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
                    Old, current and mixed notice formats are detected where possible. Unknown or incomplete lines are preserved for manual review; unrecognized details remain blank.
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
                        Some Notice Lines Need Review
                      </h6>

                      <p className="mb-2">
                        Some details could not be identified automatically.
                        The original notice lines are preserved. Please review the fields below;
                        warnings alone do not prevent Draft saving.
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
                        Only Departure Date is required. Other details can remain blank.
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
                                      <option value="Morning/Night">
                                        Morning / Night
                                      </option>
                                    </select>
                                  </div>

                                  <div className="col-md-3">
                                    <label className="form-label">
                                      Meal / Food
                                    </label>

                                    <input
                                      className="form-control"
                                      value={date.meal_info ?? date.notice_food ?? ""}
                                      placeholder="e.g. FOOD"
                                      onChange={(e) =>
                                        updateDate(
                                          sectorIndex,
                                          dateIndex,
                                          "meal_info",
                                          e.target.value
                                        )
                                      }
                                    />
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
                                      value={date.transit_hours ?? ""}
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
                                      value={date.transit_minutes ?? ""}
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
                                      value={date.stops ?? ""}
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
                                    Airline code:{" "}
                                    {date.airline_code || "Not set"}
                                    {" · "}
                                    Transit:{" "}
                                    {date.transit_hours === "" ||
                                    date.transit_hours === null
                                      ? "Not set"
                                      : `${date.transit_hours}h`}
                                    {date.transit_minutes === "" ||
                                    date.transit_minutes === null
                                      ? ""
                                      : ` ${date.transit_minutes}m`}
                                    {" · "}
                                    {date.notice_tag || "No M/N tag"}
                                    {" · "}
                                    {date.notice_food || date.meal_info ||
                                      "Food not specified"}
                                    {" · "}
                                    {date.connection_type ||
                                      "Connection not set"}
                                    {" · "}
                                    {date.stops === "" ||
                                    date.stops === null
                                      ? "Stops not set"
                                      : `${date.stops} stop(s)`}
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
                    !form.sectors.length
                  }
                >
                  {saving ? "Saving..." : "Save as Draft"}
                </button>

                {editingId !== null && (
                  <button
                    type="submit"
                    className="btn btn-success px-4"
                    disabled={
                      saving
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

          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3 p-3 bg-light rounded">
            <label className="form-check-label d-flex align-items-center gap-2 fw-semibold">
              <input
                type="checkbox"
                className="form-check-input mt-0"
                checked={
                  filteredOffers.length > 0 &&
                  filteredOffers.every((offer) =>
                    selectedOfferIds.includes(offer.id)
                  )
                }
                onChange={(e) => {
                  const visibleIds = filteredOffers.map((offer) => offer.id);
                  setSelectedOfferIds((previous) =>
                    e.target.checked
                      ? Array.from(new Set([...previous, ...visibleIds]))
                      : previous.filter((id) => !visibleIds.includes(id))
                  );
                }}
                disabled={loading || filteredOffers.length === 0 || bulkBusy}
              />
              Select All ({filteredOffers.length})
            </label>

            <div className="d-flex align-items-center gap-2 flex-wrap">
              <small className="text-muted">
                {filteredOffers.filter((offer) =>
                  selectedOfferIds.includes(offer.id)
                ).length} selected
              </small>
              <button
                type="button"
                className="btn btn-sm btn-success"
                onClick={() => void runBulkAction("published")}
                disabled={
                  bulkBusy ||
                  !filteredOffers.some((offer) =>
                    selectedOfferIds.includes(offer.id)
                  )
                }
              >
                {bulkBusy ? "Processing..." : "Publish Selected"}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={() => void runBulkAction("unpublished")}
                disabled={
                  bulkBusy ||
                  !filteredOffers.some((offer) =>
                    selectedOfferIds.includes(offer.id)
                  )
                }
              >
                Unpublish Selected
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline-danger"
                onClick={() => void runBulkAction("delete")}
                disabled={
                  bulkBusy ||
                  !filteredOffers.some((offer) =>
                    selectedOfferIds.includes(offer.id)
                  )
                }
              >
                Delete Selected
              </button>
              <button
                type="button"
                className="btn btn-sm btn-link"
                onClick={() => setSelectedOfferIds([])}
                disabled={bulkBusy || selectedOfferIds.length === 0}
              >
                Clear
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
                    <th style={{ width: 48 }}>
                      <span className="visually-hidden">Select</span>
                    </th>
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
                    const uniqueTravelDates: string[] = Array.from(
                      new Set<string>(
                        dates
                          .map((date): string => dateValue(date.departure_date))
                          .filter((date: string) => date.length > 0)
                      )
                    ).sort();

                    return (
                      <tr key={offer.id}>
                        <td>
                          <input
                            type="checkbox"
                            className="form-check-input"
                            aria-label={`Select ${offer.origin}-${offer.destination}`}
                            checked={selectedOfferIds.includes(offer.id)}
                            onChange={(e) =>
                              setSelectedOfferIds((previous) =>
                                e.target.checked
                                  ? [...previous, offer.id]
                                  : previous.filter((id) => id !== offer.id)
                              )
                            }
                            disabled={bulkBusy}
                          />
                        </td>
                        <td>
                          <strong>
                            {offer.origin} → {offer.destination}
                          </strong>
                        </td>

                        <td>
                          {uniqueTravelDates.length ? (
                            <div className="d-flex flex-column gap-1">
                              {uniqueTravelDates.map((date) => (
                                <small key={date}>
                                  {formatDate(date)}
                                </small>
                              ))}
                            </div>
                          ) : (
                            formatDate(offer.departure_date)
                          )}
                        </td>

                        <td>
                          <span
                            className="d-inline-block"
                            style={{
                              maxWidth: 320,
                              maxHeight: 130,
                              overflowY: "auto",
                              whiteSpace: "pre-line",
                              verticalAlign: "top",
                            }}
                            title={offer.notice_text || offer.description || ""}
                          >
                            {extractSectorNoticeLines(
                              offer.notice_text || offer.description || "",
                              offer.origin,
                              offer.destination
                            ).join("\n") || "-"}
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
