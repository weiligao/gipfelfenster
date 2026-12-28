import { expect, test } from "./fixtures";

test("the content security policy limits where forms submit", async ({ request }) => {
  const response = await request.get("/");
  const policy = response.headers()["content-security-policy"] ?? "";
  expect(policy.split("; ")).toContain("form-action 'self'");
});
