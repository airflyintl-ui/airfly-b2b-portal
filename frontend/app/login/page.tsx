"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import API from "../../services/api";

type LoginResponse = {
  success?: boolean;
  token?: string;
  agent?: Record<string, unknown>;
  message?: string;
};

export default function Login() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!email.trim()) {
      alert("Please enter your email");
      return;
    }

    if (!password) {
      alert("Please enter your password");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API}/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      const responseText = await response.text();

      let data: LoginResponse;

      try {
        data = JSON.parse(responseText) as LoginResponse;
      } catch {
        alert(
          `Invalid server response.\nHTTP Status: ${response.status}`
        );
        return;
      }

      if (response.ok && data.success && data.token) {
        // Clear previous Admin session.
        localStorage.removeItem("admin_token");

        // Save Agent authentication.
        localStorage.setItem("token", data.token);

        // Save Agent information.
        localStorage.setItem(
          "agent",
          JSON.stringify(data.agent || {})
        );

        alert("Login Successful");

        // Return to Group Fare page when requested.
        const returnTo = new URLSearchParams(
          window.location.search
        ).get("returnTo");

        // Only allow the intended internal destination.
        const redirectPath =
          returnTo === "/agent/group-fare"
            ? "/agent/group-fare"
            : "/dashboard";

        router.replace(redirectPath);
        return;
      }

      if (response.status === 401) {
        alert(data.message || "Invalid email or password");
        return;
      }

      if (response.status === 403) {
        alert(
          data.message || "Your account is not active."
        );
        return;
      }

      alert(data.message || "Login failed.");
    } catch (error) {
      console.error("LOGIN ERROR:", error);

      alert(
        "Cannot connect to Laravel API.\n\nPlease make sure the backend is available."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="d-flex justify-content-center align-items-center"
      style={{
        minHeight: "100vh",
        background: "#f4f7fc",
        padding: "20px",
      }}
    >
      <div
        className="card shadow-lg border-0"
        style={{
          width: "420px",
          maxWidth: "100%",
          borderRadius: "15px",
        }}
      >
        <div className="card-body p-4">
          <div className="text-center mb-4">
            <Image
              src="/images/logo.jpg"
              alt="Air Fly International"
              width={120}
              height={120}
              style={{
                width: "120px",
                height: "auto",
                objectFit: "contain",
                marginBottom: "15px",
              }}
              priority
            />

            <h3 className="fw-bold mb-1">
              AIR FLY INTERNATIONAL
            </h3>

            <p className="text-muted mb-0">
              B2B Agent Portal
            </p>
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void handleLogin();
            }}
          >
            <div className="mb-3">
              <label className="form-label fw-semibold">
                Email
              </label>

              <input
                type="email"
                className="form-control"
                placeholder="Enter Email"
                value={email}
                disabled={loading}
                onChange={(event) =>
                  setEmail(event.target.value)
                }
                autoComplete="username"
                required
              />
            </div>

            <div className="mb-3">
              <label className="form-label fw-semibold">
                Password
              </label>

              <input
                type="password"
                className="form-control"
                placeholder="Enter Password"
                value={password}
                disabled={loading}
                onChange={(event) =>
                  setPassword(event.target.value)
                }
                autoComplete="current-password"
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary w-100"
              disabled={loading}
              style={{
                height: "45px",
                fontWeight: "600",
                fontSize: "16px",
              }}
            >
              {loading ? "Logging in..." : "Login"}
            </button>
          </form>

          <div className="text-center mt-3">
            <span className="text-muted">
              Don&apos;t have an agency account?
            </span>

            <br />

            <button
              type="button"
              className="btn btn-link fw-semibold p-0 mt-1"
              onClick={() => router.push("/register")}
              disabled={loading}
            >
              Register New Agency
            </button>
          </div>

          <p className="text-center mt-4 mb-0 text-muted">
            AIR FLY INTERNATIONAL B2B Portal
          </p>
        </div>
      </div>
    </div>
  );
}
