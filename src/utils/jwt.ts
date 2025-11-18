import jwt from 'jsonwebtoken'
import { UKey } from '../types'

interface IDTokenClaims {
  iss: string // issuer
  sub: string // subject (user id)
  aud: string // audience (client id)
  exp: number // expiration time
  iat: number // issued at
  email: string
  name: string
  preferred_username: string
  email_verified: boolean
}

interface IDTokenOptions {
  user: UKey
  clientId: string
  issuer: string
  expiresIn?: string | number
}

// Use a default secret if not provided in config
const jwtSecret = process.env.PASSWORD_SALT || 'your-secret-key-change-this-in-production'

export function generateIDToken(options: IDTokenOptions): string {
  const { user, clientId, issuer, expiresIn = '1h' } = options
  
  const now = Math.floor(Date.now() / 1000)
  const exp = typeof expiresIn === 'number' 
    ? now + expiresIn 
    : now + 3600 // 1 hour default

  const claims: IDTokenClaims = {
    iss: issuer,
    sub: user.id,
    aud: clientId,
    exp,
    iat: now,
    email: user.email,
    name: user.email, // Using email as name since no separate name field
    preferred_username: user.email,
    email_verified: true
  }

  return jwt.sign(claims, jwtSecret, {
    algorithm: 'HS256'
  })
}

export function verifyIDToken(token: string): IDTokenClaims | null {
  try {
    const decoded = jwt.verify(token, jwtSecret, {
      algorithms: ['HS256']
    }) as IDTokenClaims
    
    return decoded
  } catch (error) {
    console.error('Error verifying ID token:', error)
    return null
  }
}

// JWKS endpoint for public key discovery (for HS256, this is informational)
export function getJWKS() {
  return {
    keys: [
      {
        kty: "oct", // Key type: symmetric
        use: "sig", // Use: signature
        kid: "default", // Key ID
        alg: "HS256" // Algorithm
        // Note: For HMAC, we don't expose the actual key value
      }
    ]
  }
}