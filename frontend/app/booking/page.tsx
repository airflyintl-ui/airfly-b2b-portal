"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import API from "@/services/api";

type PassengerType = "Adult" | "Child" | "Infant";

type Passenger = {
  passenger_type: PassengerType;
  first_name: string;
  last_name: string;
  date_of_birth: string;
  gender: string;
  nationality: string;
  passport_number: string;
  passport_expiry: string;
};

type BookingDetails = {
  passengers?: Passenger[];
  contact?: {
    email?: string;
    phone?: string;
  };
  adults?: number;
  children?: number;
  infants?: number;
  journey_type?: string;
  travel_class?: string;
};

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

function emptyPassenger(type: PassengerType): Passenger {
  return {
    passenger_type: type,
    first_name: "",
    last_name: "",
    date_of_birth: "",
    gender: "Male",
    nationality: "Bangladeshi",
    passport_number: "",
    passport_expiry: "",
  };
}

function getPassengerTypes(
  adults: number,
  children: number,
  infants: number
): PassengerType[] {
  return [
    ...Array.from({ length: adults }, () => "Adult" as PassengerType),
    ...Array.from({ length: children }, () => "Child" as PassengerType),
    ...Array.from({ length: infants }, () => "Infant" as PassengerType),
  ];
}

function buildPassengers(
  adults: number,
  children: number,
  infants: number,
  previous: Passenger[]
): Passenger[] {
  const types = getPassengerTypes(adults, children, infants);

  return types.map((type, index) => {
    const existing = previous[index];

    if (existing && existing.passenger_type === type) {
      return existing;
    }

    return emptyPassenger(type);
  });
}

export default function BookingPage() {
  const router = useRouter();

  const [flight, setFlight] = useState<Flight | null>(null);
  const [flightLoaded, setFlightLoaded] = useState(false);

  const [passengers, setPassengers] = useState<Passenger[]>([
    emptyPassenger("Adult"),
  ]);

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

  // LOAD SELECTED FLIGHT AND PASSENGER DETAILS
  useEffect(() => {
    const timer = window.setTimeout(async () => {
      try {
        const token = localStorage.getItem("token");
        const savedFlight = localStorage.getItem("selected_flight");
        const savedBookingDetails = localStorage.getItem("booking_details");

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

        // RESTORE PASSENGER DETAILS FROM FLIGHT SEARCH
        if (savedBookingDetails) {
          const savedDetails: BookingDetails = JSON.parse(
            savedBookingDetails
          );

          const savedPassengers = Array.isArray(savedDetails.passengers)
            ? savedDetails.passengers
            : [];

          const savedAdults = Number(savedDetails.adults ?? 1);
          const savedChildren = Number(savedDetails.children ?? 0);
          const savedInfants = Number(savedDetails.infants ?? 0);

          if (
            savedAdults >= 1 &&
            savedChildren >= 0 &&
            savedInfants >= 0 &&
            savedAdults + savedChildren + savedInfants <= 9
          ) {
            const expectedTypes = getPassengerTypes(
              savedAdults,
              savedChildren,
              savedInfants
            );

            const restoredPassengers = expectedTypes.map((type, index) => {
              const saved = savedPassengers[index];

              if (!saved) {
                return emptyPassenger(type);
              }

              return {
                passenger_type: type,
                first_name: saved.first_name ?? "",
                last_name: saved.last_name ?? "",
                date_of_birth: saved.date_of_birth ?? "",
                gender: saved.gender ?? "Male",
                nationality: saved.nationality ?? "Bangladeshi",
                passport_number: saved.passport_number ?? "",
                passport_expiry: saved.passport_expiry ?? "",
              };
            });

            setAdults(savedAdults);
            setChildren(savedChildren);
            setInfants(savedInfants);
            setPassengers(restoredPassengers);
          }

          setEmail(savedDetails.contact?.email ?? "");
          setPhone(savedDetails.contact?.phone ?? "");

          if (
            savedDetails.journey_type === "One Way" ||
            savedDetails.journey_type === "Round Trip"
          ) {
            setJourneyType(savedDetails.journey_type);
          }

          if (
            savedDetails.travel_class === "Economy" ||
            savedDetails.travel_class === "Business"
          ) {
            setTravelClass(savedDetails.travel_class);
          }
        }

        // VERIFY SELECTED FLIGHT AGAINST ADMIN INVENTORY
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
          localStorage.removeItem("booking_details");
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
            "This flight is not active or has no available seats. Please select another flight."
          );
        }

        setFlight(verifiedFlight);
      } catch (loadError) {
        console.error("Booking page loading error:", loadError);

        localStorage.removeItem("selected_flight");

        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load booking information."
        );
      } finally {
        setFlightLoaded(true);
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, [router]);

  // LOAD WALLET BALANCE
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

  // UPDATE INDIVIDUAL PASSENGER
  const updatePassenger = (
    index: number,
    field: keyof Passenger,
    value: string
  ) => {
    setPassengers((previous) =>
      previous.map((passenger, passengerIndex) =>
        passengerIndex === index
          ? { ...passenger, [field]: value }
          : passenger
      )
    );
  };

  // UPDATE PASSENGER COUNTS AND KEEP DETAILS
  const updatePassengerCounts = (
    nextAdults: number,
    nextChildren: number,
    nextInfants: number
  ) => {
    if (nextAdults < 1) return;

    if (
      nextAdults + nextChildren + nextInfants > 9 ||
      nextChildren < 0 ||
      nextInfants < 0
    ) {
      setError("Maximum 9 passengers are allowed.");
      return;
    }

    if (nextInfants > nextAdults) {
      setError("Infants cannot be more than adults.");
      return;
    }

    setError("");

    setPassengers((previous) =>
      buildPassengers(
        nextAdults,
        nextChildren,
        nextInfants,
        previous
      )
    );

    setAdults(nextAdults);
    setChildren(nextChildren);
    setInfants(nextInfants);
  };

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

  // VALIDATE PASSENGERS
  const validatePassengers = (): string => {
    if (passengers.length !== totalPassengers) {
      return "Passenger details do not match the passenger counts.";
    }

    for (let index = 0; index < passengers.length; index += 1) {
      const passenger = passengers[index];
      const passengerLabel = `${passenger.passenger_type} ${index + 1}`;

      if (!passenger.first_name.trim()) {
        return `${passengerLabel}: First name is required.`;
      }

      if (!passenger.last_name.trim()) {
        return `${passengerLabel}: Last name is required.`;
      }

      if (!passenger.date_of_birth) {
        return `${passengerLabel}: Date of birth is required.`;
      }

      if (!passenger.gender) {
        return `${passengerLabel}: Gender is required.`;
      }

      if (!passenger.nationality.trim()) {
        return `${passengerLabel}: Nationality is required.`;
      }

      if (!passenger.passport_number.trim()) {
        return `${passengerLabel}: Passport number is required.`;
      }

      if (passenger.passport_expiry) {
        const expiryDate = new Date(
          `${passenger.passport_expiry}T00:00:00`
        );

        if (Number.isNaN(expiryDate.getTime())) {
          return `${passengerLabel}: Invalid passport expiry date.`;
        }
      }
    }

    return "";
  };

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

    if (!phone.trim()) {
      setError("Contact phone number is required.");
      return;
    }

    if (!email.trim()) {
      setError("Contact email is required.");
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

    if (totalPassengers > 9 || infants > adults) {
      setError("Passenger count is invalid. Maximum 9 passengers are allowed.");
      return;
    }

    const passengerError = validatePassengers();

    if (passengerError) {
      setError(passengerError);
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

      // ALL PASSENGER DETAILS
      const formattedPassengers = passengers.map((passenger) => ({
        passenger_type: passenger.passenger_type,
        first_name: passenger.first_name.trim(),
        last_name: passenger.last_name.trim(),
        date_of_birth: passenger.date_of_birth,
        gender: passenger.gender,
        nationality: passenger.nationality.trim(),
        passport_number: passenger.passport_number.trim(),
        passport_expiry: passenger.passport_expiry || null,
      }));

      // FIRST PASSENGER FIELDS ARE SENT FOR LEGACY BACKEND COMPATIBILITY
      const firstPassenger = formattedPassengers[0];

      const bookingData = {
        flight_id: Number(currentFlight.id),

        // Legacy fields for the existing BookingController
        passenger_name: `${firstPassenger.first_name} ${firstPassenger.last_name}`.trim(),
        passport: firstPassenger.passport_number,
        nationality: firstPassenger.nationality,
        date_of_birth: firstPassenger.date_of_birth,
        gender: firstPassenger.gender,

        phone: phone.trim(),
        email: email.trim(),

        journey_type: journeyType,
        travel_class: travelClass,

        adults: Number(adults),
        children: Number(children),
        infants: Number(infants),

        // Full passenger list for the updated backend
        passengers: formattedPassengers,

        contact: {
          phone: phone.trim(),
          email: email.trim(),
        },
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
        localStorage.removeItem("booking_details");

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

        {/* PASSENGER AND CONTACT INFORMATION */}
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

              {/* PASSENGER COUNTS */}
              <h6 className="fw-bold mb-3">Passenger Counts</h6>

              <div className="row">
                <div className="col-md-4 mb-3">
                  <label className="form-label">Adults</label>

                  <input
                    type="number"
                    min="1"
                    max="9"
                    className="form-control"
                    value={adults}
                    disabled={loading}
                    onChange={(e) =>
                      updatePassengerCounts(
                        Math.min(9, Math.max(1, Number(e.target.value))),
                        children,
                        infants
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
                    disabled={loading}
                    onChange={(e) =>
                      updatePassengerCounts(
                        adults,
                        Math.min(8, Math.max(0, Number(e.target.value))),
                        infants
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
                    disabled={loading}
                    onChange={(e) =>
                      updatePassengerCounts(
                        adults,
                        children,
                        Math.min(8, Math.max(0, Number(e.target.value)))
                      )
                    }
                  />
                </div>
              </div>

              <hr />

              {/* INDIVIDUAL PASSENGER FORMS */}
              {passengers.map((passenger, index) => (
                <div
                  className="card border mb-4"
                  key={`${passenger.passenger_type}-${index}`}
                >
                  <div className="card-header d-flex justify-content-between align-items-center">
                    <strong>
                      {passenger.passenger_type} Passenger {index + 1}
                    </strong>

                    <span className="badge bg-primary">
                      {passenger.passenger_type}
                    </span>
                  </div>

                  <div className="card-body">
                    <div className="row">
                      <div className="col-md-6 mb-3">
                        <label className="form-label">
                          First Name *
                        </label>

                        <input
                          type="text"
                          className="form-control"
                          placeholder="First name"
                          value={passenger.first_name}
                          disabled={loading}
                          onChange={(e) =>
                            updatePassenger(
                              index,
                              "first_name",
                              e.target.value
                            )
                          }
                        />
                      </div>

                      <div className="col-md-6 mb-3">
                        <label className="form-label">
                          Last Name *
                        </label>

                        <input
                          type="text"
                          className="form-control"
                          placeholder="Last name"
                          value={passenger.last_name}
                          disabled={loading}
                          onChange={(e) =>
                            updatePassenger(
                              index,
                              "last_name",
                              e.target.value
                            )
                          }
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
                          value={passenger.date_of_birth}
                          disabled={loading}
                          onChange={(e) =>
                            updatePassenger(
                              index,
                              "date_of_birth",
                              e.target.value
                            )
                          }
                        />
                      </div>

                      <div className="col-md-4 mb-3">
                        <label className="form-label">
                          Gender *
                        </label>

                        <select
                          className="form-select"
                          value={passenger.gender}
                          disabled={loading}
                          onChange={(e) =>
                            updatePassenger(
                              index,
                              "gender",
                              e.target.value
                            )
                          }
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>

                      <div className="col-md-4 mb-3">
                        <label className="form-label">
                          Nationality *
                        </label>

                        <input
                          type="text"
                          className="form-control"
                          value={passenger.nationality}
                          disabled={loading}
                          onChange={(e) =>
                            updatePassenger(
                              index,
                              "nationality",
                              e.target.value
                            )
                          }
                        />
                      </div>
                    </div>

                    <div className="row">
                      <div className="col-md-6 mb-3">
                        <label className="form-label">
                          Passport Number *
                        </label>

                        <input
                          type="text"
                          className="form-control"
                          placeholder="Passport number"
                          value={passenger.passport_number}
                          disabled={loading}
                          onChange={(e) =>
                            updatePassenger(
                              index,
                              "passport_number",
                              e.target.value
                            )
                          }
                        />
                      </div>

                      <div className="col-md-6 mb-3">
                        <label className="form-label">
                          Passport Expiry
                        </label>

                        <input
                          type="date"
                          className="form-control"
                          value={passenger.passport_expiry}
                          disabled={loading}
                          onChange={(e) =>
                            updatePassenger(
                              index,
                              "passport_expiry",
                              e.target.value
                            )
                          }
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              {/* JOURNEY AND TRAVEL CLASS */}
              <h6 className="fw-bold mb-3">Journey Information</h6>

              <div className="row">
                <div className="col-md-6 mb-3">
                  <label className="form-label">Journey Type</label>

                  <select
                    className="form-select"
                    value={journeyType}
                    disabled={loading}
                    onChange={(e) => setJourneyType(e.target.value)}
                  >
                    <option value="One Way">One Way</option>
                    <option value="Round Trip">Round Trip</option>
                  </select>
                </div>

                <div className="col-md-6 mb-3">
                  <label className="form-label">Travel Class</label>

                  <select
                    className="form-select"
                    value={travelClass}
                    disabled={loading}
                    onChange={(e) => setTravelClass(e.target.value)}
                  >
                    <option value="Economy">Economy</option>
                    <option value="Business">Business</option>
                  </select>
                </div>
              </div>

              <hr />

              {/* CONTACT INFORMATION */}
              <h6 className="fw-bold mb-3">Contact Information</h6>

              <div className="row">
                <div className="col-md-6 mb-3">
                  <label className="form-label">Phone *</label>

                  <input
                    type="tel"
                    className="form-control"
                    placeholder="01700000000"
                    value={phone}
                    disabled={loading}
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
                    disabled={loading}
                    onChange={(e) => setEmail(e.target.value)}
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
