import { describe, expect, it } from "vitest";
import { istLocalToIso, videoEmbedUrl } from "./format";

describe("videoEmbedUrl", () => {
  it("handles YouTube variants", () => {
    expect(videoEmbedUrl("https://www.youtube.com/watch?v=abc123")).toContain("/embed/abc123");
    expect(videoEmbedUrl("https://youtu.be/abc123")).toContain("/embed/abc123");
    expect(videoEmbedUrl("https://youtube.com/shorts/xyz")).toContain("/embed/xyz");
  });
  it("handles Vimeo", () => {
    expect(videoEmbedUrl("https://vimeo.com/76979871")).toBe("https://player.vimeo.com/video/76979871");
  });
  it("returns null for direct files", () => {
    expect(videoEmbedUrl("https://cdn.example.com/a.mp4")).toBeNull();
  });
});

describe("istLocalToIso", () => {
  it("treats input as IST", () => {
    expect(istLocalToIso("2026-12-14T10:30")).toBe("2026-12-14T05:00:00.000Z");
  });
});
