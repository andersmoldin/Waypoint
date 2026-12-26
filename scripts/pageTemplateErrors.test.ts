// @vitest-environment node
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import HtmlWebpackPlugin from "html-webpack-plugin";
import webpack, { type Stats } from "webpack";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

describe("building a page whose template fails", () => {
  let folder: string;

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), "waypoint-template-"));
    await writeFile(join(folder, "entry.js"), "");
    const message = 'The template <hub> failed: "quote" & ampersand\non two lines';
    await writeFile(join(folder, "page.html"), `<% throw new Error(${JSON.stringify(message)}) %>`);
  });

  afterEach(() => rm(folder, { recursive: true, force: true }));

  function build(): Promise<Stats> {
    const compiler = webpack({
      mode: "production",
      context: folder,
      entry: "./entry.js",
      output: { path: join(folder, "dist") },
      plugins: [new HtmlWebpackPlugin({ template: "./page.html" })],
    });
    return new Promise<Stats>((resolve, reject) =>
      compiler.run((error, stats) => {
        compiler.close(() => (error || !stats ? reject(error) : resolve(stats)));
      }),
    );
  }

  // A failing template is the only time the build runs pretty-error, and through it renderkid, htmlparser2 and css-select.
  // html-webpack-plugin falls back to the bare error when pretty-error itself throws, so the message alone would show up
  // even if they were broken. Only pretty-error's own layout, the error indented under its heading, shows that it ran.
  // A real webpack build takes about a second alone, and went past the default 5 seconds while every test file ran at once.
  it("reports the template's own message, laid out by pretty-error", { timeout: 30_000 }, async () => {
    const stats = await build();

    const errors = stats.toJson({ all: false, errors: true }).errors?.map(({ message }) => message);
    expect(errors).toContainEqual(
      expect.stringMatching(/^ {2}Error: The template <hub> failed: "quote" & ampersand\n {2,}on two lines\n/),
    );
  });
});
