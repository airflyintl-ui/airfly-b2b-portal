"use client";

type Airline = {
  id: number;
  name: string;
};

export type Flight = {
  id: number;
  airline_id?: number | string | null;
  airline?: Airline | null;
  flight_no: string;
  from: string;
  to: string;
  departure_time: string;
  arrival_time: string;
  economy_fare: number | string;
  business_fare: number | string;
  available_seats: number;
  status: boolean | number;
};

type Props = {
  loading: boolean;
  flights: Flight[];
  search: string;
  setSearch: (value: string) => void;
  openEditFlight: (item: Flight) => void;
  deleteFlight: (id: number) => void;
};

export default function FlightTable({
  loading,
  flights,
  search,
  setSearch,
  openEditFlight,
  deleteFlight,
}: Props) {
  const filteredFlights = flights.filter((item) => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) return true;

    return (
      String(item.id).includes(keyword) ||
      item.flight_no?.toLowerCase().includes(keyword) ||
      item.from?.toLowerCase().includes(keyword) ||
      item.to?.toLowerCase().includes(keyword) ||
      item.airline?.name?.toLowerCase().includes(keyword)
    );
  });

  function formatDate(value: string) {
    if (!value) return "-";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return value;
    }

    return date.toLocaleString();
  }

  return (
    <div className="card shadow-sm mt-4">
      <div className="card-header bg-white">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
          <h5 className="mb-0">Flight List</h5>

          <input
            type="search"
            className="form-control"
            style={{ maxWidth: "320px" }}
            placeholder="Search flight, airline or route..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="card-body">
        {loading ? (
          <div className="text-center py-4">
            <div
              className="spinner-border text-primary"
              role="status"
            >
              <span className="visually-hidden">Loading...</span>
            </div>
            <p className="text-muted mt-2 mb-0">
              Loading flights...
            </p>
          </div>
        ) : filteredFlights.length === 0 ? (
          <div className="alert alert-info mb-0">
            No flights found.
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-bordered table-hover align-middle">
              <thead className="table-light">
                <tr>
                  <th>ID</th>
                  <th>Airline</th>
                  <th>Flight No</th>
                  <th>Route</th>
                  <th>Departure</th>
                  <th>Arrival</th>
                  <th>Economy</th>
                  <th>Business</th>
                  <th>Seats</th>
                  <th>Status</th>
                  <th style={{ minWidth: "150px" }}>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredFlights.map((item) => {
                  const isActive =
                    item.status === true || item.status === 1;

                  return (
                    <tr key={item.id}>
                      <td>{item.id}</td>

                      <td>
                        {item.airline?.name || "-"}
                      </td>

                      <td className="fw-semibold">
                        {item.flight_no}
                      </td>

                      <td>
                        {item.from} - {item.to}
                      </td>

                      <td>
                        {formatDate(item.departure_time)}
                      </td>

                      <td>
                        {formatDate(item.arrival_time)}
                      </td>

                      <td>
                        {Number(item.economy_fare).toLocaleString()}
                      </td>

                      <td>
                        {Number(item.business_fare).toLocaleString()}
                      </td>

                      <td>{item.available_seats}</td>

                      <td>
                        <span
                          className={`badge ${
                            isActive
                              ? "bg-success"
                              : "bg-secondary"
                          }`}
                        >
                          {isActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td>
                        <div className="d-flex gap-2">
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => openEditFlight(item)}
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            onClick={() => deleteFlight(item.id)}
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
    </div>
  );
}
