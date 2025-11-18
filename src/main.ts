import 'dotenv/config'
import { Hono } from 'hono'
import { serve } from '@hono/node-server'
import { logger } from 'hono/logger'
import { prettyJSON } from 'hono/pretty-json'
import oauthRoutes from './routes/oauth'
import protectedRoutes from './routes/protected'
import adminRoutes from './routes/admin'
import { authMiddleware } from './middleware/auth'
import { db } from './services/redis'
import type { AdminUser } from './types'
import { config } from './types/const'
import iotProvider from './routes/iot'
import mcpSvr from './routes/mcp'

type Variables = {
  userId: string
  clientId: string
  scope: string[]
  adminUser: AdminUser
  adminUserId: string
  adminRole: string
}

const app = new Hono<{ Variables: Variables }>()

// Middleware
app.use('*', logger())
app.use('*', prettyJSON())


// Public routes
app.get('/', (c) => {

  return c.json({
    message: 'integration with IoT cloud',
    version: '1.0.0',
    endpoints: {
      oauth: '/oauth',
      iot: '/iot',
      admin: '/admin'
    }
  })
})

// Permanent redirect to external signup page
app.get('/register', (c) => c.redirect('https://xxxx.xxxx.cn/#/Signup', 301))

app.get('/robots.txt', (c) => {
  return c.text(
    `User-agent: *
Disallow: /
`
  )
})


// OAuth 2.0 routes
app.route('/oauth', oauthRoutes)
// Admin routes (OAuth client management)
app.route('/admin', adminRoutes)

app.route('/iot', iotProvider)
app.route('/mcp',mcpSvr)

// Protected API routes
app.use('/api/*', authMiddleware)
app.route('/api', protectedRoutes)

// Error handling
app.onError((err, c) => {
  console.error('Error:', err)
  return c.json({
    error: 'Internal Server Error',
    message: err.message
  }, 500)
})

// 404 handler
app.notFound((c) => {
  //visit ip
  return c.json({
    error: 'Not Found',
    message: 'The requested resource was not found'
  }, 404)
})


// Initialize Redis connection and auth services before starting server
async function startServer() {
  const port = config.port
  try {
    db()
    console.log(`🚀 Server is running on port ${port}`)

    serve({
      fetch: app.fetch,
      port
    })
  } catch (error) {
    console.error('❌ Failed to start server:', error)
    process.exit(1)
  }
}

// Graceful shutdown
const gracefulShutdown = async (signal: string) => {
  console.log(`\n🛑 Received ${signal}, shutting down server...`)
  try {
    await db().disconnect()
    console.log('✅ All Redis connections closed successfully')
    process.exit(0)
  } catch (error) {
    console.error('❌ Error during shutdown:', error)
    process.exit(1)
  }
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'))
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'))

startServer()

export default app
