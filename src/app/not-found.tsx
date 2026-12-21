import type { Metadata } from "next";
import { getMessages } from "@/lib/i18n";
import { StatusPage } from "./components/StatusPage";

const messages = getMessages("de");

// Next answers 404 and adds noindex itself.
export const metadata: Metadata = { title: messages.notFound.title };

export default function NotFound() {
  return <StatusPage messages={messages} title={messages.notFound.title} text={messages.notFound.text} />;
}
