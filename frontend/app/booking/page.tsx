"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import API from "@/services/api";

type Flight = {
  id?: number | string;
  airline?: string;
  flight_no?: string;
  flightNo?: string;
  from?: string;
  to?: string;
  departure_time?: string;
  arrival_time?: string;
  business_fare?: number | string;
  businessFare?: number | string;
  economy_fare?: number | string;
  economyFare?: number | string;
  fare?: number | string;
  available_seats?: number | string;
  status?: boolean | number;
};

type BookingResponse = {
  success: boolean;
  message?: string;
  booking?: {
    id?: number | string;
    pnr?: string | null;
    booking_status?: string;
    payment_status?: string;
  };
  errors?: Record<string, string | string[]>;
};

type ManualFlightsResponse = {
  success?: boolean;
  flights?: Flight[];
  data?: Flight[] | {
    data?: Flight[];
  };
};

function extractManualFlights(data: unknown): Flight[] {
  if (Array.isArray(data)) {
    return data as Flight[];
  }

  if (!data || typeof data !== "object") {
    return [];
  }

  const response = data as ManualFlightsResponse;

  if (Array.isArray(response.flights)) {
    return response.flights;
  }

  if (Array.isArray(response.data)) {
    return response.data;
  }

  if (
    response.data &&
    typeof response.data === "object" &&
    Array.isArray(response.data.data)
  ) {
    return response.data.data;
  }

  return [];
}

export default function BookingPage() {
  const router = useRouter();

  const [flight, setFlight] = useState<Flight | null>(null);
  const [flightLoaded, setFlightLoaded] = useState(false);

  const [passengerName, setPassengerName] = useState("");
  const [passport, setPassport] = useState("");
  const [nationality, setNationality] = useState("Bangladeshi");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState("Male");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  const [journeyType, setJourneyType] = useState("One Way");
  const [travelClass, setTravelClass] = useState("Economy");

  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [infants, setInfants] = useState(0);

  const [loading, setLoading] = useState(false);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [error, setError] = useState("");

  // VERIFY SELECTED FLIGHT AGAINST ADMIN MANUAL INVENTORY
  useEffect(() => {
    const timer = window.setTimeout(async () => {
      try {
        const token = localStorage.getItem("token");
        const savedFlight = localStorage.getItem("selected_flight");

        if (!token) {
          router.push("/login");
          return;
        }

        if (!savedFlight) {
          router.push("/flight-search");
          return;
        }

        const parsedFlight: Flight = JSON.parse(savedFlight);

        if (
          !parsedFlight ||
          typeof parsedFlight !== "object" ||
          !parsedFlight.id ||
          !Number.isInteger(Number(parsedFlight.id))
        ) {
          throw new Error("Invalid flight information.");
        }

        const response = await fetch(`${API}/agent/flights`, {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        });

        if (response.status === 401) {
          localStorage.removeItem("token");
          localStorage.removeItem("selected_flight");
          router.push("/login");
          return;
        }

        const data: unknown = await response.json();

        if (!response.ok) {
          throw new Error("Unable to verify manual flight.");
        }

        const manualFlights = extractManualFlights(data);

        const verifiedFlight = manualFlights.find(
          (item) =>
            Number(item.id) === Number(parsedFlight.id) &&
            (item.status === true || Number(item.status) === 1) &&
            Number(item.available_seats ?? 0) > 0
        );

        if (!verifiedFlight) {
          localStorage.removeItem("selected_flight");

          throw new Error(
            "This flight is not an active Admin Manual Flight or has no available seats. Please select another flight."
          );
        }

        setFlight(verifiedFlight);
      } catch (loadError) {
        console.error("Flight verification error:", loadError);

        localStorage.removeItem("selected_flight");

        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to verify selected flight."
        );
      } finally {
        setFlightLoaded(true);
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, [router]);

  // GET WALLET BALANCE FOR INFORMATION ONLY
  useEffect(() => {
    const loadWallet = async () => {
      const token = localStorage.getItem("token");

      if (!token) return;

      try {
        const response = await fetch(`${API}/wallet/statement`, {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        });

        const data: {
          success?: boolean;
          wallet?: number | string;
        } = await response.json();

        if (response.ok && data.success) {
          setWalletBalance(Number(data.wallet));
        }
      } catch (walletError) {
        console.error("Wallet error:", walletError);
      }
    };

    void loadWallet();
  }, []);

  // CALCULATE FARE
  const getFare = () => {
    if (!flight) return 0;

    if (travelClass === "Business") {
      return Number(
        flight.business_fare ??
          flight.businessFare ??
          flight.fare ??
          0
      );
    }

    return Number(
      flight.economy_fare ??
        flight.economyFare ??
        flight.fare ??
        0
    );
  };

  const fare = getFare();
  const totalPassengers = adults + children + infants;
  const totalAmount = fare * (adults + children);

  // SUBMIT BOOKING REQUEST FOR ADMIN APPROVAL
  const submitBookingRequest = async () => {
    if (loading) return;

    setError("");

    const token = localStorage.getItem("token");

    if (!token) {
      alert("Please login first.");
      router.push("/login");
      return;
    }

    if (!passengerName.trim()) {
      setError("Passenger name is required.");
      return;
    }

    if (!passport.trim()) {
      setError("Passport number is required.");
      return;
    }

    if (!phone.trim()) {
      setError("Phone number is required.");
      return;
    }

    if (!email.trim()) {
      setError("Email is required.");
      return;
    }

    if (!dateOfBirth) {
      setError("Date of birth is required.");
      return;
    }

    if (!flight?.id || !Number.isInteger(Number(flight.id))) {
      setError("Valid Admin Manual Flight information is required.");
      return;
    }

    if (!Number.isFinite(fare) || fare <= 0) {
      setError("Valid flight fare is not available.");
      return;
    }

    if (adults < 1) {
      setError("At least 1 adult passenger is required.");
      return;
    }

    if (
      adults + children + infants > 9 ||
      children < 0 ||
      infants < 0
    ) {
      setError("Maximum 9 passengers are allowed.");
      return;
    }

    if (infants > adults) {
      setError("Infants cannot be more than adults.");
      return;
    }

    setLoading(true);

    try {
      // RECHECK FLIGHT BEFORE SUBMISSION
      const verifyResponse = await fetch(`${API}/agent/flights`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      if (verifyResponse.status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("selected_flight");
        router.push("/login");
        return;
      }

      if (!verifyResponse.ok) {
        throw new Error("Unable to recheck manual flight availability.");
      }

      const verifyData: unknown = await verifyResponse.json();
      const currentFlights = extractManualFlights(verifyData);

      const currentFlight = currentFlights.find(
        (item) =>
          Number(item.id) === Number(flight.id) &&
          (item.status === true || Number(item.status) === 1) &&
          Number(item.available_seats ?? 0) >= adults + children
      );

      if (!currentFlight) {
        throw new Error(
          "This flight is no longer active or does not have enough available seats."
        );
      }

      const bookingData = {
        flight_id: Number(currentFlight.id),
        passenger_name: passengerName.trim(),
        passport: passport.trim(),
        nationality,
        date_of_birth: dateOfBirth,
        gender,
        phone: phone.trim(),
        email: email.trim(),
        journey_type: journeyType,
        travel_class: travelClass,
        adults: Number(adults),
        children: Number(children),
        infants: Number(infants),
      };

      const response = await fetch(`${API}/bookings`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(bookingData),
      });

      const data: BookingResponse = await response.json();

      if (response.status === 401) {
        localStorage.removeItem("token");
        alert("Session expired. Please login again.");
        router.push("/login");
        return;
      }

      if (response.ok && data.success) {
        localStorage.setItem(
          "booking_confirmation",
          JSON.stringify(data)
        );

        localStorage.removeItem("selected_flight");
        router.push("/booking-confirmation");
      } else {
        if (data.errors) {
          const messages = Object.values(data.errors)
            .flat()
            .join("\n");

          setError(messages);
        } else {
          setError(
            data.message || "Booking request failed. Please try again."
          );
        }
      }
    } catch (requestError) {
      console.error("Booking Request API Error:", requestError);

      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to connect to the server. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // LOADING
  if (!flightLoaded) {
    return (
      <div className="container py-5 text-center">
        <div className="spinner-border text-primary" />
        <p className="mt-3">Verifying Admin Manual Flight...</p>
      </div>
    );
  }

  if (!flight) {
    return (
      <div className="container py-5">
        <div className="alert alert-danger">
          {error || "No valid Admin Manual Flight selected."}
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => router.push("/flight-search")}
        >
          Back to Flight Search
        </button>
      </div>
    );
  }

  return (
    <div className="container py-5">
      <div className="alert alert-info">
        <strong>Admin Approval Required</strong>
        <p className="mb-0 mt-1">
          Your booking will remain Pending until an Admin approves it.
          No wallet amount will be deducted when you submit this request.
        </p>
      </div>

      <div className="row g-4">
        {/* FLIGHT INFORMATION */}
        <div className="col-lg-4">
          <div className="card shadow-sm">
            <div className="card-header bg-primary text-white">
              <h5 className="mb-0">Flight Information</h5>
            </div>

            <div className="card-body">
              <h5 className="mb-3">
                {flight.airline || "Airline"}
              </h5>

              <p className="mb-2">
                <strong>Flight:</strong>{" "}
                {flight.flight_no || flight.flightNo || "-"}
              </p>

              <p className="mb-2">
                <strong>Route:</strong>{" "}
                {flight.from || "-"} → {flight.to || "-"}
              </p>

              {flight.departure_time && (
                <p className="mb-2">
                  <strong>Departure:</strong>{" "}
                  {new Date(flight.departure_time).toLocaleString()}
                </p>
              )}

              {flight.arrival_time && (
                <p className="mb-2">
                  <strong>Arrival:</strong>{" "}
                  {new Date(flight.arrival_time).toLocaleString()}
                </p>
              )}

              <hr />

              <p className="mb-2">
                <strong>Travel Class:</strong> {travelClass}
              </p>

              <p className="mb-0">
                <strong>Displayed Fare:</strong>{" "}
                <span className="fw-bold text-success fs-5">
                  ৳ {fare.toLocaleString("en-BD")}
                </span>
              </p>

              <small className="text-muted">
                Final fare will be verified by Admin during approval.
              </small>
            </div>
          </div>

          {/* WALLET */}
          <div className="card shadow-sm mt-4">
            <div className="card-body">
              <h6 className="text-muted">Current Wallet Balance</h6>

              <h3 className="text-success mb-0">
                {walletBalance !== null
                  ? `৳ ${walletBalance.toLocaleString("en-BD")}`
                  : "Not available"}
              </h3>

              <small className="text-muted">
                No wallet deduction at request submission.
              </small>
            </div>
          </div>

          {/* BOOKING SUMMARY */}
          <div className="card shadow-sm mt-4">
            <div className="card-header">Booking Summary</div>

            <div className="card-body">
              <div className="d-flex justify-content-between">
                <span>Adults</span>
                <span>{adults}</span>
              </div>

              <div className="d-flex justify-content-between">
                <span>Children</span>
                <span>{children}</span>
              </div>

              <div className="d-flex justify-content-between">
                <span>Infants</span>
                <span>{infants}</span>
              </div>

              <hr />

              <div className="d-flex justify-content-between">
                <strong>Total Passengers</strong>
                <strong>{totalPassengers}</strong>
              </div>

              <div className="d-flex justify-content-between mt-2">
                <strong>Estimated Amount</strong>
                <strong className="text-success">
                  ৳ {totalAmount.toLocaleString("en-BD")}
                </strong>
              </div>

              <small className="text-muted d-block mt-2">
                Estimated amount only. Admin will verify the final fare
                before approval and wallet deduction.
              </small>
            </div>
          </div>
        </div>

        {/* PASSENGER INFORMATION */}
        <div className="col-lg-8">
          <div className="card shadow-sm">
            <div className="card-header bg-success text-white">
              <h5 className="mb-0">Passenger Information</h5>
            </div>

            <div className="card-body">
              {error && (
                <div className="alert alert-danger">
                  {error}
                </div>
              )}

              <div className="mb-3">
                <label className="form-label">
                  Passenger Name *
                </label>

                <input
                  type="text"
                  className="form-control"
                  placeholder="Enter passenger full name"
                  value={passengerName}
                  onChange={(e) => setPassengerName(e.target.value)}
                />
              </div>

              <div className="row">
                <div className="col-md-6 mb-3">
                  <label className="form-label">
                    Passport No *
                  </label>

                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. BG1234567"
                    value={passport}
                    onChange={(e) => setPassport(e.target.value)}
                  />
                </div>

                <div className="col-md-6 mb-3">
                  <label className="form-label">
                    Nationality
                  </label>

                  <input
                    type="text"
                    className="form-control"
                    value={nationality}
                    onChange={(e) => setNationality(e.target.value)}
                  />
                </div>
              </div>

              <div className="row">
                <div className="col-md-4 mb-3">
                  <label className="form-label">
                    Date of Birth *
                  </label>

                  <input
                    type="date"
                    className="form-control"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">Gender</label>

                  <select
                    className="form-select"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">
                    Journey Type
                  </label>

                  <select
                    className="form-select"
                    value={journeyType}
                    onChange={(e) => setJourneyType(e.target.value)}
                  >
                    <option value="One Way">One Way</option>
                    <option value="Round Trip">Round Trip</option>
                  </select>
                </div>
              </div>

              <div className="row">
                <div className="col-md-6 mb-3">
                  <label className="form-label">Phone *</label>

                  <input
                    type="tel"
                    className="form-control"
                    placeholder="01700000000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>

                <div className="col-md-6 mb-3">
                  <label className="form-label">Email *</label>

                  <input
                    type="email"
                    className="form-control"
                    placeholder="example@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label">Travel Class</label>

                <select
                  className="form-select"
                  value={travelClass}
                  onChange={(e) => setTravelClass(e.target.value)}
                >
                  <option value="Economy">Economy</option>
                  <option value="Business">Business</option>
                </select>
              </div>

              {/* PASSENGERS */}
              <div className="row">
                <div className="col-md-4 mb-3">
                  <label className="form-label">Adults</label>

                  <input
                    type="number"
                    min="1"
                    max="9"
                    className="form-control"
                    value={adults}
                    onChange={(e) =>
                      setAdults(
                        Math.min(9, Math.max(1, Number(e.target.value)))
                      )
                    }
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">Children</label>

                  <input
                    type="number"
                    min="0"
                    max="8"
                    className="form-control"
                    value={children}
                    onChange={(e) =>
                      setChildren(
                        Math.min(8, Math.max(0, Number(e.target.value)))
                      )
                    }
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">Infants</label>

                  <input
                    type="number"
                    min="0"
                    max="8"
                    className="form-control"
                    value={infants}
                    onChange={(e) =>
                      setInfants(
                        Math.min(8, Math.max(0, Number(e.target.value)))
                      )
                    }
                  />
                </div>
              </div>

              <hr />

              <button
                type="button"
                className="btn btn-success btn-lg w-100"
                disabled={loading}
                onClick={submitBookingRequest}
              >
                {loading ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-2" />
                    Submitting Request...
                  </>
                ) : (
                  <>
                    Submit Booking Request — ৳{" "}
                    {totalAmount.toLocaleString("en-BD")}
                  </>
                )}
              </button>

              <p className="text-muted small text-center mt-3 mb-0">
                This is a booking request, not a confirmed ticket.
                Admin approval is required.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
