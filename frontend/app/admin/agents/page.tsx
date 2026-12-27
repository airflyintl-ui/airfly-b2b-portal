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
  trade_license?: string | null;
  wallet?: string | number | null;
  status?: string | null;
  civil_aviation_license_no?: string | null;
  civil_aviation_agency_name?: string | null;
  civil_aviation_expiry_date?: string | null;
  civil_aviation_registry_status?: string | null;
  civil_aviation_verified?: boolean;
  civil_aviation_required?: boolean;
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
  const [deleting, setDeleting] = useState<number | null>(null);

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

      if (response.status === 401) {
        localStorage.removeItem("admin_token");
        router.replace("/admin/login");
        return;
      }

      if (response.status === 403) {
        setError("Admin access denied.");
        return;
      }

      if (!response.ok || !data.success) {
        setError(data.message || "Unable to load agents.");
        return;
      }

      setAgents(data.agents || []);
    } catch (err) {
      console.error("LOAD AGENTS ERROR:", err);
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
      `Are you sure you want to change this agency status to ${status}?`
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

      if (response.status === 401) {
        localStorage.removeItem("admin_token");
        router.replace("/admin/login");
        return;
      }

      if (!response.ok || !data.success) {
        alert(data.message || "Unable to update agent status.");
        return;
      }

      await loadAgents();
      alert("Agent status updated successfully.");
    } catch (err) {
      console.error("STATUS UPDATE ERROR:", err);
      alert("Cannot connect to backend.");
    } finally {
      setUpdating(null);
    }
  };

  const deleteAgent = async (agent: Agent) => {
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete ${agent.agency_name || "this agency"}?`
    );

    if (!confirmed) return;

    const token = localStorage.getItem("admin_token");

    if (!token) {
      router.replace("/admin/login");
      return;
    }

    try {
      setDeleting(agent.id);

      const response = await fetch(
        `${API}/admin/agents/${agent.id}`,
        {
          method: "DELETE",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (response.status === 401) {
        localStorage.removeItem("admin_token");
        router.replace("/admin/login");
        return;
      }

      if (!response.ok || !data.success) {
        alert(data.message || "Unable to delete agent.");
        return;
      }

      setAgents((previous) =>
        previous.filter((item) => item.id !== agent.id)
      );

      alert("Agent deleted successfully.");
    } catch (err) {
      console.error("DELETE AGENT ERROR:", err);
      alert("Cannot connect to backend.");
    } finally {
      setDeleting(null);
    }
  };

  const activeCount = agents.filter(
    (agent) => agent.status === "active"
  ).length;

  const pendingCount = agents.filter(
    (agent) => agent.status === "pending"
  ).length;

  const inactiveCount = agents.filter(
    (agent) => agent.status !== "active" && agent.status !== "pending"
  ).length;

  if (loading) {
    return (
      <div className="container py-5 text-center">
        <div className="spinner-border text-primary" />
        <p className="mt-3">Loading Agents...</p>
      </div>
    );
  }

  return (
    <div className="container-fluid py-4">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
        <div>
          <h2 className="fw-bold mb-1">Agent Management</h2>
          <p className="text-muted mb-0">
            AIR FLY INTERNATIONAL - B2B Agencies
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
            onClick={() => router.push("/admin/dashboard")}
          >
            Dashboard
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
              <small className="text-muted">Total Agencies</small>
              <h3 className="fw-bold mb-0">{agents.length}</h3>
            </div>
          </div>
        </div>

        <div className="col-md-3">
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <small className="text-muted">Active Agencies</small>
              <h3 className="fw-bold text-success mb-0">
                {activeCount}
              </h3>
            </div>
          </div>
        </div>

        <div className="col-md-3">
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <small className="text-muted">Pending Agencies</small>
              <h3 className="fw-bold text-warning mb-0">
                {pendingCount}
              </h3>
            </div>
          </div>
        </div>

        <div className="col-md-3">
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <small className="text-muted">Inactive / Rejected</small>
              <h3 className="fw-bold text-danger mb-0">
                {inactiveCount}
              </h3>
            </div>
          </div>
        </div>
      </div>

      <div className="card border-0 shadow-sm">
        <div className="card-body">
          <h5 className="fw-bold mb-3">All Registered Agencies</h5>

          {agents.length === 0 ? (
            <div className="text-center text-muted py-5">
              No agencies found.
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
                    <th>Mobile</th>
                    <th>Wallet</th>
                    <th>Trade License</th>
                    <th>Civil Aviation License</th>
                    <th>CA Status</th>
                    <th>Agency Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {agents.map((agent) => (
                    <tr key={agent.id}>
                      <td>{agent.id}</td>

                      <td className="fw-semibold">
                        {agent.agency_name || "-"}
                      </td>

                      <td>{agent.owner_name || "-"}</td>

                      <td>{agent.email || "-"}</td>

                      <td>{agent.mobile || agent.phone || "-"}</td>

                      <td className="fw-semibold text-success">
                        ৳
                        {Number(agent.wallet || 0).toLocaleString(
                          "en-BD",
                          {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          }
                        )}
                      </td>

                      <td>{agent.trade_license || "-"}</td>

                      <td>
                        {agent.civil_aviation_license_no || "-"}
                      </td>

                      <td>
                        {agent.civil_aviation_verified ? (
                          <span className="badge bg-success">
                            Verified
                          </span>
                        ) : (
                          <span className="badge bg-warning text-dark">
                            Not Verified
                          </span>
                        )}
                      </td>

                      <td>
                        <span
                          className={
                            agent.status === "active"
                              ? "badge bg-success"
                              : agent.status === "pending"
                                ? "badge bg-warning text-dark"
                                : "badge bg-danger"
                          }
                        >
                          {agent.status || "unknown"}
                        </span>
                      </td>

                      <td>
                        <div className="d-flex flex-wrap gap-1">
                          {agent.status !== "active" ? (
                            <button
                              className="btn btn-sm btn-success"
                              disabled={
                                updating === agent.id ||
                                deleting === agent.id
                              }
                              onClick={() =>
                                void changeStatus(agent.id, "active")
                              }
                            >
                              {updating === agent.id
                                ? "Updating..."
                                : "Activate"}
                            </button>
                          ) : (
                            <button
                              className="btn btn-sm btn-warning"
                              disabled={
                                updating === agent.id ||
                                deleting === agent.id
                              }
                              onClick={() =>
                                void changeStatus(agent.id, "inactive")
                              }
                            >
                              {updating === agent.id
                                ? "Updating..."
                                : "Deactivate"}
                            </button>
                          )}

                          <button
                            className="btn btn-sm btn-danger"
                            disabled={
                              deleting === agent.id ||
                              updating === agent.id
                            }
                            onClick={() => void deleteAgent(agent)}
                          >
                            {deleting === agent.id
                              ? "Deleting..."
                              : "Delete"}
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
