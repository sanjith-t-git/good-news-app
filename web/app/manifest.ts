import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Goody",
    short_name: "Goody",
    description: "Follow hopeful news from around the world until it resolves.",
    start_url: "/",
    display: "standalone",
    background_color: "#13241b",
    theme_color: "#13241b",
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/full-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
