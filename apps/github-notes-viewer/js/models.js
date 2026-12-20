export class GitHubRepository {
  constructor(owner, name, defaultBranch = 'main', description = null, visibility = 'public') {
    this.owner = owner;
    this.name = name;
    this.defaultBranch = defaultBranch;
    this.description = description;
    this.visibility = visibility;
  }

  get full_name() {
    return `${this.owner}/${this.name}`;
  }

  getApiUrl(path) {
    return `/api/github/repos/${this.owner}/${this.name}${path}`;
  }

  static fromApiResponse(data) {
    return new GitHubRepository(
      data.owner?.login || data.owner,
      data.name,
      data.default_branch || 'main',
      data.description,
      data.private ? 'private' : 'public'
    );
  }
}

export class Note {
  constructor(path, filename, title, content, sha, size, lastModified, etag, fetchedAt = new Date().toISOString()) {
    this.path = path;
    this.filename = filename;
    this.title = title;
    this.content = content;
    this.sha = sha;
    this.size = size;
    this.lastModified = lastModified;
    this.etag = etag;
    this.fetchedAt = fetchedAt;
    this.frontMatter = null;
  }

  static fromApiResponse(data) {
    const content = data.content ? atob(data.content) : '';
    const { content: mdContent, data: fm } = graymatter(content);
    const filename = data.name || data.path.split('/').pop();
    const title = (fm && fm.title) || filename.replace(/\.md$/i, '');

    const note = new Note(
      data.path,
      filename,
      title,
      mdContent,
      data.sha,
      data.size,
      data.lastModified,
      data.etag
    );
    note.frontMatter = fm || null;
    return note;
  }
}

export class TreeNode {
  constructor(id, label, path, type, sha, size = 0, children = []) {
    this.id = id;
    this.label = label;
    this.path = path;
    this.type = type;
    this.sha = sha;
    this.size = size;
    this.children = children;
    this.isFolder = type === 'tree';
  }

  static fromGitHub(treeItem) {
    return new TreeNode(
      treeItem.path.replace(/\//g, '-'),
      treeItem.path.split('/').pop(),
      treeItem.path,
      treeItem.type,
      treeItem.sha,
      treeItem.size || 0
    );
  }
}

export class ReadingViewState {
  constructor() {
    this.activeNotePath = null;
    this.note = null;
    this.isLoading = false;
    this.error = null;
    this.retryCount = 0;
  }

  setNote(note) {
    this.note = note;
    this.activeNotePath = note ? note.path : null;
    this.isLoading = false;
    this.error = null;
  }

  setLoading(loading = true) {
    this.isLoading = loading;
  }

  setError(message) {
    this.error = message;
    this.isLoading = false;
  }

  clear() {
    this.activeNotePath = null;
    this.note = null;
    this.isLoading = false;
    this.error = null;
    this.retryCount = 0;
  }
}