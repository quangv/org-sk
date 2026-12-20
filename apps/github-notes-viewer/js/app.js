import { GitHubRepository, Note, TreeNode, ReadingViewState } from './models.js';
import { GitHubAPI, normalizeRepoInput } from './api.js';
import { AuthState, parseRepoFromUrl, buildNoteUrl } from './auth.js';

const state = {
  repo: null,
  tree: [],
  notes: new Map(),
  viewState: new ReadingViewState(),
  isAuthenticated: false
};

const elements = {
  repoInput: document.getElementById('repo-input'),
  repoSubmit: document.getElementById('repo-submit'),
  authStatus: document.getElementById('auth-status'),
  appShell: document.getElementById('app-shell'),
  treeContainer: document.getElementById('tree-container'),
  treeEmpty: document.getElementById('tree-empty'),
  treeLoading: document.getElementById('tree-loading'),
  readingHeader: document.getElementById('reading-header'),
  noteTitle: document.getElementById('note-title'),
  noteLastModified: document.getElementById('note-last-modified'),
  noteContent: document.getElementById('note-content'),
  readerEmpty: document.getElementById('reader-empty'),
  readerLoading: document.getElementById('reader-loading'),
  readerError: document.getElementById('reader-error'),
  errorMessage: document.getElementById('error-message'),
  retryButton: document.getElementById('retry-button')
};

let treeWidget = null;

export async function init() {
  state.isAuthenticated = await AuthState.check();
  await updateAuthStatus();

  elements.repoInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      handleSubmit();
    }
  });

  elements.repoSubmit.addEventListener('click', handleSubmit);

  elements.retryButton.addEventListener('click', () => {
    if (state.viewState.note) {
      loadNote(state.viewState.note.path);
    }
  });

  const urlData = parseRepoFromUrl();
  if (urlData) {
    if (state.isAuthenticated) {
      await loadRepo(urlData.owner, urlData.name);
    } else {
      const notePath = window.location.pathname.split('/').slice(3).join('/');
      if (notePath) {
        window.location.href = buildNoteUrl(urlData.owner, urlData.name);
        return;
      }
      await loadRepo(urlData.owner, urlData.name);
    }
  }
}

async function updateAuthStatus() {
  const statusEl = elements.authStatus;
  if (state.isAuthenticated) {
    statusEl.textContent = 'Authenticated';
    statusEl.className = 'auth-status authenticated';
  } else {
    statusEl.textContent = 'Sign in';
    statusEl.className = 'auth-status not-authenticated';
    statusEl.addEventListener('click', () => {
      window.location.href = '/auth/';
    }, { once: true });
  }
}

async function handleSubmit() {
  const input = elements.repoInput.value.trim();
  const repoData = normalizeRepoInput(input);

  if (!repoData) {
    showError('Please enter a valid repository (owner/repo or full GitHub URL)');
    return;
  }

  const { owner, name } = repoData;
  await loadRepo(owner, name);
}

async function loadRepo(owner, name) {
  try {
    elements.repoInput.value = `${owner}/${name}`;

    const meta = await GitHubAPI.fetchRepoMeta(owner, name);
    state.repo = GitHubRepository.fromApiResponse(meta);

    document.title = `${state.repo.name} - GitHub Notes Viewer`;

    const treeData = await GitHubAPI.fetchTree(owner, name);
    state.tree = constructTreeFromGitHub(treeData);

    renderTree();
    elements.appShell.hidden = false;

    if (state.tree.length === 0) {
      elements.treeEmpty.hidden = false;
    } else {
      elements.treeEmpty.hidden = true;
    }

    const urlNotePath = window.location.pathname.split('/').slice(3).join('/');
    if (urlNotePath) {
      const noteNode = state.tree.find(n => n.path === urlNotePath);
      if (noteNode) {
        selectTreeItem(noteNode);
      } else {
        navigateToNote(urlNotePath);
      }
    } else if (state.tree.length > 0) {
      const firstNote = state.tree.find(n => n.type === 'blob');
      if (firstNote) {
        selectTreeItem(firstNote);
      }
    }

  } catch (e) {
    console.error('Repo load failed:', e);
    showError('Repository not found or you don\'t have access.');
  }
}

function constructTreeFromGitHub(treeData) {
  const allNodes = new Map();
  const mdPaths = new Set();

  (treeData.tree || []).forEach(item => {
    const id = item.path.replace(/\//g, '-');
    allNodes.set(item.path, {
      id,
      label: item.path.split('/').pop(),
      path: item.path,
      type: item.type,
      sha: item.sha,
      size: item.size || 0,
      children: [],
      isFolder: item.type === 'tree'
    });

    if (item.type === 'blob' && item.path.endsWith('.md')) {
      mdPaths.add(item.path);
    }
  });

  const foldersWithMd = new Set();
  mdPaths.forEach(path => {
    const parts = path.split('/');
    for (let i = 1; i < parts.length; i++) {
      foldersWithMd.add(parts.slice(0, i).join('/'));
    }
  });

  const filteredNodes = new Map();
  allNodes.forEach((node, path) => {
    if (node.type === 'blob' && !mdPaths.has(path)) {
      return;
    }

    if (node.type === 'tree' && !foldersWithMd.has(path) && path !== '') {
      const hasMdDescendant = Array.from(mdPaths).some(mdPath => mdPath.startsWith(path + '/'));
      if (!hasMdDescendant) {
        return;
      }
    }

    filteredNodes.set(path, node);
  });

  const childrenByParent = {};
  filteredNodes.forEach(node => {
    const parts = node.path.split('/');
    if (parts.length > 1) {
      const parentPath = parts.slice(0, -1).join('/');
      if (!childrenByParent[parentPath]) {
        childrenByParent[parentPath] = [];
      }
      childrenByParent[parentPath].push(node);
    }
  });

  function sortChildren(nodes) {
    return nodes.sort((a, b) => a.label.localeCompare(b.label));
  }

  const rootNodes = [];
  filteredNodes.forEach(node => {
    const parts = node.path.split('/');
    if (parts.length === 1) {
      rootNodes.push(node);
    } else {
      const parentPath = parts.slice(0, -1).join('/');
      if (childrenByParent[parentPath]) {
        childrenByParent[parentPath].push(node);
      }
    }
  });

  const sortedRoots = sortChildren(rootNodes);

  sortedRoots.forEach(node => {
    if (node.children && childrenByParent[node.path]) {
      sortChildren(node.children);
    }
  });

  return sortedRoots;
}

function renderTree() {
  if (treeWidget) {
    treeWidget.destroy();
  }

  if (state.tree.length === 0) {
    return;
  }

  treeWidget = new Vanillatree(elements.treeContainer, {
    source: state.tree,
    selectable: 1,
    selectableGroup: true,
    hideSelectAll: false,
    hideDeselect: true,
    nodeAttrs: [
      { 'attr': 'role', 'value': 'treeitem' },
      { 'attr': 'aria-level', 'value': '__level__' },
      { 'attr': 'aria-expanded', 'value': '__isExpanded__' },
      { 'attr': 'aria-selected', 'value': '__isSelected__' }
    ],
    callbacks: {
      onStart: function() {
        console.log('Tree initialization starting');
      },
      onNodeCreated: function(node) {
        const el = node.el;
        el.setAttribute('role', 'treeitem');
        el.setAttribute('aria-expanded', node.isNode ? 'false' : 'undefined');
        el.setAttribute('tabindex', '0');

        el.addEventListener('keydown', (e) => {
          handleTreeKeyboard(e, node);
        });
      },
      onSelect: function(node) {
        const path = node.data.path;
        selectTreeItem(node.data);
        navigateToNote(path);
      }
    }
  });
}

function handleTreeKeyboard(e, node) {
  switch (e.key) {
    case 'ArrowRight':
      if (!node.isNode || !node.isExpanded) {
        node.expand();
      }
      break;
    case 'ArrowLeft':
      if (node.isNode && node.isExpanded) {
        node.collapse();
      } else if (node.parent) {
        node.select();
      }
      break;
    case 'ArrowDown':
    case 'ArrowUp':
    case 'Enter':
    case ' ':
      e.preventDefault();
      break;
  }
}

async function selectTreeItem(node) {
  state.viewState.setNote(null);
  state.viewState.activeNotePath = node.path;
  state.viewState.isLoading = false;
  state.viewState.error = null;

  if (node.type === 'blob') {
    elements.readerEmpty.hidden = true;
    elements.readerError.hidden = true;
    elements.treeLoading.hidden = false;

    try {
      const existingNote = Array.from(state.notes.values())
        .find(n => n.path === node.path);

      const note = await loadNote(node.path, existingNote?.etag);
      state.notes.set(node.path, note);
      renderNote(note);
    } catch (e) {
      console.error('Note load failed:', e);
      showError('Failed to load note.');
    } finally {
      elements.treeLoading.hidden = true;
    }
  } else {
    elements.readerEmpty.hidden = false;
    elements.readerError.hidden = true;
    elements.readingHeader.hidden = true;
    elements.noteContent.innerHTML = '';
  }

  updateUrl(node.path);
}

async function loadNote(path, etag = null) {
  if (!state.repo) {
    throw new Error('No repo loaded');
  }

  const result = await GitHubAPI.fetchNote(
    state.repo.owner,
    state.repo.name,
    path,
    etag
  );

  if (result.notModified) {
    const cached = Array.from(state.notes.values()).find(n => n.path === path);
    if (cached) {
      const note = Note.fromApiResponse({
        ...cached,
        etag
      });
      note.content = cached.content;
      note.fetchedAt = new Date().toISOString();
      return note;
    }
  }

  return result;
}

function renderNote(note) {
  elements.readingHeader.hidden = false;
  elements.noteTitle.textContent = note.title;
  elements.noteLastModified.textContent = new Date(note.lastModified).toLocaleDateString();
  elements.noteLastModified.dateTime = note.lastModified;

  const html = marked.parse(note.content);
  const sanitized = DOMPurify.sanitize(html, {
    ADD_ATTR: ['target'],
    ADD_TAGS: ['code']
  });

  elements.noteContent.innerHTML = sanitized;
  Prism.highlightAll();

  const allLinks = (elements.noteContent || document).querySelectorAll('a[href]');
  allLinks.forEach(link => {
    if (link.target !== '_self') {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
  });
}

function navigateToNote(path) {
  window.history.pushState(
    { owner: state.repo?.owner, name: state.repo?.name, path },
    '',
    buildNoteUrl(state.repo?.owner, state.repo?.name, path)
  );
}

function updateUrl(path) {
  if (path) {
    window.history.pushState(
      { owner: state.repo?.owner, name: state.repo?.name, path },
      '',
      buildNoteUrl(state.repo?.owner, state.repo?.name, path)
    );
  }
}

function showError(message) {
  elements.readerError.hidden = false;
  elements.errorMessage.textContent = message;
  state.viewState.error = message;
}

window.addEventListener('popstate', (e) => {
  const urlData = parseRepoFromUrl();
  if (urlData) {
    loadRepo(urlData.owner, urlData.name).catch(console.error);
  }
});

document.addEventListener('DOMContentLoaded', init);