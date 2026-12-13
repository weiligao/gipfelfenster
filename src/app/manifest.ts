import type { MetadataRoute } from "next";
import { getMessages } from "@/lib/i18n";

export default function manifest(): MetadataRoute.Manifest {
  const messages = getMessages("de");
  return {
    name: messages.meta.title,
    short_name: messages.meta.title,
    description: messages.meta.description,
    icons: [
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    start_url: "/",
    display: "browser",
    theme_color: "#15233a",
    background_color: "#f7f8f7",
  };
}
