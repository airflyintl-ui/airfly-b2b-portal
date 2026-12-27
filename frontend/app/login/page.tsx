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
        alert(`Invalid server response. HTTP Status: ${response.status}`);
        return;
      }

      if (response.ok && data.success && data.token) {
        localStorage.removeItem("admin_token");
        localStorage.setItem("token", data.token);
        localStorage.setItem("agent", JSON.stringify(data.agent || {}));

        alert("Login Successful");

        const returnTo = new URLSearchParams(
          window.location.search
        ).get("returnTo");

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
        alert(data.message || "Your account is not active.");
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
      className="container-fluid d-flex justify-content-center align-items-center"
      style={{
        minHeight: "100vh",
        background: "#f4f6f9",
      }}
    >
      <div
        className="card shadow border-0 p-4"
        style={{
          width: "100%",
          maxWidth: "430px",
          borderRadius: "14px",
        }}
      >
        <div className="text-center mb-4">
          <Image
            src="/images/logo.jpg"
            alt="Air Fly International"
            width={120}
            height={120}
            style={{ objectFit: "contain" }}
            priority
          />

          <h3 className="fw-bold mt-3 mb-1">
            Air Fly International
          </h3>

          <p className="text-muted mb-0">
            B2B Agent Portal Login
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
              Email Address
            </label>

            <input
              type="email"
              className="form-control"
              placeholder="Enter your email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              autoComplete="username"
            />
          </div>

          <div className="mb-4">
            <label className="form-label fw-semibold">
              Password
            </label>

            <input
              type="password"
              className="form-control"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              autoComplete="current-password"
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary w-100 py-2 fw-semibold"
            disabled={loading}
          >
            {loading ? "Please wait..." : "Login"}
          </button>
        </form>

        <div className="text-center mt-4">
          <span className="text-muted">
            Don&apos;t have an account?
          </span>{" "}
          <a href="/register" className="fw-semibold text-decoration-none">
            Register
          </a>
        </div>

        <div className="text-center mt-3">
          <small className="text-muted">
            © Air Fly International
          </small>
        </div>
      </div>
    </div>
  );
}
