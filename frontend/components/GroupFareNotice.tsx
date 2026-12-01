"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import API from "@/services/api";

type GroupFareDate = {
  id: number;
  departure_date: string;
  airline_name: string;
  flight_number?: string | null;
  fare: number | string;
  currency: string;
  flight_type?: string | null;
  transit_hours?: number | null;
  transit_minutes?: number | null;
  connection_type?: string | null;
  stops?: number | null;
  is_active: boolean;
};

type GroupFareOffer = {
  id: number;
  origin?: string;
  destination?: string;
  notice_text?: string | null;
  airline_name?: string;
  departure_date?: string;
  fare?: number | string;
  currency?: string;
  dates?: GroupFareDate[];
};

type ApiResponse = {
  success: boolean;
  offers: GroupFareOffer[];
};

function formatDate(value?: string) {
  if (!value) return "Date not available";

  const datePart = value.substring(0, 10);
  const [year, month, day] = datePart.split("-").map(Number);

  if (!year || !month || !day) return datePart;

  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatFare(fare?: number | string, currency = "BDT") {
  const amount = Number(fare);

  if (!Number.isFinite(amount)) return "Contact for fare";

  return `${currency} ${amount.toLocaleString("en-US", {
    maximumFractionDigits: 2,
  })}`;
}

export default function GroupFareNotice() {
  const router = useRouter();

  const [offers, setOffers] = useState<GroupFareOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadGroupFares() {
      try {
        const response = await fetch(`${API}/public/group-fares`, {
          method: "GET",
          headers: {
            Accept: "application/json",
          },
          signal: controller.signal,
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Unable to load Group Fare offers.");
        }

        const data: ApiResponse = await response.json();

        if (data.success && Array.isArray(data.offers)) {
          setOffers(data.offers);
        } else {
          setOffers([]);
        }
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setError("Group Fare information is temporarily unavailable.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadGroupFares();

    return () => controller.abort();
  }, []);

  function handleBookNow() {
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("token")
        : null;

    const returnPath = "/agent/group-fare";

    if (token) {
      router.push(returnPath);
    } else {
      router.push(
        `/login?returnTo=${encodeURIComponent(returnPath)}`
      );
    }
  }

  return (
    <section
      id="group-fares"
      style={{
        padding: "55px 20px",
        background: "#f5f8fc",
      }}
    >
      <div
        style={{
          maxWidth: "1200px",
          margin: "0 auto",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: "32px" }}>
          <span
            style={{
              color: "#0875c9",
              fontWeight: 700,
              fontSize: "13px",
              letterSpacing: "1px",
            }}
          >
            AIRFLY INTERNATIONAL
          </span>

          <h2
            style={{
              fontSize: "30px",
              fontWeight: 800,
              color: "#102a43",
              margin: "8px 0",
            }}
          >
            Special Group Fare Offers
          </h2>

          <p style={{ color: "#627d98", margin: 0 }}>
            Explore our special group fares and submit your booking request.
          </p>
        </div>

        {loading && (
          <p style={{ textAlign: "center", color: "#627d98" }}>
            Loading Group Fare offers...
          </p>
        )}

        {!loading && error && (
          <p style={{ textAlign: "center", color: "#c0392b" }}>
            {error}
          </p>
        )}

        {!loading && !error && offers.length === 0 && (
          <div
            style={{
              background: "#ffffff",
              padding: "30px 20px",
              borderRadius: "12px",
              textAlign: "center",
              color: "#627d98",
              border: "1px solid #e1e8f0",
            }}
          >
            No Group Fare offers are currently available.
          </div>
        )}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: "20px",
          }}
        >
          {offers.map((offer) => (
            <article
              key={offer.id}
              style={{
                background: "#ffffff",
                border: "1px solid #dce6f0",
                borderRadius: "14px",
                overflow: "hidden",
                boxShadow: "0 4px 15px rgba(16,42,67,0.06)",
              }}
            >
              <div
                style={{
                  background: "#103b66",
                  color: "#ffffff",
                  padding: "18px",
                }}
              >
                <div style={{ fontSize: "12px", opacity: 0.8 }}>
                  GROUP FARE
                </div>

                <h3 style={{ margin: "7px 0 0", fontSize: "21px" }}>
                  {offer.origin || "Origin"} →{" "}
                  {offer.destination || "Destination"}
                </h3>
              </div>

              <div style={{ padding: "18px" }}>
                {offer.notice_text && (
                  <p
                    style={{
                      whiteSpace: "pre-wrap",
                      color: "#334e68",
                      lineHeight: 1.6,
                      marginTop: 0,
                    }}
                  >
                    {offer.notice_text}
                  </p>
                )}

                {offer.dates && offer.dates.length > 0 ? (
                  <div style={{ display: "grid", gap: "12px" }}>
                    {offer.dates.map((date) => (
                      <div
                        key={date.id}
                        style={{
                          border: "1px solid #e1e8f0",
                          borderRadius: "10px",
                          padding: "13px",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            gap: "8px",
                            flexWrap: "wrap",
                          }}
                        >
                          <strong style={{ color: "#102a43" }}>
                            {formatDate(date.departure_date)}
                          </strong>

                          <strong style={{ color: "#0875c9" }}>
                            {formatFare(date.fare, date.currency)}
                          </strong>
                        </div>

                        <p style={{ margin: "9px 0 4px", color: "#334e68" }}>
                          {date.airline_name}
                          {date.flight_number
                            ? ` · ${date.flight_number}`
                            : ""}
                        </p>

                        <div
                          style={{
                            fontSize: "13px",
                            color: "#627d98",
                            lineHeight: 1.8,
                          }}
                        >
                          {date.connection_type && (
                            <div>{date.connection_type}</div>
                          )}

                          {date.flight_type && (
                            <div>Flight: {date.flight_type}</div>
                          )}

                          {date.transit_hours != null ||
                          date.transit_minutes != null ? (
                            <div>
                              Transit: {date.transit_hours || 0}h{" "}
                              {date.transit_minutes || 0}m
                            </div>
                          ) : null}

                          {date.stops != null && (
                            <div>Stops: {date.stops}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    style={{
                      border: "1px solid #e1e8f0",
                      borderRadius: "10px",
                      padding: "13px",
                    }}
                  >
                    <strong style={{ color: "#102a43" }}>
                      {formatDate(offer.departure_date)}
                    </strong>

                    <p style={{ color: "#334e68", marginBottom: "5px" }}>
                      {offer.airline_name || "Airline information"}
                    </p>

                    <strong style={{ color: "#0875c9" }}>
                      {formatFare(offer.fare, offer.currency)}
                    </strong>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleBookNow}
                  style={{
                    display: "block",
                    width: "100%",
                    textAlign: "center",
                    background: "#0875c9",
                    color: "#ffffff",
                    padding: "12px 16px",
                    borderRadius: "8px",
                    fontWeight: 700,
                    border: "none",
                    cursor: "pointer",
                    marginTop: "16px",
                  }}
                >
                  Book Now / Request Booking
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
