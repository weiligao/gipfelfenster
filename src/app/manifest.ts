import type { MetadataRoute } from "next";
import { getMessages } from "@/lib/i18n";
import { DEFAULT_LOCALE } from "@/lib/i18n/locales";

export default function manifest(): MetadataRoute.Manifest {
  // One for the site, not one per language: it only names the app and its icons.
  const messages = getMessages(DEFAULT_LOCALE);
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
