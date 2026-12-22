#!/usr/bin/env node
/*
 * Release notes for the Release workflow: lerna-changelog, but a pull request
 * or user that GitHub no longer has (deleted or suspended account) is left
 * out of the notes with a warning, instead of failing the whole release.
 *
 * Usage: GITHUB_AUTH=<token> node bin/changelog.js [from-tag] [to-ref]
 * Prints the markdown to stdout, the warnings to stderr.
 */
const { Changelog } = require("lerna-changelog");
const { load } = require("lerna-changelog/lib/configuration");

const [from, to = "HEAD"] = process.argv.slice(2);

// lerna-changelog throws `Fetch error: <status text>.\n<response body>` for
// any failed request; only GitHub's 404 ("message": "Not Found") is skipped,
// so a bad token or a rate limit still fails the release
const isNotFound = (error) => {
  const message = String(error?.message ?? "");
  return (
    message.startsWith("Fetch error:") && /"message":"Not Found"/.test(message)
  );
};

const skipMissing = (github, method) => {
  const fetch = github[method].bind(github);
  github[method] = async (...args) => {
    try {
      return await fetch(...args);
    } catch (error) {
      if (!isNotFound(error)) throw error;
      console.error(
        `warning: ${method}(${args.join(
          ", "
        )}) is not on GitHub, left out of the release notes`
      );
      return undefined;
    }
  };
};

const main = async () => {
  const changelog = new Changelog(load());
  skipMissing(changelog.github, "getIssueData");
  skipMissing(changelog.github, "getUserData");

  const markdown = await changelog.createMarkdown({
    tagFrom: from || undefined,
    tagTo: to,
  });
  process.stdout.write(`${markdown}\n`);
};

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
