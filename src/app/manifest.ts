import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BuildTrack",
    short_name: "BuildTrack",
    description: "Construction sites, money, labour and progress",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#008069",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
