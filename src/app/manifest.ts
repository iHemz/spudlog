import type { MetadataRoute } from "next";

/** Lets engineers add Spudlog to the home screen and open it like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Spudlog",
    short_name: "Spudlog",
    description: "Daily drilling reports, NPT and planned vs actual depth.",
    start_url: "/wells",
    display: "standalone",
    background_color: "#f4f5f7",
    theme_color: "#0e1621",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      // Full-bleed, glyph inside the safe zone, so Android's mask never clips it.
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
