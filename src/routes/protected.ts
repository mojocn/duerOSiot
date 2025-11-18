import { Hono } from 'hono'
import { db } from '../services/redis'

type Variables = {
  userId: string
  clientId: string
  scope: string[]
}

const protectedRoutes = new Hono<{ Variables: Variables }>()

// Get user profile (protected endpoint)
protectedRoutes.get('/profile', async (c) => {
  try {
    const userId = c.get('userId')
    const user = await db().userById(userId)

    if (!user) {
      return c.json({ error: 'User not found' }, 404)
    }

    return c.json({
      profile: {
        id: user.id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt
      }
    })
  } catch (error) {
    console.error('Profile error:', error)
    return c.json({ error: 'Internal server error' }, 500)
  }
})

// Get user data (protected endpoint)
protectedRoutes.get('/data', async (c) => {
  try {
    const userId = c.get('userId')
    const clientId = c.get('clientId')
    const scope = c.get('scope')

    return c.json({
      message: 'Protected data accessed successfully',
      user_id: userId,
      client_id: clientId,
      scope: scope,
      data: {
        timestamp: new Date().toISOString(),
        sample_data: 'This is protected user data'
      }
    })
  } catch (error) {
    console.error('Data error:', error)
    return c.json({ error: 'Internal server error' }, 500)
  }
})

// Health check for protected API
protectedRoutes.get('/health', async (c) => {
  const userId = c.get('userId')
  const scope = c.get('scope')

  return c.json({
    status: 'healthy',
    authenticated: true,
    user_id: userId,
    scope: scope,
    timestamp: new Date().toISOString()
  })
})

export default protectedRoutes
