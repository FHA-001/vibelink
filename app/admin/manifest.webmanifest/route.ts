import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Admin PWA manifest, served at /admin/manifest.webmanifest.
 * Installing from /admin with this manifest gives a standalone
 * "VibeLink Admin" app scoped to /admin/ - which is also what iOS
 * requires before Web Push works (Add to Home Screen, iOS 16.4+).
 *
 * Linked from app/admin/layout.tsx metadata, overriding the root
 * manifest for /admin pages only.
 */
export async function GET() {
  return NextResponse.json(
    {
      name: "VibeLink Admin",
      short_name: "VibeLink Admin",
      description: "VibeLink admin - orders, partners and order alerts.",
      start_url: "/admin",
      scope: "/admin/",
      display: "standalone",
      background_color: "#F8F7F3",
      theme_color: "#182D3A",
      orientation: "portrait-primary",
      icons: [
        {
          src: "/icon-192.jpg",
          sizes: "192x192",
          type: "image/jpeg",
          purpose: "any",
        },
        {
          src: "/icon-512.jpg",
          sizes: "512x512",
          type: "image/jpeg",
          purpose: "any",
        },
      ],
    },
    {
      headers: {
        "Content-Type": "application/manifest+json",
        "Cache-Control": "no-store",
      },
    },
  );
}
