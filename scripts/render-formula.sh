#!/usr/bin/env bash
# Print the Homebrew formula for a published npm version.
#   scripts/render-formula.sh 0.2.0 <sha256-of-npm-tarball>
# The formula installs the exact tarball that is on npm, so npm stays the
# single source of truth and brew/npx users always get the same code.
set -euo pipefail
VERSION="${1:?version}"
SHA256="${2:?sha256}"

cat <<RUBY
class PocketBox < Formula
  desc "Tiny Nokia-style terminal games and pets to play while your coding agent works"
  homepage "https://github.com/garimatanejaa/pocket-box"
  url "https://registry.npmjs.org/pocket-box/-/pocket-box-${VERSION}.tgz"
  sha256 "${SHA256}"
  license "MIT"

  depends_on "node"

  def install
    system "npm", "install", *std_npm_args
    bin.install_symlink libexec.glob("bin/*")
  end

  test do
    assert_equal version.to_s, shell_output("#{bin}/pocket-box --version").strip
    assert_match "UserPromptSubmit", shell_output("#{bin}/pocket-box hooks 2>/dev/null")
  end
end
RUBY
