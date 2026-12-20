export class MarkdownReader {
  constructor(containerElement, headerElement, loadingElement, errorElement, emptyElement) {
    this.container = containerElement;
    this.header = headerElement;
    this.loading = loadingElement;
    this.error = errorElement;
    this.empty = emptyElement;
    this.renderedContent = '';
  }

  render(note) {
    if (!note) {
      this.showEmpty();
      return;
    }

    this.showLoading(false);
    this.showError(false);

    if (note.size === 0 || !note.content || note.content.trim() === '') {
      this.showEmptyMessage('This note is empty.');
      return;
    }

    try {
      const html = this.parseMarkdown(note);
      this.renderHeader(note);
      this.renderContent(html);
    } catch (e) {
      console.error('Markdown parsing error:', e);
      this.showError('Failed to render note content.');
    }
  }

  parseMarkdown(note) {
    const raw = marked.parse(note.content);
    return DOMPurify.sanitize(raw, {
      ADD_ATTR: ['target', 'rel'],
      ADD_TAGS: ['code'],
      hooks: {
        afterSanitizeAttributes: (node) => {
          this.handleLinks(node);
        }
      }
    });
  }

  handleLinks(node) {
    if (node.tagName === 'A' && node.protocol !== 'javascript:') {
      if (!node.target || node.target === '_self') {
        node.target = '_blank';
      }
      if (!node.rel || !node.rel.includes('noopener')) {
        node.rel = 'noopener noreferrer';
      }
    }
  }

  renderHeader(note) {
    this.header.hidden = false;
    this.header.querySelector('#note-title').textContent = note.title;

    const timeEl = this.header.querySelector('#note-last-modified');
    timeEl.textContent = new Date(note.lastModified).toLocaleDateString();
    timeEl.dateTime = note.lastModified;
  }

  renderContent(html) {
    this.container.innerHTML = html;
    Prism.highlightAll();

    this.container.querySelectorAll('a').forEach(link => {
      if (link.target !== '_self') {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
    });
  }

  showLoading(show) {
    this.loading.hidden = !show;
  }

  showError(show) {
    this.error.hidden = !show;
  }

  showEmpty() {
    this.empty.hidden = false;
    this.header.hidden = true;
    this.container.innerHTML = '';
  }

  showEmptyMessage(message) {
    this.empty.hidden = false;
    this.empty.querySelector('p').textContent = message || 'No notes found in this repo.';
    this.header.hidden = true;
    this.container.innerHTML = '';
  }

  clear() {
    this.container.innerHTML = '';
    this.header.hidden = true;
    this.empty.hidden = true;
    this.error.hidden = true;
    this.loading.hidden = true;
    this.renderedContent = '';
  }

  retry(callback) {
    this.showLoading(true);
    this.showError(false);
    this.error.querySelector('button').onclick = callback;
  }
}