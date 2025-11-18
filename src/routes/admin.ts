import { Hono } from 'hono'
import { db } from '../services/redis'
import { adminAuthMiddleware, superAdminMiddleware } from '../middleware/admin'
import type { CreateOAuthClientRequest, UpdateOAuthClientRequest, AdminUser } from '../types'
import { config } from '../types/const'

type Variables = {
  userId: string
  clientId: string
  scope: string[]
  adminUser: AdminUser
  adminUserId: string
  adminRole: string
}

const adminRoutes = new Hono<{ Variables: Variables }>()

/**
 * Admin authentication endpoint
 * POST /admin/auth
 */
adminRoutes.post('/auth', async (c) => {
  try {
    const { email, password } = await c.req.json()

    if (!email || !password) {
      return c.json({ error: 'Email and password required' }, 400)
    }

    // This is a simplified implementation
    // In production, you'd want proper admin user authentication
    if (email === config.adminEmail && password === config.adminPassword) {
      const adminToken = await db().oAuthAdminTokenGenerate(email)

      if (!adminToken) {
        return c.json({ error: 'Failed to create admin session' }, 500)
      }

      return c.json({
        token: adminToken,
        message: 'Admin authentication successful'
      })
    }

    return c.json({ error: 'Invalid credentials' }, 401)
  } catch (error) {
    console.error('Admin auth error:', error)
    return c.json({ error: 'Authentication failed' }, 500)
  }
})

/**
 * Create OAuth client
 * POST /admin/clients
 */
adminRoutes.post('/clients', adminAuthMiddleware, async (c) => {
  try {
    const adminUserId = c.get('adminUserId')
    const request: CreateOAuthClientRequest = await c.req.json()

    // Validate required fields
    if (!request.name || !request.redirectUris || request.redirectUris.length === 0) {
      return c.json({
        error: 'Name and at least one redirect URI are required'
      }, 400)
    }

    // Validate redirect URIs
    for (const uri of request.redirectUris) {
      try {
        new URL(uri)
      } catch {
        return c.json({
          error: `Invalid redirect URI: ${uri}`
        }, 400)
      }
    }

    const client = await db().oAuthClientCreate(request, adminUserId)

    return c.json({
      message: 'OAuth client created successfully',
      client
    }, 201)
  } catch (error) {
    console.error('Error creating OAuth client:', error)
    return c.json({ error: 'Failed to create OAuth client' }, 500)
  }
})

/**
 * List OAuth clients
 * GET /admin/clients
 */
adminRoutes.get('/clients',/* adminAuthMiddleware, */ async (c) => {
  try {


    const result = await db().oAuthClientList()

    return c.json(result)
  } catch (error) {
    console.error('Error listing OAuth clients:', error)
    return c.json({ error: 'Failed to list OAuth clients' }, 500)
  }
})

/**
 * Get OAuth client by ID
 * GET /admin/clients/:clientId
 */
adminRoutes.get('/clients/:clientId', adminAuthMiddleware, async (c) => {
  try {
    const clientId = c.req.param('clientId')
    const client = await db().oAuthClientGet(clientId)

    if (!client) {
      return c.json({ error: 'OAuth client not found' }, 404)
    }

    return c.json({ client })
  } catch (error) {
    console.error('Error getting OAuth client:', error)
    return c.json({ error: 'Failed to get OAuth client' }, 500)
  }
})

/**
 * Update OAuth client
 * PUT /admin/clients/:clientId
 */
adminRoutes.put('/clients/:clientId', adminAuthMiddleware, async (c) => {
  try {
    const clientId = c.req.param('clientId')
    const request: UpdateOAuthClientRequest = await c.req.json()

    // Validate redirect URIs if provided
    if (request.redirectUris) {
      if (request.redirectUris.length === 0) {
        return c.json({
          error: 'At least one redirect URI is required'
        }, 400)
      }

      for (const uri of request.redirectUris) {
        try {
          new URL(uri)
        } catch {
          return c.json({
            error: `Invalid redirect URI: ${uri}`
          }, 400)
        }
      }
    }

    const client = await db().oAuthClientUpdate(clientId, request)

    if (!client) {
      return c.json({ error: 'OAuth client not found' }, 404)
    }

    return c.json({
      message: 'OAuth client updated successfully',
      client
    })
  } catch (error) {
    console.error('Error updating OAuth client:', error)
    return c.json({ error: 'Failed to update OAuth client' }, 500)
  }
})

/**
 * Delete OAuth client
 * DELETE /admin/clients/:clientId
 */
adminRoutes.delete('/clients/:clientId', adminAuthMiddleware, superAdminMiddleware, async (c) => {
  try {
    const clientId = c.req.param('clientId')
    const success = await db().oAuthClientDelete(clientId)

    if (!success) {
      return c.json({ error: 'OAuth client not found' }, 404)
    }

    return c.json({
      message: 'OAuth client deleted successfully'
    })
  } catch (error) {
    console.error('Error deleting OAuth client:', error)
    return c.json({ error: 'Failed to delete OAuth client' }, 500)
  }
})





export default adminRoutes
