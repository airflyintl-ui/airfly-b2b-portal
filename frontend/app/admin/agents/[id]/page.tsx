"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import API from "../../../../services/api";

type Agent = {
  id: number;
  agency_name?: string | null;
  owner_name?: string | null;
  email?: string | null;
  mobile?: string | null;
  phone?: string | null;
  address?: string | null;
  wallet?: string | number | null;
  status?: string | null;
  trade_license?: string | null;
  civil_aviation_license_no?: string | null;
  civil_aviation_agency_name?: string | null;
  civil_aviation_expiry_date?: string | null;
  civil_aviation_registry_status?: string | null;
  civil_aviation_verified?: boolean | number | null;
  created_at?: string | null;
};

type Transaction = {
  id: number;
  type?: string;
  amount?: string | number;
  balance_after?: string | number;
  reference?: string | null;
  remarks?: string | null;
  created_at?: string | null;
};

type Props = {
  success?: boolean;
  message?: string;
  agent?: Agent;
};

type WalletResponse = {
  success?: boolean;
  message?: string;
  transactions?: {
    data?: Transaction[];
    current_page?: number;
    last_page?: number;
    total?: number;
  } | Transaction[];
};

export default function AgentDetailsPage() {
  const router = useRouter();
  const params = useParams();
  const id = String(params.id);

  const [agent, setAgent] = useState<Agent | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [walletLoading, setWalletLoading] = useState(true);
  const [error, setError] = useState("");
  const [walletError, setWalletError] = useState("");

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
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      const data = (await response.json()) as Props;

      if (response.status === 401 || response.status === 403) {
        setError(data.message || "Admin authorization failed.");
        return;
      }

      if (!response.ok || !data.success || !data.agent) {
        setError(data.message || "Unable to load agent details.");
        return;
      }

      setAgent(data.agent);
    } catch (err) {
      console.error("Agent details error:", err);
      setError("Cannot connect to backend.");
    } finally {
      setLoading(false);
    }
  }, [id, router]);

  const loadWalletHistory = useCallback(async () => {
    const token = getToken();
    if (!token) return;

    try {
      setWalletLoading(true);
      setWalletError("");

      const response = await fetch(
        `${API}/admin/agents/${id}/wallet-transactions`,
        {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        }
      );

      const data = (await response.json()) as WalletResponse;

      if (!response.ok || !data.success) {
        setWalletError(data.message || "Unable to load wallet history.");
        return;
      }

      const result = data.transactions;

      setTransactions(
        Array.isArray(result) ? result : result?.data || []
      );
    } catch (err) {
      console.error("Wallet history error:", err);
      setWalletError("Cannot load wallet transaction history.");
    } finally {
      setWalletLoading(false);
    }
  }, [id, router]);

  useEffect(() => {
    if (!id || id === "undefined") return;

    void loadAgent();
    void loadWalletHistory();
  }, [id, loadAgent, loadWalletHistory]);

  const money = (value?: string | number | null) =>
    `৳${Number(value || 0).toLocaleString("en-BD", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const date = (value?: string | null) => {
    if (!value) return "-";

    const parsed = new Date(value);

    return Number.isNaN(parsed.getTime())
      ? value
      : parsed.toLocaleString("en-BD");
  };

  const statusClass = (status?: string | null) => {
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
        <div className="spinner-border text-primary" />
        <p className="mt-3">Loading agent details...</p>
      </div>
    );
  }

  if (error || !agent) {
    return (
      <div className="container-fluid py-4">
        <button
          className="btn btn-outline-secondary mb-3"
          onClick={() => router.push("/admin/agents")}
        >
          Back to Agents
        </button>

        <div className="alert alert-danger">
          {error || "Agent not found."}
        </div>
      </div>
    );
  }

  return (
    <div className="container-fluid py-4">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
        <div>
          <h2 className="fw-bold mb-1">Agent Details</h2>
          <p className="text-muted mb-0">
            AIR FLY INTERNATIONAL - Agent ID: {agent.id}
          </p>
        </div>

        <div className="d-flex gap-2">
          <button
            className="btn btn-outline-secondary"
            onClick={() => router.push("/admin/agents")}
          >
            Back to Agents
          </button>

          <button
            className="btn btn-outline-primary"
            onClick={() => {
              void loadAgent();
              void loadWalletHistory();
            }}
          >
            Refresh
          </button>
        </div>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <div className="card border-0 shadow-sm h-100">
            <div className="card-body">
              <small className="text-muted">Agent ID</small>
              <h4 className="fw-bold">{agent.id}</h4>
              <span className={statusClass(agent.status)}>
                {agent.status || "Unknown"}
              </span>
            </div>
          </div>
        </div>

        <div className="col-md-4">
          <div className="card border-0 shadow-sm h-100">
            <div className="card-body">
              <small className="text-muted">Wallet Balance</small>
              <h3 className="fw-bold text-success">
                {money(agent.wallet)}
              </h3>
            </div>
          </div>
        </div>

        <div className="col-md-4">
          <div className="card border-0 shadow-sm h-100">
            <div className="card-body">
              <small className="text-muted">Registered Date</small>
              <h6 className="fw-bold mt-2">
                {date(agent.created_at)}
              </h6>
            </div>
          </div>
        </div>
      </div>

      <div className="card border-0 shadow-sm mb-4">
        <div className="card-body">
          <h5 className="fw-bold mb-4">Agency Information</h5>

          <div className="row g-3">
            <div className="col-md-6">
              <small className="text-muted">Agency Name</small>
              <p className="fw-semibold">
                {agent.agency_name || "-"}
              </p>
            </div>

            <div className="col-md-6">
              <small className="text-muted">Owner Name</small>
              <p className="fw-semibold">
                {agent.owner_name || "-"}
              </p>
            </div>

            <div className="col-md-6">
              <small className="text-muted">Email</small>
              <p className="fw-semibold">{agent.email || "-"}</p>
            </div>

            <div className="col-md-6">
              <small className="text-muted">Mobile</small>
              <p className="fw-semibold">
                {agent.mobile || agent.phone || "-"}
              </p>
            </div>

            <div className="col-12">
              <small className="text-muted">Address</small>
              <p className="fw-semibold">
                {agent.address || "-"}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="card border-0 shadow-sm mb-4">
        <div className="card-body">
          <h5 className="fw-bold mb-4">
            License & Verification Information
          </h5>

          <div className="row g-3">
            <div className="col-md-6">
              <small className="text-muted">Trade License</small>
              <p className="fw-semibold">
                {agent.trade_license || "Not provided"}
              </p>
            </div>

            <div className="col-md-6">
              <small className="text-muted">
                Civil Aviation License Number
              </small>
              <p className="fw-semibold">
                {agent.civil_aviation_license_no || "Not provided"}
              </p>
            </div>

            <div className="col-md-6">
              <small className="text-muted">
                Civil Aviation Agency Name
              </small>
              <p className="fw-semibold">
                {agent.civil_aviation_agency_name || "-"}
              </p>
            </div>

            <div className="col-md-6">
              <small className="text-muted">Expiry Date</small>
              <p className="fw-semibold">
                {agent.civil_aviation_expiry_date || "-"}
              </p>
            </div>

            <div className="col-md-6">
              <small className="text-muted">Verification</small>
              <p>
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
              </p>
            </div>

            <div className="col-md-6">
              <small className="text-muted">Registry Status</small>
              <p className="fw-semibold">
                {agent.civil_aviation_registry_status || "-"}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="card border-0 shadow-sm">
        <div className="card-body">
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
            <h5 className="fw-bold mb-0">
              Wallet Transaction History
            </h5>
            <span className="badge bg-primary">
              Latest 30 Transactions
            </span>
          </div>

          {walletLoading ? (
            <div className="text-center py-4">
              <div className="spinner-border spinner-border-sm text-primary" />
              <p className="mt-2 mb-0">Loading transactions...</p>
            </div>
          ) : walletError ? (
            <div className="alert alert-warning">
              {walletError}
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle">
                <thead className="table-light">
                  <tr>
                    <th>ID</th>
                    <th>Date</th>
                    <th>Type</th>
                    <th>Amount</th>
                    <th>Balance After</th>
                    <th>Reference</th>
                    <th>Remarks</th>
                  </tr>
                </thead>

                <tbody>
                  {transactions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4">
                        No wallet transactions found.
                      </td>
                    </tr>
                  ) : (
                    transactions.map((transaction) => (
                      <tr key={transaction.id}>
                        <td>{transaction.id}</td>

                        <td>{date(transaction.created_at)}</td>

                        <td>
                          <span
                            className={
                              transaction.type?.toLowerCase() === "credit"
                                ? "badge bg-success"
                                : "badge bg-danger"
                            }
                          >
                            {transaction.type || "-"}
                          </span>
                        </td>

                        <td className="fw-semibold">
                          {money(transaction.amount)}
                        </td>

                        <td className="fw-semibold text-success">
                          {money(transaction.balance_after)}
                        </td>

                        <td>{transaction.reference || "-"}</td>

                        <td>{transaction.remarks || "-"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
