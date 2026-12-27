"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import API from "../../../services/api";

type Agent = {
  id: number;
  agency_name?: string | null;
  owner_name?: string | null;
  email?: string | null;
  mobile?: string | null;
  phone?: string | null;
  wallet?: string | number | null;
  status?: string | null;
  trade_license?: string | null;
  civil_aviation_license_no?: string | null;
  civil_aviation_agency_name?: string | null;
  civil_aviation_expiry_date?: string | null;
  civil_aviation_registry_status?: string | null;
  civil_aviation_verified?: boolean | number | null;
};

type AgentsResponse = {
  success?: boolean;
  message?: string;
  agents?: Agent[];
};

export default function AdminAgentsPage() {
  const router = useRouter();

  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updating, setUpdating] = useState<number | null>(null);

  const loadAgents = useCallback(async () => {
    const token = localStorage.getItem("admin_token");

    if (!token) {
      router.replace("/admin/login");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await fetch(`${API}/admin/agents`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      const data = (await response.json()) as AgentsResponse;

      if (response.status === 401 || response.status === 403) {
        setError("Admin authorization failed. Please login again.");
        return;
      }

      if (!response.ok || !data.success) {
        setError(data.message || "Unable to load agents.");
        return;
      }

      setAgents(data.agents || []);
    } catch (err) {
      console.error(err);
      setError("Cannot connect to backend.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAgents();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadAgents]);

  const changeStatus = async (
    id: number,
    status: "active" | "inactive"
  ) => {
    const token = localStorage.getItem("admin_token");

    if (!token) {
      router.replace("/admin/login");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to ${status === "active" ? "activate" : "deactivate"} this agent?`
    );

    if (!confirmed) return;

    try {
      setUpdating(id);
      setError("");

      const response = await fetch(`${API}/admin/agents/${id}/status`, {
        method: "PATCH",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        setError(data.message || "Unable to update agent status.");
        return;
      }

      await loadAgents();
    } catch (err) {
      console.error(err);
      setError("Cannot connect to backend.");
    } finally {
      setUpdating(null);
    }
  };

  const deleteAgent = async (id: number) => {
    const token = localStorage.getItem("admin_token");

    if (!token) {
      router.replace("/admin/login");
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to permanently delete this agent?"
    );

    if (!confirmed) return;

    try {
      setUpdating(id);
      setError("");

      const response = await fetch(`${API}/admin/agents/${id}`, {
        method: "DELETE",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        setError(data.message || "Unable to delete agent.");
        return;
      }

      setAgents((previous) => previous.filter((agent) => agent.id !== id));
    } catch (err) {
      console.error(err);
      setError("Cannot connect to backend.");
    } finally {
      setUpdating(null);
    }
  };

  const statusBadge = (status?: string | null) => {
    switch (status) {
      case "active":
        return "badge bg-success";
      case "inactive":
        return "badge bg-danger";
      case "pending":
        return "badge bg-warning text-dark";
      case "rejected":
        return "badge bg-secondary";
      default:
        return "badge bg-secondary";
    }
  };

  const formatWallet = (wallet?: string | number | null) =>
    Number(wallet || 0).toLocaleString("en-BD", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  return (
    <div className="container-fluid py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <h2 className="fw-bold mb-1">Agent Management</h2>
          <p className="text-muted mb-0">
            Manage registered travel agencies and license information.
          </p>
        </div>

        <div className="d-flex flex-wrap gap-2">
          <button
            className="btn btn-primary"
            onClick={() => router.push("/admin/agents/create")}
          >
            + Add Agent
          </button>

          <button
            className="btn btn-outline-secondary"
            onClick={() => void loadAgents()}
            disabled={loading}
          >
            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger">
          <strong>Error:</strong> {error}
          <button
            className="btn btn-sm btn-primary ms-3"
            onClick={() => void loadAgents()}
          >
            Retry
          </button>
        </div>
      )}

      <div className="row g-3 mb-4">
        <div className="col-md-3">
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <small className="text-muted">Total Agents</small>
              <h3 className="fw-bold mb-0">{agents.length}</h3>
            </div>
          </div>
        </div>

        <div className="col-md-3">
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <small className="text-muted">Active Agents</small>
              <h3 className="fw-bold text-success mb-0">
                {agents.filter((agent) => agent.status === "active").length}
              </h3>
            </div>
          </div>
        </div>

        <div className="col-md-3">
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <small className="text-muted">Inactive Agents</small>
              <h3 className="fw-bold text-danger mb-0">
                {agents.filter((agent) => agent.status === "inactive").length}
              </h3>
            </div>
          </div>
        </div>

        <div className="col-md-3">
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <small className="text-muted">Pending Agents</small>
              <h3 className="fw-bold text-warning mb-0">
                {agents.filter((agent) => agent.status === "pending").length}
              </h3>
            </div>
          </div>
        </div>
      </div>

      <div className="card border-0 shadow-sm">
        <div className="card-body">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="fw-bold mb-0">All Agents</h5>
            <span className="badge bg-primary">Total: {agents.length}</span>
          </div>

          {loading ? (
            <div className="text-center py-5 text-muted">
              Loading agents...
            </div>
          ) : agents.length === 0 ? (
            <div className="text-center py-5 text-muted">
              No agents found.
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle">
                <thead className="table-light">
                  <tr>
                    <th>ID</th>
                    <th>Agency</th>
                    <th>Owner</th>
                    <th>Email</th>
                    <th>Phone</th>
                    <th>Wallet</th>
                    <th>Civil Aviation License</th>
                    <th>License Status</th>
                    <th>Agent Status</th>
                    <th>Action</th>
                  </tr>
                </thead>

                <tbody>
                  {agents.map((agent) => (
                    <tr key={agent.id}>
                      <td>{agent.id}</td>

                      <td>
                        <div className="fw-semibold">
                          {agent.agency_name || "-"}
                        </div>
                      </td>

                      <td>{agent.owner_name || "-"}</td>
                      <td>{agent.email || "-"}</td>
                      <td>{agent.mobile || agent.phone || "-"}</td>

                      <td className="fw-semibold text-success">
                        ৳ {formatWallet(agent.wallet)}
                      </td>

                      <td>
                        <div className="fw-semibold">
                          {agent.civil_aviation_license_no || "-"}
                        </div>
                        {agent.civil_aviation_agency_name && (
                          <small className="text-muted">
                            {agent.civil_aviation_agency_name}
                          </small>
                        )}
                      </td>

                      <td>
                        {agent.civil_aviation_verified ? (
                          <span className="badge bg-success">Verified</span>
                        ) : (
                          <span className="badge bg-warning text-dark">
                            {agent.civil_aviation_registry_status || "Not verified"}
                          </span>
                        )}
                      </td>

                      <td>
                        <span className={statusBadge(agent.status)}>
                          {agent.status || "unknown"}
                        </span>
                      </td>

                      <td>
                        <div className="d-flex flex-wrap gap-1">
                          <button
                            className={`btn btn-sm ${
                              agent.status === "active"
                                ? "btn-outline-danger"
                                : "btn-outline-success"
                            }`}
                            disabled={updating === agent.id}
                            onClick={() =>
                              void changeStatus(
                                agent.id,
                                agent.status === "active" ? "inactive" : "active"
                              )
                            }
                          >
                            {updating === agent.id
                              ? "Please wait..."
                              : agent.status === "active"
                                ? "Deactivate"
                                : "Activate"}
                          </button>

                          <button
                            className="btn btn-sm btn-outline-danger"
                            disabled={updating === agent.id}
                            onClick={() => void deleteAgent(agent.id)}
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
