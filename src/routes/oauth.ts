import { Hono } from 'hono'
import { db } from '../services/redis'
import {
  deleteCookie,
  getCookie,
  setCookie,
} from 'hono/cookie'
import { generateIDToken, getJWKS } from '../utils/jwt'

const oauth = new Hono()

// JWKS endpoint for key discovery
oauth.get('/.well-known/jwks.json', async (c) => {
  return c.json(getJWKS())
})

// OIDC Discovery endpoint for NextAuth compatibility
oauth.get('/.well-known/openid-configuration', async (c) => {
  const baseUrl = new URL(c.req.url).origin.replaceAll("http://",'https://')
  
  return c.json({
    issuer: baseUrl,
    authorization_endpoint: `${baseUrl}/oauth/authorize`,
    token_endpoint: `${baseUrl}/oauth/token`,
    userinfo_endpoint: `${baseUrl}/oauth/userinfo`,
    revocation_endpoint: `${baseUrl}/oauth/revoke`,
    introspection_endpoint: `${baseUrl}/oauth/introspect`,
    jwks_uri: `${baseUrl}/oauth/.well-known/jwks.json`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    subject_types_supported: ["public"],
    id_token_signing_alg_values_supported: ["HS256"],
    scopes_supported: ["openid", "email", "profile", "read"],
    token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic"],
    claims_supported: [
      "iss",
      "sub", 
      "aud",
      "exp",
      "iat",
      "email",
      "name",
      "preferred_username"
    ],
    code_challenge_methods_supported: ["S256"]
  })
})


function oauthLoginHtml(clientName: string, clientId: string, redirectUri: string, scope: string, state: string, errorText?: string): string {
  const showError = errorText ? 'block' : 'none';

  return `
    <!DOCTYPE html>
    <html lang="zh">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>OAuth 授权 - ${clientName}</title>
        <style>
            :root {
                --font-family: "Inter", sans-serif;
                --color-primary: #2491ff;
                --color-primary-20: #1a3b5d;
                --color-primary-10: #182f45;
                --color-secondary: #bbdcf8;
                --color-base: #151617;
                --color-0: #1b1d21;
                --color-1: #242527;
                --color-2: #303235;
                --color-3: #5b5f66;
                --color-white: #ffffff;
                --color-success: #66d092;
                --color-warning: #ffbd6f;
                --color-danger: #ff4a50;
                --color-muted: #a1a2a2;
                --gradient-primary-horizontal: linear-gradient(270deg, #3097ff 0%, #0051a2 100%);
                --shadow-glow-soft: 0px 0px 10px 5px rgba(36, 145, 255, 0.2);
                --shadow-glow-strong: 0px 0px 20px 5px rgba(36, 145, 255, 0.4);
                --radius-big: 12px;
                --radius-small: 8px;
                --spacing-xs: 4px;
                --spacing-s: 8px;
                --spacing-m: 16px;
                --spacing-l: 24px;
                --spacing-xl: 32px;
            }

            * {
                margin: 0;
                padding: 0;
                box-sizing: border-box;
            }

            body {
                font-family: var(--font-family);
                background: var(--color-base);
                min-height: 100vh;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: var(--spacing-l);
                line-height: 1.6;
                color: var(--color-white);
            }

            .auth-container {
                background: var(--color-0);
                border-radius: var(--radius-big);
                box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3);
                padding: var(--spacing-xl);
                width: 100%;
                max-width: 440px;
                border: 1px solid var(--color-1);
            }

            .logo-section {
                text-align: center;
                margin-bottom: var(--spacing-xl);
            }

            .logo {
                width: 60px;
                height: 60px;
                background: var(--gradient-primary-horizontal);
                border-radius: var(--radius-big);
                display: inline-flex;
                align-items: center;
                justify-content: center;
                color: var(--color-white);
                font-size: 24px;
                font-weight: bold;
                margin-bottom: var(--spacing-m);
                box-shadow: var(--shadow-glow-soft);
            }

            .client-description {
              text-align: center;
              color: var(--color-muted);
              font-size: 15px;
              margin-bottom: var(--spacing-xl);
              line-height: 1.4;
              opacity: 0.9;
            }

            .form-group {
                margin-bottom: var(--spacing-l);
                position: relative;
            }

            label {
                display: block;
                font-weight: 500;
                color: var(--color-white);
                margin-bottom: var(--spacing-s);
                font-size: 14px;
                transition: all 0.2s ease;
            }

            .input-wrapper {
                position: relative;
            }

            input[type="email"], input[type="password"], input[type="text"] {
                width: 100%;
                padding: var(--spacing-m);
                border: 2px solid var(--color-3);
                border-radius: var(--radius-small);
                font-size: 16px;
                transition: all 0.3s ease;
                background: var(--color-1);
                color: var(--color-white);
            }

            input[type="email"]:focus, input[type="password"]:focus, input[type="text"]:focus {
                outline: none;
                border-color: var(--color-primary);
                box-shadow: var(--shadow-glow-soft);
                transform: translateY(-2px);
            }

            input[type="email"]:valid, input[type="password"]:valid, input[type="text"]:valid {
                border-color: var(--color-success);
            }

            .input-icon {
                position: absolute;
                right: var(--spacing-m);
                top: 50%;
                transform: translateY(-50%);
                color: var(--color-muted);
                font-size: 18px;
            }

            .password-toggle {
                cursor: pointer;
                color: var(--color-primary);
                transition: color 0.2s ease;
            }

            .password-toggle:hover {
                color: var(--color-secondary);
            }

            .btn-primary {
                width: 100%;
                padding: var(--spacing-m);
                background: var(--gradient-primary-horizontal);
                color: var(--color-white);
                border: none;
                border-radius: var(--radius-small);
                font-size: 16px;
                font-weight: 600;
                cursor: pointer;
                transition: all 0.3s ease;
                position: relative;
                overflow: hidden;
                margin-bottom: var(--spacing-l);
            }

            .btn-primary::before {
                content: '';
                position: absolute;
                top: 0;
                left: -100%;
                width: 100%;
                height: 100%;
                background: linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent);
                transition: left 0.5s;
            }

            .btn-primary:hover {
                transform: translateY(-2px);
                box-shadow: var(--shadow-glow-strong);
            }

            .btn-primary:hover::before {
                left: 100%;
            }

            .btn-primary:active {
                transform: translateY(0);
            }

      .btn-primary:disabled {
        opacity: 0.6;
        cursor: not-allowed;
        transform: none;
      }

      .loading {
                display: none;
                width: 20px;
                height: 20px;
                border: 2px solid var(--color-white);
                border-top: 2px solid transparent;
                border-radius: 50%;
                animation: spin 1s linear infinite;
            }

            @keyframes spin {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
            }

            .error-message {
                background: rgba(255, 74, 80, 0.1);
                border: 1px solid rgba(255, 74, 80, 0.2);
                color: var(--color-danger);
                padding: var(--spacing-m);
                border-radius: var(--radius-small);
                font-size: 14px;
                margin-bottom: var(--spacing-l);
                display: ${showError};
            }

      @media (max-width: 480px) {
        .auth-container {
          padding: var(--spacing-l);
          margin: var(--spacing-m);
        }
      }
        </style>
    </head>
    <body>
        <div class="auth-container">
            <div class="logo-section">
                <div class="logo">
                    <img src="https://mojotv.cn/_next/static/media/apple-touch-icon.094260fc.png" alt="Logo" style="width: 100%; height: 100%; object-fit: contain;">
                </div>
            </div>

       
      <p class="client-description">
        ${clientName} 请求访问,
        您在 control.mojotv.cn 的IoT设备信息和用户Email，以便为您提供相关服务和功能。
        <br>
        ${scope ? `请求的权限：${scope}` : '此应用未请求额外权限。'}
      </p>
         

            <div class="error-message" id="errorMessage">${errorText}</div>

            <form action="/oauth/authorize" method="POST" id="authForm">
                <input type="hidden" name="client_id" value="${clientId}">
                <input type="hidden" name="redirect_uri" value="${redirectUri}">
                <input type="hidden" name="scope" value="${scope}">
                ${state ? `<input type="hidden" name="state" value="${state}">` : ''}

                <div class="form-group">
                    <label for="email">邮箱地址</label>
                    <div class="input-wrapper">
                        <input type="email" id="email" name="email" required
                               placeholder="输入您的邮箱地址">
                        <span class="input-icon">✉️</span>
                    </div>
                </div>

                <div class="form-group">
                    <label for="password">密码</label>
                    <div class="input-wrapper">
                        <input type="password" id="password" name="password" required
                               placeholder="输入您的密码">
                        <span class="input-icon password-toggle" onclick="togglePassword()">👁️</span>
                    </div>
                </div>

                <button type="submit" class="btn-primary" id="submitBtn">
                    <span id="btnText">授权 ${clientName}</span>
                    <div class="loading" id="loading"></div>
                </button>

            </form>
        </div>

        <script>
            function togglePassword() {
                const passwordInput = document.getElementById('password');
                const toggleIcon = document.querySelector('.password-toggle');

                if (passwordInput.type === 'password') {
                    passwordInput.type = 'text';
                    toggleIcon.textContent = '🙈';
                } else {
                    passwordInput.type = 'password';
                    toggleIcon.textContent = '👁️';
                }
            }

            // Form validation and UX improvements
            document.getElementById('authForm').addEventListener('submit', function(e) {
                const submitBtn = document.getElementById('submitBtn');
                const btnText = document.getElementById('btnText');
                const loading = document.getElementById('loading');
                const errorMessage = document.getElementById('errorMessage');

                // Hide any previous errors
                errorMessage.style.display = 'none';

                // Show loading state
                submitBtn.disabled = true;
                btnText.style.display = 'none';
                loading.style.display = 'inline-block';
            });

            // Input focus effects
            document.querySelectorAll('input').forEach(input => {
                input.addEventListener('focus', function() {
                    this.closest('.form-group').classList.add('focused');
                });

                input.addEventListener('blur', function() {
                    if (!this.value) {
                        this.closest('.form-group').classList.remove('focused');
                    }
                });
            });

            // Auto-focus first input
            window.addEventListener('load', function() {
                document.getElementById('email').focus();
            });
        </script>
    </body>
    </html>
    `

}
const COOKE_KEY_ERROR_MSG = 'error_msg'
const COOKE_TTL = 300

// Authorization endpoint - redirect users here to start OAuth flow
oauth.get('/authorize', async (c) => {
  const clientId = c.req.query('client_id') || ''
  const redirectUri = c.req.query('redirect_uri') || ''
  const responseType = c.req.query('response_type') || 'code'
  const scope = c.req.query('scope') || 'read'
  const state = c.req.query('state') || ''
  let errorDescription = getCookie(c, COOKE_KEY_ERROR_MSG)
  errorDescription && deleteCookie(c, COOKE_KEY_ERROR_MSG)
  try {
    if (!clientId || !redirectUri || responseType !== 'code') {
      errorDescription = '缺少或无效的必需参数'
      return c.html(oauthLoginHtml("错误oAuth2客户端", clientId, redirectUri, scope, state, errorDescription))
    }

    // Validate client
    const client = await db().oAuthClientGet(clientId)
    if (!client) {
      errorDescription = '未知的客户端,请在浏览器中输入正确的client_id参数'
      return c.html(oauthLoginHtml("错误oAuth2客户端", clientId, redirectUri, scope, state, errorDescription))
    }

    // Validate client redirect URI
    if (!(await db().oAuthRedirectUriValidate(client, redirectUri))) {
      errorDescription = '无效的重定向URI,请在浏览器中输入正确的redirect_uri参数或者正确的client_id'
      return c.html(oauthLoginHtml(client.name, clientId, redirectUri, scope, state, errorDescription))
    }
    // Return HTML authorization form
    return c.html(oauthLoginHtml(client.name, clientId, redirectUri, scope, state, errorDescription))
  } catch (e: any) {
    console.error('Authorization error:', e)
    errorDescription = '未知错误:' + e.message
    return c.html(oauthLoginHtml("", clientId, redirectUri, scope, state, errorDescription))
  }
})

// Authorization endpoint - POST to authorize and get code
oauth.post('/authorize', async (c) => {
  let body
  const contentType = c.req.header('content-type') || ''
  if (contentType.includes('application/json')) {
    body = await c.req.json()
  } else if (contentType.includes('application/x-www-form-urlencoded')) {
    body = await c.req.parseBody({ dot: true })
  } else {
    return c.json({
      error: 'unsupported_content_type',
      error_description: 'Content-Type must be application/json or application/x-www-form-urlencoded'
    }, 415)
  }
  const { email, password, client_id, redirect_uri, scope = 'read', state } = body
  const authorizeURL = `/oauth/authorize?client_id=${client_id}&redirect_uri=${redirect_uri}&scope=${scope}&state=${state}`
  try {

    // Validate required parameters
    if (!client_id || !redirect_uri || !email || !password) {
      setCookie(c, COOKE_KEY_ERROR_MSG, '缺少必需的参数', { maxAge: COOKE_TTL })
      return c.redirect(authorizeURL, 302)
    }

    // Validate client
    const client = await db().oAuthClientGet(client_id)//OAuthService.findClient(client_id)
    if (!client) {
      setCookie(c, COOKE_KEY_ERROR_MSG, '未知的客户端,client_id = : ' + client_id, { maxAge: COOKE_TTL })
      return c.redirect(authorizeURL, 302)
    }

    // Validate redirect URI
    if (!(await db().oAuthRedirectUriValidate(client, redirect_uri))) {
      setCookie(c, COOKE_KEY_ERROR_MSG, '无效的重定向URI,redirect_uri = : ' + redirect_uri, { maxAge: COOKE_TTL })
      return c.redirect(authorizeURL, 302)
    }

    // Authenticate user
    const user = await db().authUserValidate(email, password)
    if (!user) {
      // For user authentication errors, set cookies and redirect
      setCookie(c, COOKE_KEY_ERROR_MSG, '用户名或者密码错误', { maxAge: COOKE_TTL })
      return c.redirect(authorizeURL, 302)
    }

    // Parse scope into array
    const scopes = scope ? scope.split(' ').filter((s: string) => s.length > 0) : ['read']

    // Generate authorization code
    const code = await db().oAuthCodeGenerate(client_id, user.id, redirect_uri, scopes)

    // Build redirect URL with authorization code
    const redirectUrl = new URL(redirect_uri)
    redirectUrl.searchParams.set('code', code)
    if (state) {
      redirectUrl.searchParams.set('state', state)
    }
    deleteCookie(c, COOKE_KEY_ERROR_MSG)
    console.debug('Redirecting to:', redirectUrl.toString())
    // OAuth 2.0 spec requires redirect response, not JSON
    return c.redirect(redirectUrl.toString(), 302)
  } catch (error: any) {
    console.error('Error during OAuth flow:', error)
    setCookie(c, COOKE_KEY_ERROR_MSG, '发生错误，请重试' + error.message, { maxAge: COOKE_TTL })
    return c.redirect(authorizeURL, 302)
  }
})

// Token endpoint - exchange authorization code for access token
// /oauth/token?client_id=2966db0d-459b-4dda-a17d-ccc20bf0424d&grant_type=authorization_code&client_secret=ae3d9d7ff73fff53aba066d1bc7affb63868df23a4ad3af99c9396c287f0e1b6&redirect_uri=https%3A%2F%2Fxiaodu-dbp.baidu.com%2Fsaiya%2Fauth%2F75fd471cda6d3a058afe14e65e1caad5&dueros_uid=b10ec58f6e66657b2ece0bdf8324eef6&open_id=00d59e8c22f6afc33541a71910147b6cef47dfa1cfdab393e5106f10d1018297&code=473a4255-2d3e-4131-9941-83a620b90ce2 200 4ms
oauth.post('/token', async (c) => {
  try {
    let body
    const contentType = c.req.header('content-type') || ''

    // Handle different content types
    if (contentType.includes('application/json')) {
      body = await c.req.json()
    } else if (contentType.includes('application/x-www-form-urlencoded')) {
      body = await c.req.parseBody({ dot: true })
    } else {
      // baidu duerOS uses url query parameters
      body = {
        grant_type: c.req.query('grant_type'),
        code: c.req.query('code'),
        redirect_uri: c.req.query('redirect_uri'),
        client_id: c.req.query('client_id'),
        client_secret: c.req.query('client_secret'),
        refresh_token: c.req.query('refresh_token'),
        open_id: c.req.query('open_id') || '',// Optional for DuerOS but not used
        dueros_uid: c.req.query('dueros_uid') || ''//Opional for DuerOS
      }
    }
    console.error("token.body",JSON.stringify(body))
    const { grant_type, code, redirect_uri, client_id, client_secret, refresh_token, dueros_uid, open_id } = body

    if (grant_type === 'authorization_code') {
      // Validate required parameters
      if (!code || !client_id || !client_secret) {
        return c.json({
          error: 'invalid_request',
          error_description: 'Missing required parameters'
        }, 400)
      }

      // Validate client credentials
      if (!(await db().oAuthClientValidate(client_id, client_secret))) {
        return c.json({
          error: 'invalid_client',
          error_description: 'Invalid client credentials'
        }, 401)
      }

      // Validate and consume authorization code
      const authCode = await db().oAuthCodeValidate(code, client_id)
      if (!authCode) {
        return c.json({
          error: 'invalid_grant',
          error_description: 'Invalid or expired authorization code'
        }, 400)
      }

      // Validate redirect URI
      if (authCode.redirectUri !== redirect_uri) {
        return c.json({
          error: 'invalid_grant',
          error_description: 'Redirect URI mismatch'
        }, 400)
      }

      // Generate tokens
      const accessToken = await db().oAuthAccessTokenGenerate(authCode.userId, client_id, authCode.scope)
      const refreshTokenObj = await db().oAuthRefreshTokenGenerate(authCode.userId, client_id)

      // Prepare response
      const tokenResponse: any = {
        access_token: accessToken.token,
        token_type: 'Bearer',
        expires_in: Math.floor((accessToken.expiresAt.getTime() - Date.now()) / 1000),
        refresh_token: refreshTokenObj.token,
        scope: accessToken.scope.join(' ')
      }

      // Include ID token if openid scope is requested
      if (accessToken.scope.includes('openid')) {
        const user = await db().userById(authCode.userId)
        if (user) {
          const baseUrl = new URL(c.req.url).origin
          const idToken = generateIDToken({
            user,
            clientId: client_id,
            issuer: baseUrl,
            expiresIn: 3600 // 1 hour
          })
          tokenResponse.id_token = idToken
        }
      }

      return c.json(tokenResponse)

    } else if (grant_type === 'refresh_token') {
      // Refresh token flow
      if (!refresh_token || !client_id || !client_secret) {
        return c.json({
          error: 'invalid_request',
          error_description: 'Missing required parameters'
        }, 400)
      }

      // Validate client credentials
      if (!(await db().oAuthClientValidate(client_id, client_secret))) {
        return c.json({
          error: 'invalid_client',
          error_description: 'Invalid client credentials'
        }, 401)
      }

      // Validate refresh token
      const refreshTokenObj = await db().oAuthRefreshTokenValidate(refresh_token)
      if (!refreshTokenObj || refreshTokenObj.clientId !== client_id) {
        return c.json({
          error: 'invalid_grant',
          error_description: 'Invalid refresh token'
        }, 400)
      }

      // Generate new access token
      const accessToken = await db().oAuthAccessTokenGenerate(refreshTokenObj.userId, client_id)

      return c.json({
        access_token: accessToken.token,
        token_type: 'Bearer',
        expires_in: Math.floor((accessToken.expiresAt.getTime() - Date.now()) / 1000),
        scope: accessToken.scope.join(' ')
      })

    } else {
      return c.json({
        error: 'unsupported_grant_type',
        error_description: 'Grant type not supported'
      }, 400)
    }
  } catch (error) {
    console.error('Token error:', error)
    return c.json({
      error: 'server_error',
      error_description: 'Internal server error'
    }, 500)
  }
})

// Token introspection endpoint
oauth.post('/introspect', async (c) => {
  try {
    let body
    const contentType = c.req.header('content-type') || ''

    // Handle different content types
    if (contentType.includes('application/json')) {
      body = await c.req.json()
    } else if (contentType.includes('application/x-www-form-urlencoded')) {
      body = await c.req.parseBody({ dot: true })
    } else {
      // If no content-type specified, try to parse as form data first, then JSON
      try {
        body = await c.req.parseBody({ dot: true })
      } catch {
        try {
          body = await c.req.json()
        } catch {
          // Also check query parameters as fallback
          body = {
            token: c.req.query('token'),
            client_id: c.req.query('client_id'),
            client_secret: c.req.query('client_secret')
          }
        }
      }
    }

    const { token, client_id, client_secret } = body

    if (!token || !client_id || !client_secret) {
      return c.json({
        error: 'invalid_request',
        error_description: 'Missing required parameters'
      }, 400)
    }

    // Validate client credentials
    if (!(await db().oAuthClientValidate(client_id, client_secret))) {
      return c.json({
        error: 'invalid_client',
        error_description: 'Invalid client credentials'
      }, 401)
    }

    // Check if token is valid
    const accessToken = await db().oAuthAccessTokenValidate(token)

    if (!accessToken) {
      return c.json({
        active: false
      })
    }

    return c.json({
      active: true,
      scope: accessToken.scope.join(' '),
      client_id: accessToken.clientId,
      username: accessToken.userId,
      exp: Math.floor(accessToken.expiresAt.getTime() / 1000)
    })
  } catch (error) {
    console.error('Introspection error:', error)
    return c.json({
      error: 'server_error',
      error_description: 'Internal server error'
    }, 500)
  }
})

// UserInfo endpoint for OIDC - returns user profile information
oauth.get('/userinfo', async (c) => {
  try {
    // Get access token from Authorization header
    const authHeader = c.req.header('Authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({
        error: 'invalid_request',
        error_description: 'Missing or invalid Authorization header'
      }, 401)
    }

    const token = authHeader.substring(7) // Remove "Bearer " prefix

    // Validate access token
    const accessToken = await db().oAuthAccessTokenValidate(token)
    if (!accessToken) {
      return c.json({
        error: 'invalid_token',
        error_description: 'Invalid or expired access token'
      }, 401)
    }

    // Get user information
    const user = await db().userById(accessToken.userId)
    if (!user) {
      return c.json({
        error: 'invalid_token',
        error_description: 'User not found'
      }, 401)
    }

    // Return user info in OIDC format
    return c.json({
      sub: user.id,
      email: user.email,
      name: user.email, // Using email as name since no separate name field
      preferred_username: user.email,
      email_verified: true
    })
  } catch (error) {
    console.error('UserInfo error:', error)
    return c.json({
      error: 'server_error',
      error_description: 'Internal server error'
    }, 500)
  }
})

// Token revocation endpoint
oauth.post('/revoke', async (c) => {
  try {
    let body
    const contentType = c.req.header('content-type') || ''

    // Handle different content types
    if (contentType.includes('application/json')) {
      body = await c.req.json()
    } else if (contentType.includes('application/x-www-form-urlencoded')) {
      body = await c.req.parseBody({ dot: true })
    } else {
      // If no content-type specified, try to parse as form data first, then JSON
      try {
        body = await c.req.parseBody({ dot: true })
      } catch {
        try {
          body = await c.req.json()
        } catch {
          // Also check query parameters as fallback
          body = {
            token: c.req.query('token'),
            client_id: c.req.query('client_id'),
            client_secret: c.req.query('client_secret')
          }
        }
      }
    }

    const { token, client_id, client_secret } = body

    if (!token || !client_id || !client_secret) {
      return c.json({
        error: 'invalid_request',
        error_description: 'Missing required parameters'
      }, 400)
    }

    // Validate client credentials
    if (!(await db().oAuthClientValidate(client_id, client_secret))) {
      return c.json({
        error: 'invalid_client',
        error_description: 'Invalid client credentials'
      }, 401)
    }

    // Revoke the token
    const revoked = await db().oAuthTokenRevoke(token)

    return c.json({
      revoked: revoked
    })
  } catch (error) {
    console.error('Revocation error:', error)
    return c.json({
      error: 'server_error',
      error_description: 'Internal server error'
    }, 500)
  }
})

export default oauth
