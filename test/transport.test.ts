import { describe, expect, it } from "vitest";
import {
  baseOf,
  dispositionName,
  fileNameOf,
  isoTime,
  multipartFile,
} from "../nodes/Brandiz/transport";
import { NODE } from "./fake";

/** The small pieces under the node: times, file names, the form body and the Base URL. */

describe("isoTime", () => {
  it("reads a wall time in the workflow's time zone, through summer time", () => {
    expect(isoTime(NODE, "2026-07-01T18:00:00", "Europe/London")).toBe("2026-07-01T17:00:00.000Z");
    expect(isoTime(NODE, "2026-12-01T18:00:00", "Europe/London")).toBe("2026-12-01T18:00:00.000Z");
    expect(isoTime(NODE, "2026-12-01 18:30", "America/New_York")).toBe("2026-12-01T23:30:00.000Z");
    expect(isoTime(NODE, "2026-11-10T18:00:00.000", "Asia/Karachi")).toBe(
      "2026-11-10T13:00:00.000Z",
    );
  });

  it("keeps a time that names its zone, a Date, and Luxon's DateTime", () => {
    expect(isoTime(NODE, "2026-11-10T18:00:00Z", "Asia/Karachi")).toBe("2026-11-10T18:00:00.000Z");
    expect(isoTime(NODE, "2026-11-10T18:00:00-0500", "UTC")).toBe("2026-11-10T23:00:00.000Z");
    expect(isoTime(NODE, new Date("2026-11-10T18:00:00Z"), "UTC")).toBe("2026-11-10T18:00:00.000Z");
    const luxonLike = { toISO: () => "2026-11-10T20:00:00.000+02:00" };
    expect(isoTime(NODE, luxonLike, "UTC")).toBe("2026-11-10T18:00:00.000Z");
  });

  it("falls back to UTC for a zone it doesn't know, and refuses what isn't a time", () => {
    expect(isoTime(NODE, "2026-11-10T18:00:00", "Not/AZone")).toBe("2026-11-10T18:00:00.000Z");
    for (const bad of ["", "tomorrow", "2026-11-10", 42, null, new Date("x")])
      expect(() => isoTime(NODE, bad, "UTC")).toThrow("'Time' isn't a date and time");
  });
});

describe("file names", () => {
  it("keeps a safe name and adds an extension from the type when there's none", () => {
    expect(fileNameOf("photo.jpg", "image/jpeg")).toBe("photo.jpg");
    expect(fileNameOf('a"b\r\nc.png', "image/png")).toBe("a_b_c.png");
    expect(fileNameOf(undefined, "video/mp4")).toBe("upload.mp4");
    expect(fileNameOf("reel", "application/x-unknown")).toBe("reel.bin");
  });

  it("reads Content-Disposition, plain or encoded", () => {
    expect(dispositionName('attachment; filename="poster.png"')).toBe("poster.png");
    expect(dispositionName("attachment; filename*=UTF-8''caf%C3%A9.png")).toBe("café.png");
    expect(dispositionName("inline")).toBeNull();
    expect(dispositionName(null)).toBeNull();
  });

  it("builds one file field as multipart", () => {
    const form = multipartFile("file", "a.txt", "text/plain", Buffer.from("hi"), "XYZ");
    expect(form.contentType).toBe("multipart/form-data; boundary=XYZ");
    expect(form.data.toString()).toBe(
      '--XYZ\r\nContent-Disposition: form-data; name="file"; filename="a.txt"\r\nContent-Type: text/plain\r\n\r\nhi\r\n--XYZ--\r\n',
    );
  });
});

describe("baseOf", () => {
  it("defaults to Brandiz.io and trims what the API path adds", () => {
    expect(baseOf(NODE, undefined)).toBe("https://www.brandiz.io");
    expect(baseOf(NODE, " https://www.brandiz.io/ ")).toBe("https://www.brandiz.io");
    expect(baseOf(NODE, "http://localhost:3000/api/v1")).toBe("http://localhost:3000");
    expect(() => baseOf(NODE, "not a url")).toThrow("isn't a web address");
  });
});
