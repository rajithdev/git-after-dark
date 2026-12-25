# Security

Please report vulnerabilities privately through [GitHub's security advisories](https://github.com/rajithdev/git-after-dark/security/advisories/new), not in a public issue. You should hear back within a week. Only the latest release receives fixes.

## What the project promises

- **Tokens.** The site works without one. If you enter a token, it is held in memory for that tab, sent only to `api.github.com`, and never written to storage, links or logs.
- **Private code.** The command line reads local repositories without any network access. The page it writes has a content security policy that blocks all requests. The Action refuses to draw a private repository outside that repository. With a token, results are filtered to public repositories.
- **Untrusted names.** Repository, folder and author names can contain anything. The site inserts them as text only, SVG output is escaped, and a strict content security policy forbids inline scripts.
- **Paths.** The Action writes only inside the checked-out repository, also when folders are symbolic links, and never into `.git`.

Anything that breaks one of these is a vulnerability. So is a way to make the Action run commands or push something other than its picture.

## Things to know

A generated page or picture contains the names of folders, repositories or contributors, and activity dates. Look at it before sharing one made from private code.
