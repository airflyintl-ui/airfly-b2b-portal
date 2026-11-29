"use client";

type AirlineOption = {
  id: number | string;
  name: string;
};

type Props = {
  show: boolean;
  airlines: AirlineOption[];
  onClose: () => void;
  onUpdate: () => void;

  airlineId: string;
  setAirlineId: (v: string) => void;

  flightNo: string;
  setFlightNo: (v: string) => void;

  from: string;
  setFrom: (v: string) => void;

  to: string;
  setTo: (v: string) => void;

  departureTime: string;
  setDepartureTime: (v: string) => void;

  arrivalTime: string;
  setArrivalTime: (v: string) => void;

  economyFare: string;
  setEconomyFare: (v: string) => void;

  businessFare: string;
  setBusinessFare: (v: string) => void;

  availableSeats: string;
  setAvailableSeats: (v: string) => void;

  status: string;
  setStatus: (v: string) => void;

  updating: boolean;
};

export default function EditFlightModal({
  show,
  airlines,
  onClose,
  onUpdate,
  airlineId,
  setAirlineId,
  flightNo,
  setFlightNo,
  from,
  setFrom,
  to,
  setTo,
  departureTime,
  setDepartureTime,
  arrivalTime,
  setArrivalTime,
  economyFare,
  setEconomyFare,
  businessFare,
  setBusinessFare,
  availableSeats,
  setAvailableSeats,
  status,
  setStatus,
  updating,
}: Props) {
  if (!show) return null;

  return (
    <div
      className="modal fade show"
      style={{
        display: "block",
        background: "rgba(0,0,0,.5)",
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-flight-title"
    >
      <div className="modal-dialog modal-lg">
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title" id="edit-flight-title">
              Edit Flight
            </h5>

            <button
              type="button"
              className="btn-close"
              onClick={onClose}
              aria-label="Close"
              disabled={updating}
            />
          </div>

          <div className="modal-body">
            <div className="row">
              <div className="col-md-6 mb-3">
                <label className="form-label">Airline</label>
                <select
                  className="form-select"
                  value={airlineId}
                  onChange={(e) => setAirlineId(e.target.value)}
                  required
                >
                  <option value="">Select Airline</option>
                  {airlines.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-md-6 mb-3">
                <label className="form-label">Flight No</label>
                <input
                  className="form-control"
                  value={flightNo}
                  onChange={(e) => setFlightNo(e.target.value)}
                  required
                />
              </div>

              <div className="col-md-6 mb-3">
                <label className="form-label">From</label>
                <input
                  className="form-control"
                  value={from}
                  onChange={(e) => setFrom(e.target.value.toUpperCase())}
                  maxLength={3}
                  required
                />
              </div>

              <div className="col-md-6 mb-3">
                <label className="form-label">To</label>
                <input
                  className="form-control"
                  value={to}
                  onChange={(e) => setTo(e.target.value.toUpperCase())}
                  maxLength={3}
                  required
                />
              </div>

              <div className="col-md-6 mb-3">
                <label className="form-label">Departure</label>
                <input
                  type="datetime-local"
                  className="form-control"
                  value={departureTime}
                  onChange={(e) => setDepartureTime(e.target.value)}
                  required
                />
              </div>

              <div className="col-md-6 mb-3">
                <label className="form-label">Arrival</label>
                <input
                  type="datetime-local"
                  className="form-control"
                  value={arrivalTime}
                  onChange={(e) => setArrivalTime(e.target.value)}
                  required
                />
              </div>

              <div className="col-md-4 mb-3">
                <label className="form-label">Economy Fare</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="form-control"
                  value={economyFare}
                  onChange={(e) => setEconomyFare(e.target.value)}
                  required
                />
              </div>

              <div className="col-md-4 mb-3">
                <label className="form-label">Business Fare</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="form-control"
                  value={businessFare}
                  onChange={(e) => setBusinessFare(e.target.value)}
                  required
                />
              </div>

              <div className="col-md-4 mb-3">
                <label className="form-label">Available Seats</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  className="form-control"
                  value={availableSeats}
                  onChange={(e) => setAvailableSeats(e.target.value)}
                  required
                />
              </div>

              <div className="col-md-6 mb-3">
                <label className="form-label">Flight Status</label>
                <select
                  className="form-select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  required
                >
                  <option value="1">Active</option>
                  <option value="0">Inactive</option>
                </select>

                <small className="text-muted">
                  Inactive flights will not be available for agent booking.
                </small>
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={updating}
            >
              Close
            </button>

            <button
              type="button"
              className="btn btn-success"
              onClick={onUpdate}
              disabled={updating}
            >
              {updating ? "Updating..." : "Update Flight"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
