# Releasing

npm is the single source of truth. The Homebrew formula installs the exact npm tarball,
so one tag push updates both.

## Every release

    npm run release -- patch      # or minor / major: runs tests, bumps version, commits, tags
    git push --follow-tags        # .github/workflows/release.yml does the rest

`npm version` also copies the version into `.claude-plugin/plugin.json`, so Claude Code users
get the update too. The workflow tests, publishes to npm (trusted publishing, no token), rewrites
`Formula/pocket-box.rb` in `garimatanejaa/homebrew-tap`, and creates a GitHub release.

## One-time setup

1. **GitHub repos** (both public):
   - `garimatanejaa/pocket-box` - this code
   - `garimatanejaa/homebrew-tap` - empty; the workflow fills `Formula/`
     (the `homebrew-` prefix is what makes `brew install garimatanejaa/tap/...` work)

2. **First npm publish, from your laptop** (npm only allows trusted publishing for a package that already exists):

       npm login
       npm publish --access public

3. **npm trusted publisher**: npmjs.com → pocket-box → Settings → Trusted Publisher → GitHub Actions:
   user `garimatanejaa`, repo `pocket-box`, workflow `release.yml`, environment blank.
   Then in Settings → Publishing access, choose "Require two-factor authentication and disallow tokens".

4. **Tap token**: create a fine-grained GitHub token with access to *only* `homebrew-tap`,
   permission Contents: Read and write. Save it in `pocket-box` → Settings → Secrets → Actions
   as `TAP_GITHUB_TOKEN`.

5. **First formula** (v0.2.0 was published by hand, so write its formula once by hand):

       SHA=$(curl -fsSL https://registry.npmjs.org/pocket-box/-/pocket-box-0.2.0.tgz | shasum -a 256 | cut -d' ' -f1)
       scripts/render-formula.sh 0.2.0 "$SHA" > ../homebrew-tap/Formula/pocket-box.rb
       # commit + push homebrew-tap, then check it:
       brew install garimatanejaa/tap/pocket-box && brew test pocket-box

From then on, `npm run release -- patch && git push --follow-tags` is all you need.
