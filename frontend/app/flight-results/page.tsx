"use client";

import { useMemo, useSyncExternalStore } from "react";

type Flight = {
  airline?: string;
  logo?: string;
  flight_no?: string;
  from?: string;
  to?: string;
  departure?: string;
  arrival?: string;
  duration?: string;
  fare?: number | string;
};

function subscribeToStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getFlightResults(): string | null {
  try {
    return localStorage.getItem("flight_results");
  } catch {
    return null;
  }
}

function getServerSnapshot(): null {
  return null;
}

function parseFlights(data: string | null): Flight[] {
  if (!data) return [];

  try {
    const result: unknown = JSON.parse(data);

    if (
      typeof result === "object" &&
      result !== null &&
      "flights" in result &&
      Array.isArray(result.flights)
    ) {
      return result.flights as Flight[];
    }

    return [];
  } catch {
    return [];
  }
}

export default function FlightResultsPage() {
  const storedData = useSyncExternalStore(
    subscribeToStorage,
    getFlightResults,
    getServerSnapshot
  );

  const flights = useMemo(
    () => parseFlights(storedData),
    [storedData]
  );

  return (
    <div className="container py-5">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
        <div>
          <h2 className="fw-bold mb-1">✈ Flight Search Results</h2>
          <small className="text-muted">
            LetsFG Sandbox - Test Only
          </small>
        </div>
        <span className="badge bg-warning text-dark p-2">
          TEST ONLY
        </span>
      </div>

      <div className="alert alert-warning">
        <strong>Sandbox Notice:</strong> These results are for
        testing only. Booking and ticketing are unavailable.
        Only Active Manual Flights uploaded by AirFly Admin
        can be used for booking requests.
      </div>

      {flights.length === 0 ? (
        <div className="alert alert-secondary">
          No Sandbox Flight Found. Please search again.
        </div>
      ) : (
        flights.map((flight, index) => (
          <div
            className="card shadow-sm border-0 mb-3"
            key={`${flight.flight_no || "flight"}-${index}`}
          >
            <div className="card-body">
              <div className="row align-items-center">
                <div className="col-md-2 text-center">
                  {flight.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={flight.logo}
                      alt={flight.airline || "Airline"}
                      width={70}
                      height={70}
                      style={{ objectFit: "contain" }}
                    />
                  ) : (
                    <div className="fs-2">✈</div>
                  )}

                  <div className="fw-bold mt-2">
                    {flight.airline || "Airline"}
                  </div>
                  <small>{flight.flight_no || "N/A"}</small>
                </div>

                <div className="col-md-3 text-center">
                  <h4>{flight.departure || "--:--"}</h4>
                  <div>{flight.from || "---"}</div>
                </div>

                <div className="col-md-2 text-center">
                  <div>{flight.duration || "N/A"}</div>
                  <hr />
                  <small>Sandbox Result</small>
                </div>

                <div className="col-md-3 text-center">
                  <h4>{flight.arrival || "--:--"}</h4>
                  <div>{flight.to || "---"}</div>
                </div>

                <div className="col-md-2 text-center">
                  <h5 className="text-success fw-bold">
                    ৳ {Number(flight.fare || 0).toLocaleString("en-BD")}
                  </h5>
                  <button
                    type="button"
                    className="btn btn-secondary w-100"
                    disabled
                  >
                    Sandbox Only
                  </button>
                  <small className="text-muted d-block mt-2">
                    Booking unavailable
                  </small>
                </div>
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
