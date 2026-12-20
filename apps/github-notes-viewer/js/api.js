export class GitHubAPI {
  static async fetchRepoMeta(owner, repo) {
    const url = `/api/github/repos/${owner}/${repo}`;
    const response = await fetch(url, { method: 'GET' });

    if (!response.ok) {
      throw new Error(`Repository lookup failed: ${response.status}`);
    }

    return response.json();
  }

  static async fetchTree(owner, repo, sha = 'auto') {
    let url;
    if (sha === 'auto') {
      const meta = await this.fetchRepoMeta(owner, repo);
      sha = meta.default_branch || 'main';
    }
    url = `/api/github/repos/${owner}/${repo}/git/trees/${sha}?recursive=1`;

    const response = await fetch(url, { method: 'GET' });

    if (!response.ok) {
      throw new Error(`Tree fetch failed: ${response.status}`);
    }

    return response.json();
  }

  static async fetchNote(owner, repo, path, etag = null) {
    const url = `/api/github/repos/${owner}/${repo}/contents/${path}`;
    const headers = { method: 'GET' };

    if (etag) {
      headers['If-None-Match'] = etag;
    }

    const response = await fetch(url, headers);

    if (response.status === 304) {
      return { notModified: true };
    }

    if (!response.ok) {
      throw new Error(`Note fetch failed: ${response.status}`);
    }

    const data = await response.json();
    const note = Note.fromApiResponse(data);

    return note;
  }

  static async searchFiles(owner, repo, pattern = '*.md') {
    const url = `/api/github/repos/${owner}/${repo}/git/trees/main?recursive=1`;

    try {
      const response = await fetch(url, { method: 'GET' });

      if (!response.ok) {
        return [];
      }

      const data = await response.json();
      return (data.tree || [])
        .filter(item => item.type === 'blob' && item.path.endsWith('.md'))
        .map(item => ({
          path: item.path,
          name: item.path.split('/').pop(),
          sha: item.sha,
          size: item.size || 0
        }));
    } catch (e) {
      console.error('File search failed:', e);
      return [];
    }
  }
}

export function normalizeRepoInput(input) {
  if (!input || typeof input !== 'string') {
    return null;
  }

  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }

  let owner, name;

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const url = new URL(trimmed);
      const pathParts = url.pathname.split('/').filter(Boolean);
      if (pathParts.length >= 2) {
        owner = pathParts[0];
        name = pathParts[1];
      }
    } catch (e) {
      return null;
    }
  } else {
    const parts = trimmed.split('/');
    if (parts.length === 2 && parts[0] && parts[1]) {
      owner = parts[0];
      name = parts[1];
    }
  }

  if (!owner || !name) {
    return null;
  }

  return { owner: owner.toLowerCase(), name };
}

export function buildTreeNodeId(path) {
  return path.replace(/\//g, '-');
}

export function constructTreeNodes(rawTree) {
  if (!rawTree || !rawTree.tree) {
    return [];
  }

  const entries = rawTree.tree
    .filter(item => item.type === 'blob' && item.path.endsWith('.md'))
    .map(item => ({
      id: buildTreeNodeId(item.path),
      label: item.path.split('/').pop(),
      path: item.path,
      type: 'blob',
      sha: item.sha,
      size: item.size || 0,
      children: [],
      isFolder: false
    }));

  const pathParts = {};
  rawTree.tree.forEach(item => {
    const parts = item.path.split('/');
    let currentPath = '';
    parts.forEach((part, index) => {
      currentPath = currentPath ? `${currentPath}/${part}` : part;
      if (!pathParts[currentPath]) {
        pathParts[currentPath] = {
          id: currentPath === 'root' ? 'root' : buildTreeNodeId(currentPath),
          label: part,
          path: currentPath,
          type: item.type,
          sha: item.sha,
          size: item.size || 0,
          children: [],
          isFolder: item.type === 'tree'
        };
      }
    });
  });

  Object.values(pathParts)
    .filter(node => node.type === 'tree')
    .forEach(node => {
      const parts = node.path.split('/');
      if (parts.length > 1) {
        const parentPath = parts.slice(0, -1).join('/');
        if (parentPath in pathParts) {
          pathParts[parentPath].children.push(node);
        }
      }
    });

  function sortChildren(nodes) {
    return nodes.sort((a, b) => a.label.localeCompare(b.label));
  }

  const notePaths = new Set(entries.map(e => e.path));
  const folderPaths = new Set();

  function addFolderAncestors(path, nodes) {
    const parts = path.split('/');
    for (let i = 1; i < parts.length; i++) {
      const ancestorPath = parts.slice(0, i).join('/');
      folderPaths.add(ancestorPath);
    }
  }

  entries.forEach(e => {
    addFolderAncestors(e.path, e.path.split('/').slice(0, -1).join('/'));
  });

  const folderNodes = Object.values(pathParts)
    .filter(node => node.type === 'tree' && folderPaths.has(node.path))
    .map(node => ({
      id: node.id,
      label: node.label,
      path: node.path,
      type: 'tree',
      sha: node.sha,
      size: 0,
      children: [],
      isFolder: true
    }));

  const foldersByPath = {};
  folderNodes.forEach(f => foldersByPath[f.path] = f);

  folderNodes.forEach(leaf => {
    const parts = leaf.path.split('/');
    for (let i = 1; i < parts.length; i++) {
      const parentPath = parts.slice(0, i).join('/');
      if (foldersByPath[parentPath]) {
        foldersByPath[parentPath].children.push(leaf);
      }
    }
  });

  Object.values(foldersByPath).forEach(sortChildren);

  return [...folderNodes, ...entries];
}