"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import API from "@/services/api";

type GroupFareOffer = {
  id: number;
  notice_text?: string | null;
};

type ApiResponse = {
  success: boolean;
  offers: GroupFareOffer[];
};

export default function GroupFareNotice() {
  const router = useRouter();

  const [offers, setOffers] = useState<GroupFareOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadGroupFares() {
      try {
        const response = await fetch(`${API}/public/group-fares`, {
          method: "GET",
          headers: {
            Accept: "application/json",
          },
          signal: controller.signal,
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Unable to load Group Fare offers.");
        }

        const data: ApiResponse = await response.json();

        if (data.success && Array.isArray(data.offers)) {
          setOffers(data.offers);
        } else {
          setOffers([]);
        }
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setError("Group Fare information is temporarily unavailable.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadGroupFares();

    return () => controller.abort();
  }, []);

  function handleBookNow() {
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("token")
        : null;

    const returnPath = "/agent/group-fare";

    if (token) {
      router.push(returnPath);
    } else {
      router.push(
        `/login?returnTo=${encodeURIComponent(returnPath)}`
      );
    }
  }

  return (
    <section
      id="group-fares"
      style={{
        padding: "55px 20px",
        background: "#f5f8fc",
      }}
    >
      <div
        style={{
          maxWidth: "1000px",
          margin: "0 auto",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: "32px" }}>
          <span
            style={{
              color: "#0875c9",
              fontWeight: 700,
              fontSize: "13px",
              letterSpacing: "1px",
            }}
          >
            AIRFLY INTERNATIONAL
          </span>

          <h2
            style={{
              fontSize: "30px",
              fontWeight: 800,
              color: "#102a43",
              margin: "8px 0",
            }}
          >
            Special Group Fare Offers
          </h2>

          <p style={{ color: "#627d98", margin: 0 }}>
            Check our latest Group Fare notices and submit your booking request.
          </p>
        </div>

        {loading && (
          <p style={{ textAlign: "center", color: "#627d98" }}>
            Loading Group Fare offers...
          </p>
        )}

        {!loading && error && (
          <p style={{ textAlign: "center", color: "#c0392b" }}>
            {error}
          </p>
        )}

        {!loading && !error && offers.length === 0 && (
          <div
            style={{
              background: "#ffffff",
              padding: "30px 20px",
              borderRadius: "12px",
              textAlign: "center",
              color: "#627d98",
              border: "1px solid #e1e8f0",
            }}
          >
            No Group Fare offers are currently available.
          </div>
        )}

        {!loading && !error && offers.length > 0 && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
              gap: "20px",
            }}
          >
            {offers.map((offer) => (
              <article
                key={offer.id}
                style={{
                  background: "#ffffff",
                  border: "1px solid #dce6f0",
                  borderRadius: "14px",
                  padding: "20px",
                  boxShadow: "0 4px 15px rgba(16,42,67,0.06)",
                }}
              >
                {offer.notice_text && (
                  <div
                    style={{
                      whiteSpace: "pre-wrap",
                      color: "#334e68",
                      lineHeight: 1.8,
                      fontSize: "15px",
                    }}
                  >
                    {offer.notice_text}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleBookNow}
                  style={{
                    display: "block",
                    width: "100%",
                    textAlign: "center",
                    background: "#0875c9",
                    color: "#ffffff",
                    padding: "12px 16px",
                    borderRadius: "8px",
                    fontWeight: 700,
                    border: "none",
                    cursor: "pointer",
                    marginTop: "18px",
                  }}
                >
                  Book Now
                </button>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
