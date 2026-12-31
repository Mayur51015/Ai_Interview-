const logger = require('../utils/logger');

const GITHUB_URL_REGEX = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/i;
const DEFAULT_AUTHORSHIP_DISCLAIMER =
  'Providing a repository URL or project documentation does not verify code ownership, authorship, or originality. This assessment evaluates only the explanations and architectural reasoning demonstrated during defense responses.';

class GitHubInspectorService {
  /**
   * Parses and validates a strict GitHub HTTPS repository URL.
   * Rejects arbitrary hosts, query params, local IPs, and non-repo paths to prevent SSRF.
   */
  parseGitHubUrl(rawUrl) {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return null;
    const match = trimmed.match(GITHUB_URL_REGEX);
    if (!match) return { valid: false, rawUrl: trimmed };
    const owner = match[1];
    const repo = match[2];
    if (!owner || !repo || owner === '..' || repo === '..') {
      return { valid: false, rawUrl: trimmed };
    }
    return {
      valid: true,
      owner,
      repo,
      fullName: `${owner}/${repo}`,
      canonicalUrl: `https://github.com/${owner}/${repo}`,
    };
  }

  /**
   * Safely inspects a public GitHub repository's metadata, README, languages, and root entries.
   * Strictly honest: never claims inspection if repository is private, missing, or unreachable.
   */
  async inspectRepository(githubUrl) {
    const trimmed = String(githubUrl || '').trim();
    if (!trimmed) {
      return {
        status: 'not_provided',
        repoFullName: '',
        defaultBranch: '',
        description: '',
        primaryLanguage: '',
        languages: [],
        rootEntries: [],
        readmeExcerpt: '',
        inspectedArtifacts: [],
        limitationNotice:
          'No repository URL provided; defense questions rely strictly on student-supplied project details and documentation.',
        inspectedAt: new Date(),
      };
    }

    const parsed = this.parseGitHubUrl(trimmed);
    if (!parsed || !parsed.valid) {
      return {
        status: 'invalid_url',
        repoFullName: '',
        defaultBranch: '',
        description: '',
        primaryLanguage: '',
        languages: [],
        rootEntries: [],
        readmeExcerpt: '',
        inspectedArtifacts: [],
        limitationNotice:
          'Repository URL must follow https://github.com/<owner>/<repo>. External non-GitHub or malformed URLs were not fetched.',
        inspectedAt: new Date(),
      };
    }

    const { owner, repo, fullName } = parsed;
    const headers = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'MaVi-AI-ProjectDefense-Inspector/1.0',
    };

    try {
      const repoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
        headers,
        signal: AbortSignal.timeout(5000),
      });

      if (repoRes.status === 404) {
        return {
          status: 'not_found',
          repoFullName: fullName,
          defaultBranch: '',
          description: '',
          primaryLanguage: '',
          languages: [],
          rootEntries: [],
          readmeExcerpt: '',
          inspectedArtifacts: [],
          limitationNotice: `Repository "${fullName}" could not be accessed publicly (HTTP 404 — private, renamed, or non-existent). Questions use only your provided documentation.`,
          inspectedAt: new Date(),
        };
      }

      if (repoRes.status === 401 || repoRes.status === 403 || repoRes.status === 429) {
        return {
          status: repoRes.status === 403 || repoRes.status === 429 ? 'rate_limited' : 'inaccessible',
          repoFullName: fullName,
          defaultBranch: '',
          description: '',
          primaryLanguage: '',
          languages: [],
          rootEntries: [],
          readmeExcerpt: '',
          inspectedArtifacts: [],
          limitationNotice: `GitHub public inspection for "${fullName}" was unavailable (HTTP ${repoRes.status}). Questions rely solely on your submitted project description and documentation.`,
          inspectedAt: new Date(),
        };
      }

      if (!repoRes.ok) {
        return {
          status: 'inaccessible',
          repoFullName: fullName,
          defaultBranch: '',
          description: '',
          primaryLanguage: '',
          languages: [],
          rootEntries: [],
          readmeExcerpt: '',
          inspectedArtifacts: [],
          limitationNotice: `Repository "${fullName}" inspection returned HTTP ${repoRes.status}. Falling back strictly to submitted project documentation.`,
          inspectedAt: new Date(),
        };
      }

      const repoJson = await repoRes.json();
      if (repoJson.private) {
        return {
          status: 'inaccessible',
          repoFullName: fullName,
          defaultBranch: '',
          description: '',
          primaryLanguage: '',
          languages: [],
          rootEntries: [],
          readmeExcerpt: '',
          inspectedArtifacts: [],
          limitationNotice: `Repository "${fullName}" is private and was not accessed.`,
          inspectedAt: new Date(),
        };
      }

      const inspectedArtifacts = ['GitHub public repository metadata'];
      let languages = [];
      let rootEntries = [];
      let readmeExcerpt = '';

      const [langRes, contentsRes, readmeRes] = await Promise.allSettled([
        fetch(`https://api.github.com/repos/${owner}/${repo}/languages`, {
          headers,
          signal: AbortSignal.timeout(4000),
        }),
        fetch(`https://api.github.com/repos/${owner}/${repo}/contents/`, {
          headers,
          signal: AbortSignal.timeout(4000),
        }),
        fetch(`https://api.github.com/repos/${owner}/${repo}/readme`, {
          headers,
          signal: AbortSignal.timeout(4000),
        }),
      ]);

      if (langRes.status === 'fulfilled' && langRes.value.ok) {
        const langJson = await langRes.value.json();
        languages = Object.keys(langJson || {}).slice(0, 8);
        if (languages.length > 0) inspectedArtifacts.push('Repository language breakdown');
      }

      if (contentsRes.status === 'fulfilled' && contentsRes.value.ok) {
        const contentsJson = await contentsRes.value.json();
        if (Array.isArray(contentsJson)) {
          rootEntries = contentsJson.slice(0, 20).map((item) => `${item.type === 'dir' ? '[dir]' : '[file]'} ${item.name}`);
          inspectedArtifacts.push('Top-level directory structure');
        }
      }

      if (readmeRes.status === 'fulfilled' && readmeRes.value.ok) {
        const readmeJson = await readmeRes.value.json();
        if (readmeJson && readmeJson.content) {
          const decoded = Buffer.from(readmeJson.content, 'base64').toString('utf8');
          readmeExcerpt = decoded.replace(/\s+/g, ' ').trim().slice(0, 1800);
          if (readmeExcerpt) inspectedArtifacts.push('Public README documentation');
        }
      }

      return {
        status: 'inspected',
        repoFullName: repoJson.full_name || fullName,
        defaultBranch: repoJson.default_branch || '',
        description: String(repoJson.description || '').slice(0, 400),
        primaryLanguage: repoJson.language || languages[0] || '',
        languages,
        rootEntries,
        readmeExcerpt,
        inspectedArtifacts,
        limitationNotice:
          'Inspected public repository metadata, top-level tree, and README only. Individual source files outside public README were not audited, and code ownership is never assumed.',
        inspectedAt: new Date(),
      };
    } catch (err) {
      logger.warn(`GitHub repo inspection fallback for "${trimmed}": ${err.message}`);
      return {
        status: 'inaccessible',
        repoFullName: fullName,
        defaultBranch: '',
        description: '',
        primaryLanguage: '',
        languages: [],
        rootEntries: [],
        readmeExcerpt: '',
        inspectedArtifacts: [],
        limitationNotice: `Could not reach GitHub API (${err.name === 'TimeoutError' ? 'request timed out' : 'network unavailable'}). Defense questions use only your supplied project details.`,
        inspectedAt: new Date(),
      };
    }
  }
}

module.exports = new GitHubInspectorService();
module.exports.DEFAULT_AUTHORSHIP_DISCLAIMER = DEFAULT_AUTHORSHIP_DISCLAIMER;
