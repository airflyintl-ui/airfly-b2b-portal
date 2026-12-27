"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import API from "../../../services/api";

type Settings = {
  exchange_rate: string | number;
  service_charge: string | number;
  civil_aviation_required: boolean;
};

type SettingsResponse = {
  success?: boolean;
  message?: string;
  settings?: Settings;
};

export default function AdminSettingsPage() {
  const router = useRouter();

  const [exchangeRate, setExchangeRate] = useState("");
  const [serviceCharge, setServiceCharge] = useState("");
  const [civilAviationRequired, setCivilAviationRequired] =
    useState(true);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const getToken = () => {
    const token = localStorage.getItem("admin_token");

    if (!token) {
      router.replace("/admin/login");
      return null;
    }

    return token;
  };

  const loadSettings = useCallback(async () => {
    const token = getToken();
    if (!token) return;

    try {
      setLoading(true);
      setError("");

      const response = await fetch(`${API}/admin/settings`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      const data = (await response.json()) as SettingsResponse;

      if (response.status === 401 || response.status === 403) {
        setError(data.message || "Admin authorization failed.");
        return;
      }

      if (!response.ok || !data.success || !data.settings) {
        setError(data.message || "Unable to load settings.");
        return;
      }

      setExchangeRate(String(data.settings.exchange_rate ?? ""));
      setServiceCharge(String(data.settings.service_charge ?? ""));
      setCivilAviationRequired(
        data.settings.civil_aviation_required !== false
      );
    } catch (error) {
      console.error("Load settings error:", error);
      setError("Cannot connect to backend.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const saveSettings = async () => {
    const token = getToken();
    if (!token) return;

    const rate = Number(exchangeRate);
    const charge = Number(serviceCharge);

    if (!exchangeRate.trim() || !Number.isFinite(rate) || rate < 0.0001) {
      alert("Please enter a valid Exchange Rate.");
      return;
    }

    if (
      !serviceCharge.trim() ||
      !Number.isInteger(charge) ||
      charge < 0
    ) {
      alert("Service Charge must be a whole number (0 or greater).");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const response = await fetch(`${API}/admin/settings`, {
        method: "PUT",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          exchange_rate: rate,
          service_charge: charge,
          civil_aviation_required: civilAviationRequired,
        }),
      });

      const data = (await response.json()) as SettingsResponse;

      if (response.status === 401 || response.status === 403) {
        alert(data.message || "Admin authorization failed.");
        return;
      }

      if (!response.ok || !data.success) {
        alert(data.message || "Unable to save settings.");
        return;
      }

      if (data.settings) {
        setExchangeRate(String(data.settings.exchange_rate ?? ""));
        setServiceCharge(String(data.settings.service_charge ?? ""));
        setCivilAviationRequired(
          data.settings.civil_aviation_required !== false
        );
      }

      alert("System settings updated successfully.");
    } catch (error) {
      console.error("Save settings error:", error);
      alert("Cannot connect to backend.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container py-4">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h3 className="fw-bold mb-1">System Settings</h3>
          <p className="text-muted mb-0">
            Manage Air Fly International system configuration.
          </p>
        </div>

        <button
          className="btn btn-outline-secondary"
          onClick={() => router.push("/admin/dashboard")}
          disabled={saving}
        >
          Back to Dashboard
        </button>
      </div>

      {loading ? (
        <div className="text-center py-5">
          Loading system settings...
        </div>
      ) : error ? (
        <div className="alert alert-danger">
          {error}
          <button
            className="btn btn-sm btn-outline-danger ms-3"
            onClick={() => void loadSettings()}
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="card shadow-sm border-0">
          <div className="card-body p-4">
            <h5 className="fw-bold mb-4">
              General Configuration
            </h5>

            {/* EXCHANGE RATE */}
            <div className="mb-4">
              <label className="form-label fw-semibold">
                Exchange Rate
              </label>

              <input
                type="number"
                className="form-control"
                min="0.0001"
                step="any"
                value={exchangeRate}
                onChange={(e) => setExchangeRate(e.target.value)}
                disabled={saving}
              />

              <small className="text-muted">
                Current system currency exchange rate.
              </small>
            </div>

            {/* SERVICE CHARGE */}
            <div className="mb-4">
              <label className="form-label fw-semibold">
                Service Charge (BDT)
              </label>

              <input
                type="number"
                className="form-control"
                min="0"
                step="1"
                value={serviceCharge}
                onChange={(e) => setServiceCharge(e.target.value)}
                disabled={saving}
              />

              <small className="text-muted">
                Current service charge applied by the system.
              </small>
            </div>

            <hr className="my-4" />

            {/* CIVIL AVIATION REQUIREMENT */}
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-3">
              <div>
                <h6 className="fw-bold mb-1">
                  Civil Aviation License Requirement
                </h6>

                <p className="text-muted small mb-0">
                  Control whether agents must provide a Civil Aviation
                  / Travel Agency License Number during registration.
                </p>
              </div>

              <div className="form-check form-switch">
                <input
                  className="form-check-input"
                  type="checkbox"
                  role="switch"
                  id="civilAviationRequired"
                  checked={civilAviationRequired}
                  onChange={(e) =>
                    setCivilAviationRequired(e.target.checked)
                  }
                  disabled={saving}
                  style={{
                    width: "3rem",
                    height: "1.5rem",
                    cursor: "pointer",
                  }}
                />

                <label
                  className="form-check-label fw-semibold ms-2"
                  htmlFor="civilAviationRequired"
                >
                  {civilAviationRequired ? "ON" : "OFF"}
                </label>
              </div>
            </div>

            <div
              className={`alert mt-3 ${
                civilAviationRequired
                  ? "alert-success"
                  : "alert-warning"
              }`}
            >
              {civilAviationRequired
                ? "ON: Civil Aviation License Number will be required for new agent registrations."
                : "OFF: Civil Aviation License Number will be optional for new agent registrations."}
            </div>

            <hr className="my-4" />

            <button
              className="btn btn-primary px-4"
              onClick={saveSettings}
              disabled={saving}
            >
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
