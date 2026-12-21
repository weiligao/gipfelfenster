import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ErrorPage from "./error";

describe("ErrorPage", () => {
  it("explains in German and offers a retry, without the error's details", () => {
    const html = renderToStaticMarkup(<ErrorPage error={new Error("connect ECONNREFUSED")} retry={() => {}} />);
    expect(html).toContain("<h1");
    expect(html).toContain("Etwas ist schiefgelaufen");
    expect(html).toContain('<button type="button"');
    expect(html).toContain("Nochmals versuchen");
    expect(html).toContain("Zurück zu Gipfelfenster");
    expect(html).not.toContain("ECONNREFUSED");
  });
});
