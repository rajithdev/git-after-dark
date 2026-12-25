// Turn whatever people paste into a target. Anything that is not a plain GitHub name is refused,
// so nothing from the address bar can reach a request path unchecked.
const LOGIN = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const REPO = /^(?!\.{1,2}$)[\w.-]{1,100}$/;
const RESERVED = new Set('about account apps blog collections contact customer-stories dashboard enterprise events explore features issues join login logout marketplace new notifications orgs organizations pricing pulls search security sessions settings signup site sponsors stars team topics trending users'.split(' '));

/** Returns { type: 'repo', owner, repo } | { type: 'user', login } | { error }. */
export function parseTarget(input) {
  let text = String(input ?? '').trim();
  if (!text) return { error: 'Paste a GitHub link, owner/repo or a username.' };
  if (text.length > 300) return { error: 'That is too long to be a GitHub name.' };
  const ssh = /^(?:ssh:\/\/)?git@github\.com[:/](.+)$/i.exec(text);
  let path, url = false;
  if (ssh) path = ssh[1];
  else if (/^(?:https?:\/\/)?(?:www\.)?github\.com(?:[/?#]|$)/i.test(text)) { url = true; path = text.replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\/?/i, ''); }
  else if (/^[a-z][a-z\d+.-]*:/i.test(text) || /^(?:www\.|[\w-]+\.(?:com|org|io|dev|net)\/)/i.test(text)) return { error: 'Only github.com links work here for now.' };
  else path = text.replace(/^@/, '');
  const parts = path.split(/[?#]/)[0].split('/').filter(Boolean);
  if (url && parts[0]?.toLowerCase() === 'orgs' && parts[1]) { parts.shift(); parts.length = 1; }
  const [owner, second] = parts;
  if (!owner) return { error: 'That link has no repository or username in it.' };
  if (url && RESERVED.has(owner.toLowerCase())) return { error: 'That is a GitHub page, not a repository or a profile.' };
  if (!LOGIN.test(owner)) return { error: `"${owner.slice(0, 40)}" is not a valid GitHub username.` };
  if (second === undefined) return { type: 'user', login: owner };
  const repo = second.replace(/\.git$/i, '');
  if (!REPO.test(repo)) return { error: `"${repo.slice(0, 40)}" is not a valid repository name.` };
  if (!url && !ssh && parts.length > 2) return { error: 'Use owner/repo, for example facebook/react.' };
  return { type: 'repo', owner, repo };
}
export const targetName = t => t.type === 'repo' ? t.owner + '/' + t.repo : t.login;
export const sameTarget = (a, b) => targetName(a).toLowerCase() === targetName(b).toLowerCase();
