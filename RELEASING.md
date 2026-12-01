# Releasing

npm is the single source of truth:

- **npm**: `release.yml` runs on every push to `main`. When `package.json` has a version npm doesn't have yet,
  it tests, publishes (trusted publishing, no token) and creates the `v<version>` tag + GitHub release.
  Any other push to main releases nothing.
- **Homebrew**: `garimatanejaa/homebrew-tap` checks npm hourly and points its formula at the new tarball
  (its own `bump.yml`, using only its own GITHUB_TOKEN). Run it now with `gh workflow run bump -R garimatanejaa/homebrew-tap`.
- **Claude Code plugin**: installs straight from this repo's `main`. `npm version` copies the version into
  `.claude-plugin/plugin.json`, so plugin users see the update too.

## Every release

    npm run release -- patch      # or minor / major: tests, bumps version (+ plugin.json), commits, tags
    git push --follow-tags        # pushing main is what releases; the tag push is harmless

## One-time setup (already done for v0.2.0 unless noted)

1. Public repos `garimatanejaa/pocket-box` and `garimatanejaa/homebrew-tap`.
2. First npm publish by hand (`npm publish --access public`, needs 2FA on the npm account).
3. Allow this repo's `release.yml` to publish (npm >= 11.15, asks for 2FA):

       npm trust github pocket-box --file release.yml --repo garimatanejaa/pocket-box --allow-publish -y

   Then on npmjs.com, pocket-box, Settings, Publishing access, choose
   "Require two-factor authentication and disallow tokens".

Scheduled workflows pause after 60 days without commits to the tap; re-enable `bump` in its Actions tab if that happens.
