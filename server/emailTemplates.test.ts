import { describe, expect, it } from "vitest";
import { passwordResetEmail } from "./emailTemplates";

describe("passwordResetEmail", () => {
  it("renders equivalent HTML and plain-text content", () => {
    const result = passwordResetEmail({
      recipientName: "Go Tacos",
      resetUrl: "https://pikidelivery.com/?reset_token=abc123",
    });

    expect(result.subject).toBe("Restablece tu contraseña de PIKI Partner");
    expect(result.text).toContain("https://pikidelivery.com/?reset_token=abc123");
    expect(result.text).toContain("5 minutos");
    expect(result.html).toContain("Crea una contraseña nueva");
    expect(result.html).toContain("https://pikidelivery.com/?reset_token=abc123");
  });

  it("escapes recipient and URL values in HTML", () => {
    const result = passwordResetEmail({
      recipientName: "<script>alert(1)</script>",
      resetUrl: "https://pikidelivery.com/?reset_token=a&next=\"bad\"",
    });

    expect(result.html).not.toContain("<script>alert(1)</script>");
    expect(result.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(result.html).toContain("a&amp;next=&quot;bad&quot;");
  });
});
