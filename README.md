# bilalgeotech.github.io
Mohammad Bilal | Academic portfolio · Earthquake Engineering, IIT Roorkee

[Website](https://bilalgeotech.github.io/) · [Portfolio checks](https://github.com/bilalgeotech/bilalgeotech.github.io/actions/workflows/portfolio.yml)

## Updating the website

This is a public repository. Keep research data, unpublished manuscripts, credentials,
personal documents and original camera files outside the working directory. Anyone can
read files pushed to a public branch, even before publication on the website.

1. Work on a separate branch. The checks run on pull requests into `main`, pushes to
   `main` and `security/**`, and manual or weekly runs.
2. Review the staged changes. Run `node .github/check-site.mjs --staged` from the root
   with Node.js 22 or newer. To enable this check before local commits in a fresh clone,
   review `.githooks/pre-commit` first, then run `git config --local core.hooksPath .githooks`.
   This replaces the local hooks directory setting, so integrate any existing hooks first.
3. Review the changes and the checks before merging. Verify the gallery, links and PDF
   on the published site. If an update causes problems, revert the update through a new
   commit. Avoid force-pushing.

### Images, CV and dependencies

- Review each public copy manually. Strip location and device metadata from photographs.
  Check every page of a replacement CV for private details, signatures and embedded files.
- Record the SHA-256 fingerprint of each reviewed binary in `.github/approved-assets.json`.
  For example, run `node -e "console.log(require('node:crypto').createHash('sha256').update(require('node:fs').readFileSync('assets/cv.pdf')).digest('hex'))"`.
- For a reviewed change to `site.js` or `style.css`, use the same command with the new
  filename and `digest('base64')`, then update the corresponding `sha256-` integrity
  value and version query on all four pages. Keep text files in LF format.
- Review new hosts and file types before extending the checks. The local ignore rules and
  scanner reduce mistakes but cannot establish that every document is safe to publish.

### Link checks and recovery

Run `node .github/check-site.mjs --links` to include external destinations. The optional
network check runs on the weekly schedule, manual runs and pushes to security branches.
It checks the first HTTPS response only. A redirect is not proof that its destination works.
Some academic services block automated requests. Inspect warnings manually.

The rollback branch `backup/pre-security-2026-12-18` preserves the files before these
changes. Keep an offline copy too. Restoring that version also removes the protections
added later. Use a separate branch to recover only what is needed.
