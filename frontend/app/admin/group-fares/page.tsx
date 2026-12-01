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

    // Supports T-3.25, T-2:30 and T-7
    const transitMatch = remaining.match(
      /\bT-(\d{1,2})(?:[.:](\d{1,2}))?\b/
    );

    if (transitMatch) {
      const hours = Number(transitMatch[1] || 0);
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
