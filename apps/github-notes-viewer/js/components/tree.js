export class TreeWidget {
  constructor(containerElement, options = {}) {
    this.container = containerElement;
    this.options = {
      selectable: 1,
      selectableGroup: true,
      hideSelectAll: false,
      hideDeselect: true,
      ...options
    };
    this.nodes = [];
    this.selectedNode = null;
    this.expandedNodes = new Set();
  }

  render(nodes) {
    this.nodes = nodes;
    this.container.innerHTML = '';

    if (nodes.length === 0) {
      return;
    }

    const tree = document.createElement('ul');
    tree.setAttribute('role', 'tree');
    tree.className = 'vanillatree';

    const renderChildren = (parentNodes, parentLi) => {
      parentNodes.forEach(node => {
        const li = document.createElement('li');
        li.id = `node-id-${node.id}`;
        li.setAttribute('role', 'treeitem');
        li.setAttribute('aria-level', node.isFolder ? '1' : '2');
        li.setAttribute('aria-expanded', node.isFolder && this.expandedNodes.has(node.path) ? 'true' : 'false');
        li.setAttribute('tabindex', '0');
        li.className = 'vanillatree-node';

        const container = document.createElement('span');
        container.className = 'vanillatree-anchor';

        if (node.isFolder) {
          const icon = document.createElement('i');
          icon.className = `folder-icon ${this.expandedNodes.has(node.path) ? 'expanded' : ''}`;
          icon.textContent = this.expandedNodes.has(node.path) ? '−' : '+';
          container.appendChild(icon);
        }

        const label = document.createElement('span');
        label.className = 'vanillatree-label';
        label.textContent = node.label;
        container.appendChild(label);

        li.appendChild(container);

        if (node.isFolder && node.children && node.children.length > 0) {
          const childrenUl = document.createElement('ul');
          childrenUl.setAttribute('role', 'group');
          childrenUl.className = 'vanillatree-children';

          const folderChildren = node.children.filter(child => child.isFolder || child.type === 'blob');
          if (folderChildren.length > 0) {
            renderChildren(folderChildren, li);
          } else {
            li.remove();
          }

          li.appendChild(childrenUl);
        }

        parentLi.appendChild(li);

        li.addEventListener('click', (e) => {
          this.selectNode(node, li);
        });

        li.addEventListener('keydown', (e) => {
          this.handleKeydown(e, node, li);
        });
      });
    };

    const topLevel = nodes.filter(n => !n.isFolder || nodes.some(p => p.children?.some(c => c.path === n.path)));
    const foldersOnly = nodes.filter(n => n.isFolder);

    foldersOnly.forEach(folder => {
      const childrenUl = document.createElement('ul');
      childrenUl.setAttribute('role', 'group');
      childrenUl.className = 'vanillatree-children';
      renderChildren(folder.children || [], document.createElement('li'));
      folder._renderedLi = childrenUl.querySelector('li');
      tree.appendChild(folder._renderedLi);
    });

    this.container.appendChild(tree);

    nodes.forEach(node => {
      if (!node.isFolder) {
        const existingFolder = nodes.find(n => n.children?.some(c => c.path === node.path));
        if (!existingFolder) {
          const parentPath = node.path.split('/').slice(0, -1).join('/');
          const parentNode = nodes.find(n => n.path === parentPath || n.children?.some(c => c.path === node.path));
          if (parentNode && parentNode.children) {
            const parentLi = document.getElementById(`node-id-${parentNode.id}`);
            if (parentLi) {
              const existing = parentLi.querySelector(`[data-path="${node.path}"]`);
              if (!existing) {
                const blobLi = document.createElement('li');
                blobLi.id = `node-id-${node.id}`;
                blobLi.setAttribute('role', 'treeitem');
                blobLi.setAttribute('aria-level', '3');
                blobLi.setAttribute('aria-expanded', 'false');
                blobLi.setAttribute('tabindex', '0');
                blobLi.className = 'vanillatree-node blob-node';
                blobLi.setAttribute('data-path', node.path);

                const container = document.createElement('span');
                container.className = 'vanillatree-anchor';

                const label = document.createElement('span');
                label.className = 'vanillatree-label';
                label.textContent = node.label;
                container.appendChild(label);

                blobLi.appendChild(container);

                parentLi.querySelector('ul').appendChild(blobLi);

                blobLi.addEventListener('click', (e) => {
                  this.selectNode(node, blobLi);
                });

                blobLi.addEventListener('keydown', (e) => {
                  this.handleKeydown(e, node, blobLi);
                });
              }
            }
          }
        }
      }
    });
  }

  selectNode(node, element) {
    if (this.selectedNode) {
      this.selectedNode.el?.classList.remove('selected');
      this.selectedNode.el?.setAttribute('aria-selected', 'false');
    }

    this.selectedNode = { node, el: element };
    element.classList.add('selected');
    element.setAttribute('aria-selected', 'true');

    if (this.onSelect) {
      this.onSelect({ node, element });
    }
  }

  handleKeydown(e, node, element) {
    switch (e.key) {
      case 'ArrowRight':
        if (node.isFolder && !this.expandedNodes.has(node.path)) {
          this.expandNode(node, element);
        }
        break;
      case 'ArrowLeft':
        if (node.isFolder && this.expandedNodes.has(node.path)) {
          this.collapseNode(node, element);
        } else {
          const parentLi = element.closest('li').parentElement;
          if (parentLi) {
            parentLi.querySelector('[role="treeitem"]').focus();
          }
        }
        break;
      case 'ArrowDown':
        {
          const next = element.nextElementSibling || element.parentElement?.nextElementSibling;
          if (next) {
            next.querySelector('[role="treeitem"]').focus();
          }
        }
        break;
      case 'ArrowUp':
        {
          const prev = element.previousElementSibling || element.parentElement?.previousElementSibling;
          if (prev) {
            prev.querySelector('[role="treeitem"]').focus();
          }
        }
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        this.selectNode(node, element);
        break;
    }
  }

  expandNode(node, element) {
    this.expandedNodes.add(node.path);
    element.setAttribute('aria-expanded', 'true');
    const icon = element.querySelector('i');
    if (icon) {
      icon.textContent = '−';
    }
  }

  collapseNode(node, element) {
    this.expandedNodes.delete(node.path);
    element.setAttribute('aria-expanded', 'false');
    const icon = element.querySelector('i');
    if (icon) {
      icon.textContent = '+';
    }
  }

  destroy() {
    this.container.innerHTML = '';
    this.nodes = [];
    this.selectedNode = null;
    this.expandedNodes.clear();
  }
}