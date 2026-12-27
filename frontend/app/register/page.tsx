"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import API from "../../services/api";

export default function Register() {
  const router = useRouter();

  const [agencyName, setAgencyName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [tradeLicense, setTradeLicense] = useState("");
  const [civilAviationLicenseNo, setCivilAviationLicenseNo] =
    useState("");
  const [civilAviationRequired, setCivilAviationRequired] =
    useState(true);

  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [loading, setLoading] = useState(false);

  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] =
    useState("");

  // LOAD PUBLIC SYSTEM SETTINGS
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const response = await fetch(`${API}/public/settings`, {
          method: "GET",
          headers: {
            Accept: "application/json",
          },
          cache: "no-store",
        });

        const data = await response.json();

        if (response.ok && data.success) {
          setCivilAviationRequired(
            data.settings?.civil_aviation_required !== false
          );
        }
      } catch (error) {
        console.error("PUBLIC SETTINGS ERROR:", error);

        // If settings cannot be loaded, keep requirement ON.
        setCivilAviationRequired(true);
      } finally {
        setSettingsLoaded(true);
      }
    };

    loadSettings();
  }, []);

  const handleRegister = async () => {
    if (!agencyName.trim()) {
      alert("Please enter agency name");
      return;
    }

    if (!ownerName.trim()) {
      alert("Please enter owner name");
      return;
    }

    if (!email.trim()) {
      alert("Please enter email");
      return;
    }

    if (!phone.trim()) {
      alert("Please enter phone number");
      return;
    }

    if (!address.trim()) {
      alert("Please enter agency address");
      return;
    }

    if (!tradeLicense.trim()) {
      alert("Please enter Trade License Number");
      return;
    }

    if (!settingsLoaded) {
      alert("Please wait. Registration settings are loading.");
      return;
    }

    if (
      civilAviationRequired &&
      !civilAviationLicenseNo.trim()
    ) {
      alert("Please enter Civil Aviation License Number");
      return;
    }

    if (!password) {
      alert("Please enter password");
      return;
    }

    if (password.length < 6) {
      alert("Password must be at least 6 characters");
      return;
    }

    if (!passwordConfirmation) {
      alert("Please confirm your password");
      return;
    }

    if (password !== passwordConfirmation) {
      alert("Passwords do not match");
      return;
    }

    setLoading(true);

    try {
      const registerURL = `${API}/register`;

      const response = await fetch(registerURL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          agency_name: agencyName.trim(),
          owner_name: ownerName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          address: address.trim(),
          trade_license: tradeLicense.trim(),

          civil_aviation_license_no:
            civilAviationLicenseNo.trim() || null,

          password: password,
          password_confirmation: passwordConfirmation,
        }),
      });

      const responseText = await response.text();

      let data;

      try {
        data = JSON.parse(responseText);
      } catch (jsonError) {
        console.error("Invalid JSON:", jsonError);

        alert(
          `Laravel API returned an invalid response.\nHTTP Status: ${response.status}`
        );

        return;
      }

      if (response.ok && data.success) {
        alert(
          "Agency Registration Successful!\n\nYour registration is pending Admin approval.\n\nYou can login after your account is approved."
        );

        setAgencyName("");
        setOwnerName("");
        setEmail("");
        setPhone("");
        setAddress("");
        setTradeLicense("");
        setCivilAviationLicenseNo("");
        setPassword("");
        setPasswordConfirmation("");

        router.push("/login");
        return;
      }

      if (data.errors) {
        const errorMessage = Object.keys(data.errors)
          .map((field) => data.errors[field]?.[0] || "")
          .filter(Boolean)
          .join("\n");

        alert(errorMessage || "Registration failed");
        return;
      }

      alert(
        data.message || "Registration failed. Please try again."
      );
    } catch (error) {
      console.error("REGISTER ERROR:", error);

      alert(
        "Cannot connect to Laravel API.\n\nPlease check whether the backend is running."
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
          width: "500px",
          maxWidth: "100%",
          borderRadius: "15px",
        }}
      >
        <div className="card-body p-4">
          {/* HEADER */}
          <div className="text-center mb-4">
            <img
              src="/images/logo.jpg"
              alt="Air Fly International"
              style={{
                width: "120px",
                height: "auto",
                objectFit: "contain",
                marginBottom: "15px",
              }}
            />

            <h3 className="fw-bold mb-1">
              AIR FLY INTERNATIONAL
            </h3>

            <p className="text-muted mb-0">
              New Agent Registration
            </p>
          </div>

          {/* AGENCY NAME */}
          <div className="mb-3">
            <label className="form-label fw-semibold">
              Agency Name *
            </label>
            <input
              type="text"
              className="form-control"
              placeholder="Enter agency name"
              value={agencyName}
              disabled={loading}
              onChange={(e) => setAgencyName(e.target.value)}
            />
          </div>

          {/* OWNER NAME */}
          <div className="mb-3">
            <label className="form-label fw-semibold">
              Owner Name *
            </label>
            <input
              type="text"
              className="form-control"
              placeholder="Enter owner name"
              value={ownerName}
              disabled={loading}
              onChange={(e) => setOwnerName(e.target.value)}
            />
          </div>

          {/* EMAIL */}
          <div className="mb-3">
            <label className="form-label fw-semibold">
              Email *
            </label>
            <input
              type="email"
              className="form-control"
              placeholder="agency@email.com"
              value={email}
              disabled={loading}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          {/* PHONE */}
          <div className="mb-3">
            <label className="form-label fw-semibold">
              Phone *
            </label>
            <input
              type="text"
              className="form-control"
              placeholder="017XXXXXXXX"
              value={phone}
              disabled={loading}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>

          {/* ADDRESS */}
          <div className="mb-3">
            <label className="form-label fw-semibold">
              Agency Address *
            </label>
            <textarea
              className="form-control"
              placeholder="Enter complete agency address"
              rows={3}
              value={address}
              disabled={loading}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>

          {/* TRADE LICENSE */}
          <div className="mb-3">
            <label className="form-label fw-semibold">
              Trade License Number *
            </label>
            <input
              type="text"
              className="form-control"
              placeholder="Enter Trade License Number"
              value={tradeLicense}
              disabled={loading}
              onChange={(e) => setTradeLicense(e.target.value)}
            />
          </div>

          {/* CIVIL AVIATION LICENSE */}
          <div className="mb-3">
            <label className="form-label fw-semibold">
              Civil Aviation / Travel Agency License No.
              {civilAviationRequired ? " *" : " (Optional)"}
            </label>

            <input
              type="text"
              className="form-control"
              placeholder="Enter government license number"
              value={civilAviationLicenseNo}
              disabled={loading}
              onChange={(e) =>
                setCivilAviationLicenseNo(e.target.value)
              }
            />

            <small className="text-muted">
              {civilAviationRequired
                ? "This license number is required for registration."
                : "This license number is optional at present."}
            </small>
          </div>

          {/* PASSWORD */}
          <div className="mb-3">
            <label className="form-label fw-semibold">
              Password *
            </label>
            <input
              type="password"
              className="form-control"
              placeholder="Minimum 6 characters"
              value={password}
              disabled={loading}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {/* CONFIRM PASSWORD */}
          <div className="mb-3">
            <label className="form-label fw-semibold">
              Confirm Password *
            </label>
            <input
              type="password"
              className="form-control"
              placeholder="Confirm password"
              value={passwordConfirmation}
              disabled={loading}
              onChange={(e) =>
                setPasswordConfirmation(e.target.value)
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleRegister();
                }
              }}
            />
          </div>

          {/* REGISTER BUTTON */}
          <button
            type="button"
            className="btn btn-success w-100"
            onClick={handleRegister}
            disabled={loading || !settingsLoaded}
            style={{
              height: "46px",
              fontWeight: "600",
              fontSize: "16px",
            }}
          >
            {loading
              ? "Registering..."
              : !settingsLoaded
                ? "Loading Settings..."
                : "Register Agency"}
          </button>

          {/* LOGIN LINK */}
          <div className="text-center mt-3">
            <span className="text-muted">
              Already have an agency account?
            </span>

            <br />

            <button
              type="button"
              className="btn btn-link fw-semibold p-0 mt-1"
              onClick={() => router.push("/login")}
              disabled={loading}
            >
              Back to Login
            </button>
          </div>

          {/* FOOTER */}
          <p className="text-center mt-4 mb-0 text-muted">
            AIR FLY INTERNATIONAL B2B Portal
          </p>
        </div>
      </div>
    </div>
  );
}
