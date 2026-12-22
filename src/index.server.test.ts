/**
 * @jest-environment node
 */

// Frameworks such as Next.js render pages on the server first, where there is
// no document. Importing intro.js there must not throw (if it did, this whole
// file would fail); only showing a tour or hints needs the browser.
import introJs from "./index";

describe("index on the server", () => {
  it("has no document here", () => {
    expect(typeof document).toBe("undefined");
  });

  it("can be imported", () => {
    expect(typeof introJs.tour).toBe("function");
    expect(typeof introJs.hint).toBe("function");
  });
});
