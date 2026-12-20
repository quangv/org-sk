const GITHUB_API = 'https://api.github.com';

interface Env {
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
  GITHUB_REDIRECT_URI: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/auth/')) {
      return handleAuth(request, env);
    }

    if (url.pathname === '/auth/callback') {
      return handleCallback(request, env);
    }

    if (url.pathname === '/api/github' || url.pathname.startsWith('/api/')) {
      return proxyGitHub(request, env);
    }

    return new Response('Not found', { status: 404 });
  },
};

async function handleAuth(request: Request, env: Env): Promise<Response> {
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = await generateCodeChallenge(codeVerifier);
  const state = generateState();

  const authUrl = new URL('https://github.com/login/oauth/authorize');
  authUrl.searchParams.set('client_id', env.GITHUB_CLIENT_ID);
  authUrl.searchParams.set('redirect_uri', env.GITHUB_REDIRECT_URI);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'repo');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');

  const response = new Response(null, {
    status: 302,
    headers: {
      Location: authUrl.toString(),
    },
  });

  response.headers.set('Set-Cookie', `gh_state=${state}; HttpOnly; Secure; SameSite=Lax; Path=/auth/callback`);
  response.headers.set('Set-Cookie', `gh_verifier=${codeVerifier}; HttpOnly; Secure; SameSite=Lax; Path=/auth/callback; Max-Age=300`);

  return response;
}

async function handleCallback(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const error = url.searchParams.get('error');

  if (error) {
    return createErrorResponse(error, url.searchParams.get('error_description'));
  }

  const cookies = request.headers.get('Cookie') || '';
  const stateMatch = cookies.match(/gh_state=([^;]+)/);
  const verifierMatch = cookies.match(/gh_verifier=([^;]+)/);

  const returnedState = stateMatch?.[1];
  const codeVerifier = verifierMatch?.[1];

  const tokenResponse = await exchangeCodeForToken(code!, env.GITHUB_CLIENT_ID, env.GITHUB_CLIENT_SECRET, codeVerifier!);

  if (!tokenResponse.ok) {
    return createErrorResponse('Token exchange failed', await tokenResponse.text());
  }

  const tokenData = await tokenResponse.json() as { access_token: string };
  const accessToken = tokenData.access_token;

  const response = new Response(null, {
    status: 302,
    headers: {
      Location: '/',
    },
  });

  response.headers.set('Set-Cookie', `gh_token=${accessToken}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=21600`);
  response.headers.set('Set-Cookie', 'gh_state=; HttpOnly; Secure; SameSite=Lax; Path=/auth/callback; Max-Age=0');
  response.headers.set('Set-Cookie', 'gh_verifier=; HttpOnly; Secure; SameSite=Lax; Path=/auth/callback; Max-Age=0');

  return response;
}

async function proxyGitHub(request: Request, env: Env): Promise<Response> {
  const cookieHeader = request.headers.get('Cookie') || '';
  const tokenMatch = cookieHeader.match(/gh_token=([^;]+)/);
  const accessToken = tokenMatch?.[1];

  if (!accessToken) {
    return new Response(JSON.stringify({ error: 'Authentication required' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const url = new URL(request.url);
  const apiPath = url.pathname.replace(/^\/api/, '');

  const githubUrl = new URL(apiPath, GITHUB_API);
  githubUrl.search = url.search;

  const init: RequestInit = {
    method: request.method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github.v3+json',
      'User-Agent': 'org-sk-github-notes-viewer',
    },
  };

  const response = await fetch(githubUrl.toString(), init);

  return new Response(response.body, {
    status: response.status,
    headers: {
      ...response.headers,
      'Access-Control-Allow-Origin': '*',
    },
  });
}

async function exchangeCodeForToken(code: string, clientId: string, clientSecret: string, verifier: string): Promise<Response> {
  const params = new URLSearchParams();
  params.set('client_id', clientId);
  params.set('client_secret', clientSecret);
  params.set('code', code);
  params.set('redirect_uri', 'https://notes-viewer.pages.dev/auth/callback');
  params.set('code_verifier', verifier);

  return fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(Object.fromEntries(params)),
  });
}

function generateCodeVerifier(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return btoa(String.fromCharCode(...array)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

async function generateCodeChallenge(verifier: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const hash = await crypto.subtle.digest('SHA-256', data);
  const base64 = btoa(String.fromCharCode(...new Uint8Array(hash)));
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

function generateState(): string {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return btoa(String.fromCharCode(...array));
}

function createErrorResponse(reason: string | null, description?: string | null): Response {
  const message = description || reason || 'Authentication failed';
  return new Response(JSON.stringify({ error: message }), {
    status: 400,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

export const config = {
  types: true,
};