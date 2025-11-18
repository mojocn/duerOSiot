import type { Context as HonoContext } from 'hono'
import type { AdminUser } from './index'

// Extend Hono context with our custom variables
export interface Context extends HonoContext {
  get(key: 'userId'): string
  get(key: 'clientId'): string
  get(key: 'scope'): string[]
  get(key: 'adminUser'): AdminUser
  get(key: 'adminUserId'): string
  get(key: 'adminRole'): string
  set(key: 'userId', value: string): void
  set(key: 'clientId', value: string): void
  set(key: 'scope', value: string[]): void
  set(key: 'adminUser', value: AdminUser): void
  set(key: 'adminUserId', value: string): void
  set(key: 'adminRole', value: string): void
}
