"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import API from "@/services/api";

type GroupFareOffer = {
  id: number;
  notice_text?: string | null;
};

type GroupOfferPoster = {
  id: number;
  title?: string | null;
  subtitle?: string | null;
  description?: string | null;
  image_url: string;
  link_url?: string | null;
  is_active: boolean;
  sort_order: number;
};

type ApiResponse = {
  success: boolean;
  offers: GroupFareOffer[];
};

type PosterApiResponse = {
  success: boolean;
  posters: GroupOfferPoster[];
};

export default function GroupFareNotice() {
  const router = useRouter();

  const [offers, setOffers] = useState<GroupFareOffer[]>([]);
  const [posters, setPosters] = useState<GroupOfferPoster[]>([]);
  const [popupOpen, setPopupOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadData() {
      // Load existing Group Fare notices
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

        setOffers(
          data.success && Array.isArray(data.offers)
            ? data.offers
            : []
        );
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setError(
            "Group Fare information is temporarily unavailable."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }

      // Load Active Group Offer Popup Posters
      try {
        const response = await fetch(
          `${API}/public/group-offer-posters`,
          {
            method: "GET",
            headers: {
              Accept: "application/json",
            },
            signal: controller.signal,
            cache: "no-store",
          }
        );

        if (!response.ok) {
          throw new Error("Unable to load Group Offer posters.");
        }

        const data: PosterApiResponse = await response.json();

        if (
          !controller.signal.aborted &&
          data.success &&
          Array.isArray(data.posters)
        ) {
          const activePosters = data.posters
            .filter(
              (poster) =>
                poster.is_active && Boolean(poster.image_url)
            )
            .sort(
              (a, b) => a.sort_order - b.sort_order
            );

          setPosters(activePosters);

          const alreadyClosed =
            sessionStorage.getItem(
              "airfly_group_offer_popup_closed"
            );

          if (activePosters.length > 0 && !alreadyClosed) {
            setPopupOpen(true);
          }
        }
      } catch (err) {
        if (
          err instanceof Error &&
          err.name !== "AbortError"
        ) {
          console.error("Group Offer poster loading failed:", err);
        }
      }
    }

    void loadData();

    return () => controller.abort();
  }, []);

  // Close popup using Escape key and prevent background scrolling
  useEffect(() => {
    if (!popupOpen) return;

    document.body.style.overflow = "hidden";

    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        closePopup();
      }
    }

    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleEscape);
    };
  }, [popupOpen]);

  function closePopup() {
    sessionStorage.setItem(
      "airfly_group_offer_popup_closed",
      "true"
    );
    setPopupOpen(false);
  }

  function handleBookNow() {
    const token = localStorage.getItem("token");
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
    <>
      {/* GROUP OFFER POSTER POPUP */}
      {popupOpen && posters.length > 0 && (
        <div
          onClick={closePopup}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 99999,
            background: "rgba(0,0,0,0.82)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "15px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "relative",
              width: "100%",
              maxWidth: "650px",
              maxHeight: "92vh",
              background: "#ffffff",
              borderRadius: "14px",
              overflow: "hidden",
              boxShadow: "0 15px 60px rgba(0,0,0,0.4)",
            }}
          >
            {/* HEADER */}
            <div
              style={{
                background: "#082b55",
                color: "#ffffff",
                padding: "12px 55px 12px 15px",
                textAlign: "center",
              }}
            >
              <strong style={{ fontSize: "17px" }}>
                AIRFLY INTERNATIONAL
              </strong>

              <div style={{ fontSize: "12px", marginTop: "3px" }}>
                Special Group Offers
              </div>
            </div>

            {/* CLOSE BUTTON */}
            <button
              type="button"
              onClick={closePopup}
              aria-label="Close Group Offer Poster"
              style={{
                position: "absolute",
                top: "9px",
                right: "10px",
                zIndex: 2,
                width: "36px",
                height: "36px",
                borderRadius: "50%",
                border: "2px solid #ffffff",
                background: "#e53935",
                color: "#ffffff",
                fontSize: "25px",
                fontWeight: 700,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                lineHeight: 1,
              }}
            >
              ×
            </button>

            {/* POSTER IMAGES */}
            <div
              style={{
                overflowY: "auto",
                maxHeight: "calc(92vh - 105px)",
                padding: "12px",
                textAlign: "center",
              }}
            >
              {posters.map((poster) => (
                <div
                  key={poster.id}
                  style={{ marginBottom: "12px" }}
                >
                  {poster.title && (
                    <h3
                      style={{
                        color: "#102a43",
                        fontSize: "19px",
                        fontWeight: 800,
                        margin: "5px 0",
                      }}
                    >
                      {poster.title}
                    </h3>
                  )}

                  {poster.subtitle && (
                    <p
                      style={{
                        color: "#627d98",
                        margin: "5px 0 10px",
                      }}
                    >
                      {poster.subtitle}
                    </p>
                  )}

                  {poster.link_url ? (
                    <a
                      href={poster.link_url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={poster.image_url}
                        alt={poster.title || "Airfly Group Offer"}
                        style={{
                          width: "100%",
                          height: "auto",
                          display: "block",
                          borderRadius: "8px",
                        }}
                      />
                    </a>
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={poster.image_url}
                      alt={poster.title || "Airfly Group Offer"}
                      style={{
                        width: "100%",
                        height: "auto",
                        display: "block",
                        borderRadius: "8px",
                      }}
                    />
                  )}

                  {poster.description && (
                    <p
                      style={{
                        color: "#334e68",
                        margin: "10px 0",
                      }}
                    >
                      {poster.description}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {/* FOOTER */}
            <div
              style={{
                padding: "10px",
                borderTop: "1px solid #e1e8f0",
                textAlign: "center",
                background: "#f5f8fc",
              }}
            >
              <button
                type="button"
                onClick={closePopup}
                style={{
                  background: "#0875c9",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "8px",
                  padding: "11px 30px",
                  fontSize: "15px",
                  fontWeight: 700,
                  cursor: "pointer",
                  width: "100%",
                }}
              >
                Close & Explore Website
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EXISTING GROUP FARE SECTION */}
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
          <div
            style={{
              textAlign: "center",
              marginBottom: "32px",
            }}
          >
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
                gridTemplateColumns:
                  "repeat(auto-fit, minmax(280px, 1fr))",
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
                    boxShadow:
                      "0 4px 15px rgba(16,42,67,0.06)",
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
    </>
  );
}
