import type { Context, Next } from 'hono'
import { db } from '../services/redis'

export const authMiddleware = async (c: Context, next: Next) => {
  const authHeader = c.req.header('Authorization')
  
  if (!authHeader) {
    return c.json({ error: 'Authorization header missing' }, 401)
  }

  const token = authHeader.replace('Bearer ', '')
  
  if (!token) {
    return c.json({ error: 'Access token missing' }, 401)
  }

  const accessToken = await db().oAuthAccessTokenValidate(token)
  
  if (!accessToken) {
    return c.json({ error: 'Invalid or expired access token' }, 401)
  }

  // Add user and token info to context
  c.set('userId', accessToken.userId)
  c.set('clientId', accessToken.clientId)
  c.set('scope', accessToken.scope)
  
  await next()
}
