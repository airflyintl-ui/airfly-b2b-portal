"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import API from "@/services/api";

type GroupOfferPoster = {
  id: number;
  title?: string | null;
  subtitle?: string | null;
  description?: string | null;
  image_url: string;
  link_url?: string | null;
};

type PosterApiResponse = {
  success: boolean;
  posters?: GroupOfferPoster[];
};

function getSafeExternalUrl(value?: string | null): string | null {
  if (!value) return null;

  try {
    const parsed = new URL(value);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
  } catch {
    // Ignore invalid URLs.
  }

  return null;
}

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [groupOfferOpen, setGroupOfferOpen] = useState(false);
  const [posters, setPosters] = useState<GroupOfferPoster[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const closeMenu = () => setMenuOpen(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);

    if (params.get("group-offers") === "1") {
      setGroupOfferOpen(true);
    }
  }, []);

  useEffect(() => {
    if (!groupOfferOpen) return;

    const controller = new AbortController();

    async function loadGroupOfferPosters() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(`${API}/public/group-offer-posters`, {
          method: "GET",
          headers: {
            Accept: "application/json",
          },
          cache: "no-store",
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Unable to load Group Offer posters.");
        }

        const data: PosterApiResponse = await response.json();

        if (data.success && Array.isArray(data.posters)) {
          setPosters(data.posters);
        } else {
          setPosters([]);
        }
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setError("Group Offer images are temporarily unavailable.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadGroupOfferPosters();

    return () => controller.abort();
  }, [groupOfferOpen]);

  useEffect(() => {
    if (!groupOfferOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setGroupOfferOpen(false);
      }
    };

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [groupOfferOpen]);

  const linkStyle: React.CSSProperties = {
    color: "#ffffff",
    textDecoration: "none",
    fontSize: "14px",
    fontWeight: 600,
    whiteSpace: "nowrap",
  };

  const offerButtonStyle: React.CSSProperties = {
    background: "#ffc107",
    color: "#212529",
    border: "none",
    padding: "10px 15px",
    borderRadius: "6px",
    fontSize: "14px",
    fontWeight: 800,
    cursor: "pointer",
    whiteSpace: "nowrap",
  };

  const adminButtonStyle: React.CSSProperties = {
    background: "#198754",
    color: "#ffffff",
    padding: "11px 17px",
    borderRadius: "6px",
    fontSize: "14px",
    fontWeight: 800,
    textDecoration: "none",
    whiteSpace: "nowrap",
    border: "1px solid rgba(255,255,255,0.3)",
  };

  return (
    <>
      <nav
        style={{
          position: "sticky",
          top: 0,
          zIndex: 9999,
          width: "100%",
          backgroundColor: "#0d6efd",
          boxShadow: "0 4px 14px rgba(0,0,0,0.15)",
        }}
      >
        <div
          className="container"
          style={{
            minHeight: "76px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "15px",
            paddingTop: "10px",
            paddingBottom: "10px",
          }}
        >
          <Link
            href="/"
            onClick={closeMenu}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              color: "#ffffff",
              textDecoration: "none",
            }}
          >
            <span
              style={{
                width: "43px",
                height: "43px",
                display: "grid",
                placeItems: "center",
                background: "rgba(255,255,255,0.2)",
                borderRadius: "10px",
                fontSize: "24px",
              }}
            >
              ✈
            </span>

            <span>
              <strong style={{ display: "block", fontSize: "15px" }}>
                AIR FLY INTERNATIONAL
              </strong>
              <small
                style={{
                  display: "block",
                  fontSize: "9px",
                  letterSpacing: "2px",
                  color: "#ffffff",
                }}
              >
                B2B TRAVEL PORTAL
              </small>
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle navigation"
            aria-expanded={menuOpen}
            style={{
              display: "none",
              background: "transparent",
              border: "1px solid white",
              color: "white",
              padding: "7px 12px",
              borderRadius: "6px",
              fontSize: "22px",
              cursor: "pointer",
            }}
            className="airfly-mobile-toggle"
          >
            {menuOpen ? "✕" : "☰"}
          </button>

          <div
            className={`airfly-nav-links ${menuOpen ? "airfly-open" : ""}`}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "18px",
            }}
          >
            <Link href="/" onClick={closeMenu} style={linkStyle}>
              Home
            </Link>

            <Link href="/#flight-search" onClick={closeMenu} style={linkStyle}>
              Flights
            </Link>

            <Link href="/group-fare" onClick={closeMenu} style={linkStyle}>
              Group Fare
            </Link>

            <button
              type="button"
              onClick={() => {
                closeMenu();
                setGroupOfferOpen(true);
              }}
              style={offerButtonStyle}
            >
              Group Offer
            </button>

            <Link href="/visa" onClick={closeMenu} style={linkStyle}>
              Visa
            </Link>

            <Link href="/contact" onClick={closeMenu} style={linkStyle}>
              Contact
            </Link>

            <Link
              href="/login"
              onClick={closeMenu}
              style={{
                background: "#ffc107",
                color: "#212529",
                padding: "11px 19px",
                borderRadius: "6px",
                fontSize: "14px",
                fontWeight: 800,
                textDecoration: "none",
                whiteSpace: "nowrap",
              }}
            >
              Agent Login →
            </Link>

            <Link
              href="/admin/login"
              onClick={closeMenu}
              style={adminButtonStyle}
            >
              Admin Login →
            </Link>
          </div>
        </div>

        <style jsx global>{`
          @media (max-width: 991px) {
            .airfly-mobile-toggle {
              display: block !important;
            }

            .airfly-nav-links {
              display: none !important;
              width: 100%;
              flex-direction: column !important;
              align-items: stretch !important;
              gap: 0 !important;
              padding: 10px 0;
            }

            .airfly-nav-links.airfly-open {
              display: flex !important;
            }

            .airfly-nav-links a,
            .airfly-nav-links button {
              margin: 4px 0;
              text-align: left;
            }
          }
        `}</style>
      </nav>

      {groupOfferOpen && (
        <div
          onClick={() => setGroupOfferOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100000,
            background: "rgba(0,0,0,0.78)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
            overflowY: "auto",
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Group Offer"
            onClick={(event) => event.stopPropagation()}
            style={{
              position: "relative",
              background: "#ffffff",
              width: "100%",
              maxWidth: "850px",
              maxHeight: "90vh",
              overflowY: "auto",
              borderRadius: "14px",
              padding: "25px",
              boxShadow: "0 15px 50px rgba(0,0,0,0.35)",
            }}
          >
            <button
              type="button"
              onClick={() => setGroupOfferOpen(false)}
              aria-label="Close Group Offer"
              style={{
                position: "sticky",
                top: 0,
                float: "right",
                zIndex: 2,
                background: "#dc3545",
                color: "#ffffff",
                border: "none",
                borderRadius: "50%",
                width: "38px",
                height: "38px",
                fontSize: "22px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              ×
            </button>

            <h2
              style={{
                textAlign: "center",
                color: "#102a43",
                fontWeight: 800,
                margin: "5px 0 22px",
              }}
            >
              Special Group Offers
            </h2>

            {loading && (
              <p style={{ textAlign: "center", color: "#627d98" }}>
                Loading Group Offers...
              </p>
            )}

            {!loading && error && (
              <p style={{ textAlign: "center", color: "#c0392b" }}>
                {error}
              </p>
            )}

            {!loading && !error && posters.length === 0 && (
              <p
                style={{
                  textAlign: "center",
                  color: "#627d98",
                  padding: "35px 10px",
                }}
              >
                No Group Offers are currently available.
              </p>
            )}

            {!loading &&
              !error &&
              posters.map((poster) => {
                const posterLink = getSafeExternalUrl(poster.link_url);

                return (
                  <div
                    key={poster.id}
                    style={{
                      marginBottom: "22px",
                      textAlign: "center",
                    }}
                  >
                    {poster.title && (
                      <h3 style={{ color: "#102a43" }}>{poster.title}</h3>
                    )}

                    {poster.subtitle && (
                      <p style={{ color: "#627d98" }}>{poster.subtitle}</p>
                    )}

                    {posterLink ? (
                      <a
                        href={posterLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${poster.title || "Group Offer"} link`}
                        style={{ display: "block", cursor: "pointer" }}
                      >
                        <img
                          src={poster.image_url}
                          alt={poster.title || "Airfly Group Offer"}
                          style={{
                            display: "block",
                            width: "100%",
                            maxHeight: "650px",
                            objectFit: "contain",
                            borderRadius: "8px",
                            margin: "0 auto",
                          }}
                        />
                      </a>
                    ) : (
                      <img
                        src={poster.image_url}
                        alt={poster.title || "Airfly Group Offer"}
                        style={{
                          display: "block",
                          width: "100%",
                          maxHeight: "650px",
                          objectFit: "contain",
                          borderRadius: "8px",
                          margin: "0 auto",
                        }}
                      />
                    )}

                    {poster.description && (
                      <p
                        style={{
                          color: "#334e68",
                          marginTop: "12px",
                          whiteSpace: "pre-wrap",
                        }}
                      >
                        {poster.description}
                      </p>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}
    </>
  );
}
