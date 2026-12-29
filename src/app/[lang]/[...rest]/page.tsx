import { notFound } from "next/navigation";

/** Here too, or the page that isn't found has the home page's title. */
export function generateMetadata() {
  notFound();
}

/** An address no other page fits, so that the page that says so is in the address's language. */
export default function UnknownPage() {
  notFound();
}
