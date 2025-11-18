import type { Context, Next } from 'hono'
import type { AdminUser } from '../types'
import { db } from '../services/redis'

type Variables = {
  userId: string
  clientId: string
  scope: string[]
  adminUser: AdminUser
  adminUserId: string
  adminRole: string
}

export const adminAuthMiddleware = async (c: Context<{ Variables: Variables }>, next: Next) => {
  const authHeader = c.req.header('Authorization')
  if (!authHeader) {
    return c.json({ error: 'Authorization header missing' }, 401)
  }

  const token = authHeader.replace('Bearer ', '')
  if (!token) {
    return c.json({ error: 'Admin token missing' }, 401)
  }

  const adminUser = await db().oAuthAdminTokenValidate(token)
  if (!adminUser) {
    return c.json({ error: 'Invalid or expired admin token' }, 401)
  }

  // Add admin user info to context
  c.set('adminUser', adminUser)
  c.set('adminUserId', adminUser.id)
  c.set('adminRole', adminUser.role)
  
  await next()
}

export const superAdminMiddleware = async (c: Context<{ Variables: Variables }>, next: Next) => {
  const adminRole = c.get('adminRole')
  if (adminRole !== 'super_admin') {
    return c.json({ error: 'Super admin access required' }, 403)
  }
  await next()
}
