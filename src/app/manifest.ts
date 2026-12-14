import type { MetadataRoute } from "next";

/** Lets engineers add Spudlog to the home screen and open it like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Spudlog",
    short_name: "Spudlog",
    description: "Daily drilling reports, NPT and planned vs actual depth.",
    start_url: "/wells",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#ea580c",
    icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
  };
}
