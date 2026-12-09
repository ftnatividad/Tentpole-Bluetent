import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Blue Tent Burgers & Shakes",
    short_name: "Blue Tent",
    start_url: "/pos",
    display: "standalone",
    orientation: "any",
    background_color: "#f5f1ea",
    theme_color: "#f5f1ea",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
