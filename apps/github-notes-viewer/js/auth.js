import { GitHubRepository } from './models.js';

export class AuthState {
  static async check(): Promise<boolean> {
    try {
      const response = await fetch('/api/github/repos/org-sk/github-notes-viewer', {
        method: 'GET',
      });

      if (response.status === 401) {
        return false;
      }

      if (response.status === 200) {
        return true;
      }

      return false;
    } catch (e) {
      console.error('Auth check failed:', e);
      return false;
    }
  }

  static async getStatus(): Promise<{ authenticated: boolean; error?: string }> {
    try {
      const response = await fetch('/api/github/user', {
        method: 'GET',
      });

      if (response.status === 401) {
        return { authenticated: false };
      }

      if (response.status === 200) {
        return { authenticated: true };
      }

      const errorData = await response.json().catch(() => ({}));
      return { authenticated: false, error: errorData.error || 'Unknown error' };
    } catch (e) {
      console.error('Auth status check failed:', e);
      return { authenticated: false, error: 'Network error' };
    }
  }

  static getLoginUrl(): string {
    return '/auth/';
  }
}

export function showAuthStatus(element: HTMLElement) {
  element.textContent = 'Checking authentication...';
  element.className = 'auth-status checking';
}

export async function updateAuthStatus(element: HTMLElement): Promise<boolean> {
  const status = await AuthState.getStatus();

  if (status.authenticated) {
    element.textContent = 'Authenticated';
    element.className = 'auth-status authenticated';
    return true;
  }

  element.textContent = 'Not authenticated';
  element.className = 'auth-status not-authenticated';
  return false;
}

export function handleLogin(): void {
  window.location.href = AuthState.getLoginUrl();
}

export function logout(): void {
  document.cookie = 'gh_token=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0';
  window.location.reload();
}

export function parseRepoFromUrl(): { owner: string; name: string } | null {
  const path = window.location.pathname;
  const segments = path.split('/').filter(Boolean);

  if (segments.length >= 2) {
    return { owner: segments[0], name: segments[1] };
  }

  return null;
}

export function buildNoteUrl(owner: string, repo: string, path?: string): string {
  let url = `/${owner}/${repo}`;
  if (path) {
    url += `/${path}`;
  }
  return url;
}