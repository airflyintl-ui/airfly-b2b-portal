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
  data?: Agent[];
};

export default function AdminAgentsPage() {
  const router = useRouter();

  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updating, setUpdating] = useState<number | null>(null);

  const getToken = () => {
    const token = localStorage.getItem("admin_token");

    if (!token) {
      router.replace("/admin/login");
      return null;
    }

    return token;
  };

  const loadAgents = useCallback(async () => {
    const token = getToken();
    if (!token) return;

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
        setError(data.message || "Admin authorization failed.");
        return;
      }

      if (!response.ok || !data.success) {
        setError(data.message || "Unable to load agents.");
        return;
      }

      setAgents(data.agents || data.data || []);
    } catch (error) {
      console.error("Load agents error:", error);
      setError("Cannot connect to backend.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadAgents();
  }, [loadAgents]);

  const changeStatus = async (
    id: number,
    status: "active" | "inactive"
  ) => {
    const token = getToken();
    if (!token) return;

    const confirmed = window.confirm(
      `Are you sure you want to ${status === "active" ? "activate" : "deactivate"} this agent?`
    );

    if (!confirmed) return;

    try {
      setUpdating(id);

      const response = await fetch(
        `${API}/admin/agents/${id}/status`,
        {
          method: "PATCH",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        alert(data.message || "Unable to update agent status.");
        return;
      }

      alert("Agent status updated successfully.");
      await loadAgents();
    } catch (error) {
      console.error("Status update error:", error);
      alert("Cannot connect to backend.");
    } finally {
      setUpdating(null);
    }
  };

  const deleteAgent = async (id: number) => {
    const token = getToken();
    if (!token) return;

    const confirmed = window.confirm(
      "Are you sure you want to permanently delete this agent?"
    );

    if (!confirmed) return;

    try {
      setUpdating(id);

      const response = await fetch(`${API}/admin/agents/${id}`, {
        method: "DELETE",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        alert(data.message || "Unable to delete agent.");
        return;
      }

      alert("Agent deleted successfully.");
      await loadAgents();
    } catch (error) {
      console.error("Delete agent error:", error);
      alert("Cannot connect to backend.");
    } finally {
      setUpdating(null);
    }
  };

  const statusBadge = (status?: string | null) => {
    switch (status) {
      case "active":
      case "approved":
        return "badge bg-success";
      case "inactive":
      case "rejected":
        return "badge bg-danger";
      case "pending":
        return "badge bg-warning text-dark";
      default:
        return "badge bg-secondary";
    }
  };

  if (loading) {
    return (
      <div className="container-fluid py-5 text-center">
        <div className="spinner-border text-primary" role="status" />
        <p className="mt-3">Loading agents...</p>
      </div>
    );
  }

 const activeCount = agents.filter(
  (agent) =>
    agent.status === "active" ||
    agent.status === "approved"
).length;

  const inactiveCount = agents.filter(
    (agent) => agent.status === "inactive"
  ).length;

  const pendingCount = agents.filter(
    (agent) => agent.status === "pending"
  ).length;

  return (
    <div className="container-fluid py-4">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
        <div>
          <h2 className="fw-bold mb-1">Agent Management</h2>
          <p className="text-muted mb-0">
            AIR FLY INTERNATIONAL - B2B Agents
          </p>
        </div>

        <div className="d-flex gap-2">
          <button
            className="btn btn-outline-secondary"
            onClick={() => router.push("/admin/dashboard")}
          >
            Dashboard
          </button>

          <button
            className="btn btn-primary"
            onClick={() => router.push("/admin/agents/create")}
          >
            + Add Agent
          </button>

          <button
            className="btn btn-outline-primary"
            onClick={() => void loadAgents()}
          >
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger">
          {error}
          <button
            className="btn btn-sm btn-outline-danger ms-3"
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
                {activeCount}
              </h3>
            </div>
          </div>
        </div>

        <div className="col-md-3">
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <small className="text-muted">Inactive Agents</small>
              <h3 className="fw-bold text-danger mb-0">
                {inactiveCount}
              </h3>
            </div>
          </div>
        </div>

        <div className="col-md-3">
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <small className="text-muted">Pending Agents</small>
              <h3 className="fw-bold text-warning mb-0">
                {pendingCount}
              </h3>
            </div>
          </div>
        </div>
      </div>

      <div className="card border-0 shadow-sm">
        <div className="card-body">
          <h5 className="fw-bold mb-3">All Registered Agents</h5>

          <div className="table-responsive">
            <table className="table table-hover align-middle">
              <thead className="table-light">
                <tr>
                  <th>ID</th>
                  <th>Agency</th>
                  <th>Owner</th>
                  <th>Email</th>
                  <th>Mobile</th>
                  <th>Wallet</th>
                  <th>Civil Aviation License</th>
                  <th>Verification</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {agents.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="text-center py-5">
                      No agents found.
                    </td>
                  </tr>
                ) : (
                  agents.map((agent) => (
                    <tr key={agent.id}>
                      <td>{agent.id}</td>

                      <td>{agent.agency_name || "-"}</td>

                      <td>{agent.owner_name || "-"}</td>

                      <td>{agent.email || "-"}</td>

                      <td>{agent.mobile || agent.phone || "-"}</td>

                      <td className="fw-semibold text-success">
                        ৳{Number(agent.wallet || 0).toLocaleString("en-BD", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>

                      <td>
                        <div>
                          {agent.civil_aviation_license_no || "Not provided"}
                        </div>
                        {agent.civil_aviation_expiry_date && (
                          <small className="text-muted">
                            Expiry: {agent.civil_aviation_expiry_date}
                          </small>
                        )}
                      </td>

                      <td>
                        <span
                          className={
                            agent.civil_aviation_verified
                              ? "badge bg-success"
                              : "badge bg-warning text-dark"
                          }
                        >
                          {agent.civil_aviation_verified
                            ? "Verified"
                            : "Not Verified"}
                        </span>
                        <div>
                          <small className="text-muted">
                            {agent.civil_aviation_registry_status || "-"}
                          </small>
                        </div>
                      </td>

                      <td>
                        <span className={statusBadge(agent.status)}>
                          {agent.status || "Unknown"}
                        </span>
                      </td>

                      <td>
                        <div className="d-flex flex-wrap gap-1">
                          <button
                            className="btn btn-sm btn-outline-primary"
                            onClick={() =>
                              router.push(`/admin/agents/${agent.id}`)
                            }
                          >
                            View
                          </button>

                          <button
                            className="btn btn-sm btn-outline-warning"
                            onClick={() =>
                              router.push(`/admin/agents/${agent.id}/edit`)
                            }
                          >
                            Edit
                          </button>

                          {agent.status === "active" ? (
                            <button
                              className="btn btn-sm btn-outline-danger"
                              disabled={updating === agent.id}
                              onClick={() =>
                                void changeStatus(agent.id, "inactive")
                              }
                            >
                              Deactivate
                            </button>
                          ) : (
                            <button
                              className="btn btn-sm btn-outline-success"
                              disabled={updating === agent.id}
                              onClick={() =>
                                void changeStatus(agent.id, "active")
                              }
                            >
                              Activate
                            </button>
                          )}

                          <button
                            className="btn btn-sm btn-danger"
                            disabled={updating === agent.id}
                            onClick={() => void deleteAgent(agent.id)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
