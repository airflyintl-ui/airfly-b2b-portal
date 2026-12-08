"use client";

import { useEffect, useState } from "react";

type GroupOfferPoster = {
  id: number;
  title?: string;
  subtitle?: string;
  description?: string;
  image_url: string;
  is_active: boolean;
  sort_order?: number;
};

const API_URL =
  "https://airfly-b2b-backend.onrender.com/api";

export default function GroupOfferPage() {
  const [posters, setPosters] = useState<GroupOfferPoster[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadPosters() {
      try {
        const response = await fetch(
          `${API_URL}/public/group-offer-posters`,
          { cache: "no-store" }
        );

        if (!response.ok) {
          throw new Error("Unable to load posters");
        }

        const data = await response.json();

        setPosters(
          (data.posters || [])
            .filter((p: GroupOfferPoster) => p.is_active)
            .sort(
              (a: GroupOfferPoster, b: GroupOfferPoster) =>
                (a.sort_order || 0) - (b.sort_order || 0)
            )
        );
      } catch {
        setError("Poster load failed. Please try again.");
      } finally {
        setLoading(false);
      }
    }

    loadPosters();
  }, []);

  return (
    <main className="min-h-screen bg-slate-100">
      <header className="bg-blue-950 text-white py-5 px-4 text-center">
        <h1 className="text-2xl font-bold">
          AIRFLY INTERNATIONAL
        </h1>
        <p className="text-sm mt-1">
          Special Group Offer & Airfares
        </p>
      </header>

      <section className="max-w-4xl mx-auto px-3 py-6">
        {loading && (
          <p className="text-center py-12">
            Loading Group Offers...
          </p>
        )}

        {error && (
          <p className="text-center text-red-600 py-12">
            {error}
          </p>
        )}

        {!loading && !error && posters.length === 0 && (
          <p className="text-center py-12 text-gray-600">
            No active Group Offers available.
          </p>
        )}

        <div className="space-y-6">
          {posters.map((poster) => (
            <article
              key={poster.id}
              className="bg-white rounded-xl shadow-md overflow-hidden"
            >
              {(poster.title || poster.subtitle) && (
                <div className="p-4 text-center">
                  {poster.title && (
                    <h2 className="text-xl font-bold text-blue-950">
                      {poster.title}
                    </h2>
                  )}

                  {poster.subtitle && (
                    <p className="text-gray-600 mt-1">
                      {poster.subtitle}
                    </p>
                  )}
                </div>
              )}

              <img
                src={poster.image_url}
                alt={poster.title || "Airfly Group Offer"}
                className="w-full h-auto block"
              />

              {poster.description && (
                <p className="p-4 text-gray-700 text-center">
                  {poster.description}
                </p>
              )}
            </article>
          ))}
        </div>
      </section>

      <footer className="bg-blue-950 text-white text-center p-5">
        <h3 className="font-bold">
          AIRFLY INTERNATIONAL
        </h3>
        <p className="text-sm mt-1">
          Your Trusted Travel Partner
        </p>
        <p className="text-xs mt-3 text-blue-200">
          Special Fares | Group Offers | Best Deals
        </p>
      </footer>
    </main>
  );
}
