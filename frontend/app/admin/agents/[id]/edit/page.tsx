"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import API from "../../../../../services/api";

type Agent = {
  id: number;
  agency_name?: string | null;
  owner_name?: string | null;
  email?: string | null;
  mobile?: string | null;
  phone?: string | null;
  address?: string | null;
  trade_license?: string | null;
  civil_aviation_license_no?: string | null;
  civil_aviation_agency_name?: string | null;
  civil_aviation_expiry_date?: string | null;
  civil_aviation_registry_status?: string | null;
  civil_aviation_verified?: boolean | number | null;
  status?: string | null;
};

type AgentResponse = {
  success?: boolean;
  message?: string;
  agent?: Agent;
};

export default function EditAgentPage() {
  const params = useParams();
  const router = useRouter();
  const id = String(params.id);

  const [agent, setAgent] = useState<Agent | null>(null);
  const [form, setForm] = useState({
    agency_name: "",
    owner_name: "",
    email: "",
    phone: "",
    address: "",
    trade_license: "",
    status: "pending",
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const getToken = () => {
    const token = localStorage.getItem("admin_token");

    if (!token) {
      router.replace("/admin/login");
      return null;
    }

    return token;
  };

  const loadAgent = useCallback(async () => {
    const token = getToken();
    if (!token) return;

    try {
      setLoading(true);
      setError("");

      const response = await fetch(`${API}/agents/${id}`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      const data = (await response.json()) as AgentResponse;

      if (!response.ok || !data.success || !data.agent) {
        setError(data.message || "Unable to load agent information.");
        return;
      }

      const item = data.agent;

      setAgent(item);

      setForm({
        agency_name: item.agency_name || "",
        owner_name: item.owner_name || "",
        email: item.email || "",
        phone: item.mobile || item.phone || "",
        address: item.address || "",
        trade_license: item.trade_license || "",
        status: item.status || "pending",
      });
    } catch (err) {
      console.error("Load agent error:", err);
      setError("Cannot connect to backend.");
    } finally {
      setLoading(false);
    }
  }, [id, router]);

  useEffect(() => {
    void loadAgent();
  }, [loadAgent]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const token = getToken();
    if (!token) return;

    const confirmed = window.confirm(
      "Are you sure you want to save these agent information changes?"
    );

    if (!confirmed) return;

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const response = await fetch(`${API}/agents/${id}`, {
        method: "PUT",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(form),
      });

      const data = (await response.json()) as AgentResponse;

      if (!response.ok || !data.success) {
        setError(data.message || "Unable to update agent.");

        if (response.status === 422 && data.message) {
          setError(data.message);
        }

        return;
      }

      setMessage(data.message || "Agent updated successfully.");

      if (data.agent) {
        setAgent(data.agent);
      }

      await loadAgent();
    } catch (err) {
      console.error("Update agent error:", err);
      setError("Cannot connect to backend.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="container py-5 text-center">
        <div className="spinner-border text-primary" role="status" />
        <p className="mt-3">Loading agent information...</p>
      </div>
    );
  }

  if (!agent && error) {
    return (
      <div className="container py-5">
        <div className="alert alert-danger">{error}</div>
        <button
          className="btn btn-secondary"
          onClick={() => router.push("/admin/agents")}
        >
          Back to Agents
        </button>
      </div>
    );
  }

  return (
    <div className="container-fluid py-4">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
        <div>
          <h2 className="fw-bold mb-1">Edit Agent</h2>
          <p className="text-muted mb-0">
            AIR FLY INTERNATIONAL - Agent ID: {id}
          </p>
        </div>

        <button
          className="btn btn-outline-secondary"
          type="button"
          onClick={() => router.push(`/admin/agents/${id}`)}
        >
          Back to Details
        </button>
      </div>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      {message && (
        <div className="alert alert-success" role="alert">
          {message}
        </div>
      )}

      <div className="card border-0 shadow-sm">
        <div className="card-body p-4">
          <form onSubmit={handleSubmit}>
            <h5 className="fw-bold mb-3">Agency Information</h5>

            <div className="row g-3">
              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Agency Name *
                </label>
                <input
                  className="form-control"
                  name="agency_name"
                  value={form.agency_name}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Owner Name *
                </label>
                <input
                  className="form-control"
                  name="owner_name"
                  value={form.owner_name}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Email *
                </label>
                <input
                  className="form-control"
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Mobile *
                </label>
                <input
                  className="form-control"
                  name="phone"
                  value={form.phone}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="col-12">
                <label className="form-label fw-semibold">
                  Address *
                </label>
                <textarea
                  className="form-control"
                  name="address"
                  rows={3}
                  value={form.address}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Trade License *
                </label>
                <input
                  className="form-control"
                  name="trade_license"
                  value={form.trade_license}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <hr className="my-4" />

            <h5 className="fw-bold mb-3">
              License & Verification Information
            </h5>

            <div className="row g-3">
              <div className="col-md-6">
                <label className="form-label">Civil Aviation License</label>
                <input
                  className="form-control"
                  value={agent.civil_aviation_license_no || ""}
                  disabled
                />
              </div>

              <div className="col-md-6">
                <label className="form-label">Civil Aviation Agency</label>
                <input
                  className="form-control"
                  value={agent.civil_aviation_agency_name || ""}
                  disabled
                />
              </div>

              <div className="col-md-6">
                <label className="form-label">Expiry Date</label>
                <input
                  className="form-control"
                  value={agent.civil_aviation_expiry_date || ""}
                  disabled
                />
              </div>

              <div className="col-md-6">
                <label className="form-label">Registry Status</label>
                <input
                  className="form-control"
                  value={agent.civil_aviation_registry_status || ""}
                  disabled
                />
              </div>

              <div className="col-md-6">
                <label className="form-label">Verification</label>
                <input
                  className="form-control"
                  value={
                    agent.civil_aviation_verified
                      ? "Verified"
                      : "Not Verified"
                  }
                  disabled
                />
              </div>
            </div>

            <hr className="my-4" />

            <h5 className="fw-bold mb-3">Agent Status</h5>

            <div className="col-md-6 mb-4">
              <label className="form-label fw-semibold">
                Account Status
              </label>

              <select
                className="form-select"
                name="status"
                value={form.status}
                onChange={handleChange}
                required
              >
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>

              <small className="text-muted">
                Changing status may affect the agent's ability to log in.
              </small>
            </div>

            <div className="d-flex flex-wrap gap-2">
              <button
                type="submit"
                className="btn btn-primary px-4"
                disabled={saving}
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>

              <button
                type="button"
                className="btn btn-outline-secondary px-4"
                disabled={saving}
                onClick={() => router.push("/admin/agents")}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
