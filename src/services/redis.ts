import { Cluster, Redis } from 'ioredis'
import { config } from '../types/const'
import { AccessToken, AdminUser, CreateOAuthClientRequest, DeviceInfo, DeviceStatus, OAuthClient, OAuthCode, PKey, RefreshToken, UKey, UpdateOAuthClientRequest } from '../types'
import { createHash, randomBytes } from 'node:crypto';
import { randomUUID } from 'node:crypto'

const REDIS_KEYS = {
  OAUTH_CLIENT: 'oauth:client',
  OAUTH_CODE: 'oauth:code',
  OAUTH_ACCESS_TOKEN: 'oauth:access_token',
  OAUTH_REFRESH_TOKEN: 'oauth:refresh_token',
  OAUTH_ADMIN_USER: 'oauth:admin:user',//admin for OAuth clients
  OAUTH_ADMIN_TOKEN: 'oauth:admin:token',//admin for OAuth clients


  DBRC_D(deviceIdDecimal: number | string) {
    return `d:${deviceIdDecimal}`
  },
  DBRC_U(userID: number | string) {
    return `u:${userID}`
  },
  DBRC_P(email: string) {
    return `p:${decodeURIComponent(email.trim())}`
  },

  DBR_USER_DEVICES: (userId: string | number) => `USR:${userId}:DEVICES`, // eg USR:6:DEVICES on dbr localhost:6379 db 1
  DBR_USER_DUEROS_OPEN_UID: (userId: string | number) => `USR:${userId}:DUEROS_OPEN_UID`, // eg USR:6:DUEROS_OPEN_UID on dbr localhost:6379 db 1
  DBR_DEVICE_STATUS_LATEST: (hexId: string) => `DEVICE_STATUS_LATEST:${hexId}`,

  DBR0_DEVICE_STATUS: (decimalId: number | string) => `DEV:${decimalId}:STATUS`
}

function generateClientSecret(): string {
  return randomBytes(32).toString('hex')
}

function mojotvPwdHash(sha1HashPassword: string): string {
  if (!/^[a-f0-9]{40}$/.test(sha1HashPassword)) {
    sha1HashPassword = createHash('sha1').update(sha1HashPassword).digest('hex')
  }
  // const PASSWORD_SALT = '9,Gv)?M}<!oL|A4';//used in control.mojotv.cn
  const PASSWORD_SALT = config.passwordSalt; //used by php in api2.mojotv.cn
  const hashedPassword = createHash('sha256')
    .update(PASSWORD_SALT + sha1HashPassword)
    .digest('hex');
  return hashedPassword
}




class Database {
  private dbr: Redis
  private dbr0: Redis
  private dbrc: Cluster

  constructor(addresses: string) {
    if (!addresses.includes(',')) {
      throw new Error('Invalid Redis cluster addresses')
    }
    const nodes = addresses.split(',').map(node => {
      const [host, port] = node.trim().split(':')
      return { host, port: parseInt(port) || 6380 }
    })
    this.dbrc = new Cluster(nodes)
    this.dbr = new Redis({ db: 1 })
    this.dbr0 = new Redis({ db: 0 })

    this.dbr.on('error', (err: Error) => {
      console.error(`☠️ Redis DB error (db 1):`, err.message)
    })
    this.dbr0.on('error', (err: Error) => {
      console.error(`☠️ Redis DB error (db 0):`, err.message)
    })
    this.dbrc.on('error', (err: Error) => {
      console.error(`☠️ Redis Cluster error:`, err.message, addresses)
    })

    this.dbr.on('ready', () => {
      console.log(`✅ Redis DB (db 1) is ready`)
    })
    this.dbr0.on('ready', () => {
      console.log(`✅ Redis DB (db 0) is ready`)
    })
    this.dbrc.on('ready', () => {
      console.log(`✅ Redis Cluster is ready `, addresses)
    })

    this.dbr.on('close', () => {
      console.log(`🏁 Redis DB (db 1) connection closed`)
    })
    this.dbr0.on('close', () => {
      console.log(`🏁 Redis DB (db 0) connection closed`)
    })
    this.dbrc.on('close', () => {
      console.log(`🏁 Redis Cluster connection closed`, addresses)
    })
  }
  async disconnect() {
    await Promise.all([
      this.dbr.disconnect(),
      this.dbr0.disconnect(),
      this.dbrc.disconnect()
    ])
    //remove all listeners to avoid memory leak
    this.dbr.removeAllListeners()
    this.dbr0.removeAllListeners()
    this.dbrc.removeAllListeners()
  }





  async authUserValidate(email: string, password: string): Promise<UKey | null> {
    const kvs = await this.dbrc.hgetall(REDIS_KEYS.DBRC_P(email))
    if (!kvs || !kvs.id || !kvs.pwd) return null
    const hashedPassword = mojotvPwdHash(password)
    if (kvs.pwd !== hashedPassword) return null
    const user = await this.dbrc.hgetall(REDIS_KEYS.DBRC_U(kvs.id))
    if (!user || !user.id || !user.email) return null
    return {
      id: user.id,
      pwd: user.pwd,
      inst: user.inst,
      email: user.email,
      dl: user.dl,
      rl: user.rl
    } as UKey
  }
  async userAllIds(): Promise<string[]> {
    const keys = await this.dbrc.keys(REDIS_KEYS.DBRC_U('*'))
    return keys.map(key => key.split(':')[1])
  }
  async userAllEmails(query = '*'): Promise<string[]> {
    const kk = REDIS_KEYS.DBRC_P(query);
    const keys = await this.dbrc.keys(kk)
    return keys.map(key => key.split(':')[1])
  }


  async userById(id: string | number): Promise<UKey | null> {
    try {
      const user = await this.dbrc.hgetall(REDIS_KEYS.DBRC_U(id))
      if (!user || !user.id || !user.email) return null
      return {
        id: user.id,
        pwd: user.pwd,
        inst: user.inst,
        email: user.email,
        dl: user.dl,
        rl: user.rl
      } as UKey
    } catch (error) {
      console.error('Error finding user by id:', error)
      return null
    }
  }

  async userByEmail(email: string): Promise<UKey | null> {
    try {
      const kk = REDIS_KEYS.DBRC_P(email)
      const id = await this.dbrc.hget(kk, 'id') || '0'
      return await this.userById(id)
    } catch (error) {
      console.error('Error finding user by id:', error)
      return null
    }
  }


  async oAuthCodeGenerate(clientId: string, userId: string, redirectUri: string, scope: string[] = ['read']): Promise<string> {
    const code = randomUUID()
    const authCode: OAuthCode = {
      code,
      clientId,
      userId,
      redirectUri,
      scope,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000) // 10 minutes
    }
    await this.dbrc.setex(
      `${REDIS_KEYS.OAUTH_CODE}:${code}`,
      600,
      JSON.stringify(authCode),
    )
    return code
  }


  async oAuthCodeValidate(code: string, clientId: string): Promise<OAuthCode | null> {
    const kk = `${REDIS_KEYS.OAUTH_CODE}:${code}`
    try {
      const authCodeJson = await this.dbrc.get(kk)
      if (!authCodeJson) return null
      const authCode = JSON.parse(authCodeJson) as OAuthCode
      if (authCode.clientId !== clientId) return null
      if (new Date(authCode.expiresAt) < new Date()) {
        await this.dbrc.del(kk)
        return null
      }
      // Consume the code (delete it)
      await this.dbrc.del(kk)
      return authCode
    } catch (error) {
      console.error('Error validating auth code:', error)
      return null
    }

  }


  async oAuthAccessTokenGenerate(userId: string, clientId: string, scope: string[] = ['read']): Promise<AccessToken> {
    const token = randomUUID()
    const expiresIn = 3600 * 24 * 31 // 31 days
    const accessToken: AccessToken = {
      token,
      userId,
      clientId,
      scope,
      expiresAt: new Date(Date.now() + expiresIn * 1000),
    }
    await this.dbrc.setex(`${REDIS_KEYS.OAUTH_ACCESS_TOKEN}:${token}`, expiresIn, JSON.stringify(accessToken))
    return accessToken
  }

  async oAuthAccessTokenValidate(token: string): Promise<AccessToken | null> {
    try {
      const kk = `${REDIS_KEYS.OAUTH_ACCESS_TOKEN}:${token}`
      const accessTokenJson = await this.dbrc.get(kk)
      if (!accessTokenJson) return null

      const accessToken = JSON.parse(accessTokenJson) as AccessToken
      if (new Date(accessToken.expiresAt) < new Date()) {
        await this.dbrc.del(kk)
        return null
      }
      return accessToken
    } catch (error) {
      console.error('Error validating access token:', error)
      return null
    }
  }

  async oAuthRefreshTokenGenerate(userId: string, clientId: string): Promise<RefreshToken> {
    const expiresIn = 31 * 24 * 60 * 60 * 2 // 62 days
    const token = randomUUID()
    const refreshToken: RefreshToken = {
      token,
      userId,
      clientId,
      expiresAt: new Date(Date.now() + expiresIn * 1000) // 62 days
    }
    await this.dbrc.setex(`${REDIS_KEYS.OAUTH_REFRESH_TOKEN}:${token}`, expiresIn, JSON.stringify(refreshToken))
    return refreshToken
  }

  async oAuthRefreshTokenValidate(token: string): Promise<RefreshToken | null> {
    try {
      const refreshTokenJson = await this.dbrc.get(`${REDIS_KEYS.OAUTH_REFRESH_TOKEN}:${token}`)
      if (!refreshTokenJson) return null
      const refreshToken = JSON.parse(refreshTokenJson) as RefreshToken
      if (new Date(refreshToken.expiresAt) < new Date()) {
        await this.dbrc.del(`${REDIS_KEYS.OAUTH_REFRESH_TOKEN}:${token}`)
        return null
      }
      return refreshToken
    } catch (error) {
      console.error('Error validating refresh token:', error)
      return null
    }
  }


  async oAuthTokenRevoke(token: string): Promise<boolean> {
    try {
      const accessTokenExists = await this.dbrc.exists(`${REDIS_KEYS.OAUTH_ACCESS_TOKEN}:${token}`)
      const refreshTokenExists = await this.dbrc.exists(`${REDIS_KEYS.OAUTH_REFRESH_TOKEN}:${token}`)
      if (accessTokenExists) {
        await this.dbrc.del(`${REDIS_KEYS.OAUTH_ACCESS_TOKEN}:${token}`)
        return true
      }
      if (refreshTokenExists) {
        await this.dbrc.del(`${REDIS_KEYS.OAUTH_REFRESH_TOKEN}:${token}`)
        return true
      }
      return false
    } catch (error) {
      console.error('Error revoking token:', error)
      return false
    }
  }

  async oAuthRedirectUriValidate(client: OAuthClient, redirectUri: string): Promise<boolean> {
    return client?.redirectUris.includes(redirectUri.trim()) || false
  }

  async oAuthAdminTokenGenerate(email: string): Promise<string | null> {
    // This is a simplified implementation
    // In production, you'd want proper admin user management
    const adminToken = randomUUID()
    const adminUser: AdminUser = {
      id: randomUUID(),
      email,
      role: 'admin',
      createdAt: new Date()
    }

    // Store admin session for 8 hours
    await this.dbrc.setex(
      `${REDIS_KEYS.OAUTH_ADMIN_TOKEN}:${adminToken}`,
      8 * 60 * 60, // 8 hours in seconds
      JSON.stringify(adminUser)
    )
    return adminToken
  }


  async oAuthAdminTokenValidate(token: string): Promise<AdminUser | null> {
    try {
      const adminJson = await this.dbrc.get(`${REDIS_KEYS.OAUTH_ADMIN_TOKEN}:${token}`)
      if (!adminJson) return null

      return JSON.parse(adminJson) as AdminUser
    } catch (error) {
      console.error('Error validating admin token:', error)
      return null
    }
  }

  async oAuthClientGet(clientId: string): Promise<OAuthClient | null> {
    try {
      const clientJson = await this.dbrc.hget(REDIS_KEYS.OAUTH_CLIENT, clientId)
      if (!clientJson) return null
      return JSON.parse(clientJson) as OAuthClient
    } catch (error) {
      console.error('Error finding OAuth client:', error)
      return null
    }
  }
  async oAuthClientCreate(
    request: CreateOAuthClientRequest,
    adminUserId: string
  ): Promise<OAuthClient> {
    const clientId = randomUUID()
    const clientSecret = generateClientSecret()

    const client: OAuthClient = {
      clientId,
      clientSecret,
      name: request.name,
      description: request.description,
      redirectUris: request.redirectUris,
      scopes: request.scopes || ['read'],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: adminUserId
    }

    // Store the client
    await this.dbrc.hset(
      REDIS_KEYS.OAUTH_CLIENT, clientId,
      JSON.stringify(client)
    )
    return client
  }
  async oAuthClientValidate(clientId: string, clientSecret: string): Promise<boolean> {
    const client = await this.oAuthClientGet(clientId)
    return client?.clientSecret === clientSecret
  }

  async oAuthClientList(): Promise<OAuthClient[]> {
    try {
      // Get all client IDs from hash
      const clientData = await this.dbrc.hgetall(REDIS_KEYS.OAUTH_CLIENT)
      const clientsValues = Object.values(clientData)
      const clients: OAuthClient[] = []
      for (const clientJson of clientsValues) {
        const client = JSON.parse(clientJson) as OAuthClient
        clients.push(client)
      }
      return clients
    }
    catch (error) {
      console.error('Error listing OAuth clients:', error)
      return []
    }
  }




  async oAuthClientUpdate(
    clientId: string,
    request: UpdateOAuthClientRequest
  ): Promise<OAuthClient | null> {
    const existingClient = await this.oAuthClientGet(clientId)
    if (!existingClient) return null

    const updatedClient: OAuthClient = {
      ...existingClient,
      ...request,
      updatedAt: new Date()
    }

    await this.dbrc.hset(
      REDIS_KEYS.OAUTH_CLIENT, clientId,
      JSON.stringify(updatedClient)
    )

    return updatedClient
  }


  async oAuthClientDelete(clientId: string): Promise<boolean> {
    try {
      const exists = await this.dbrc.hexists(REDIS_KEYS.OAUTH_CLIENT, clientId)
      if (!exists) return false

      // Remove from client list
      await this.dbrc.hdel(REDIS_KEYS.OAUTH_CLIENT, clientId)

      return true
    } catch (error) {
      console.error('Error deleting OAuth client:', error)
      return false
    }
  }

  async oAuthAccessTokenUkey(accessToken: string): Promise<UKey | null> {
    const user = await this.oAuthAccessTokenValidate(accessToken)
    if (!user) {
      console.error('Access token not found or invalid:', accessToken)
      return null
    }
    const userId = user.userId
    if (!userId) {
      console.error('User ID not found for access token:', accessToken)
      return null
    }
    return await this.userById(userId)
  }



  async duerOsOpenUidSet(userId: string | number, duerOsOpenUid: string): Promise<void> {
    await this.dbr.setex(REDIS_KEYS.DBR_USER_DUEROS_OPEN_UID(userId), 365 * 24 * 60 * 60, duerOsOpenUid)
  }

  async duerOsOpenUidGet(userId: string | number): Promise<string | null> {
    return await this.dbr.get(REDIS_KEYS.DBR_USER_DUEROS_OPEN_UID(userId))
  }

  async userDevices(userId: string): Promise<DeviceInfo[]> {
    const kvs = await this.dbr.hgetall(REDIS_KEYS.DBR_USER_DEVICES(userId))
    const devices = Object.values(kvs).map(deviceJSON => {
      const device = JSON.parse(deviceJSON) as DeviceInfo
      //device.idNumber = parseInt(device.id, 16) || 0; // Default to 0 if NaN
      return device
    }).filter(device => device && device.id && device.type)
    return devices
  }

  async mojotvDeviceLatestStatusSet(idHexWithChannel: string, status: DeviceStatus): Promise<void> {
    const ttl = 3600 * 24
    await this.dbr.setex(REDIS_KEYS.DBR_DEVICE_STATUS_LATEST(idHexWithChannel), ttl, JSON.stringify(status))
  }

  async mojotvDeviceLatestStatusGet(idHexWithChannel: string): Promise<DeviceStatus | null> {
    const statusJSON = await this.dbr.get(REDIS_KEYS.DBR_DEVICE_STATUS_LATEST(idHexWithChannel))
    if (!statusJSON) return null
    return JSON.parse(statusJSON) as DeviceStatus
  }

  async deviceStatus(deviceIdDecimalOrHexNumber: number | string): Promise<{ [key: string]: any } | null> {
    if (typeof deviceIdDecimalOrHexNumber === "string") {
      deviceIdDecimalOrHexNumber = deviceIdDecimalOrHexNumber.trim()
    }
    const isDecimal = typeof deviceIdDecimalOrHexNumber === "string" && /^[0-9]+$/.test(deviceIdDecimalOrHexNumber)
    const idDecimal = isDecimal ? deviceIdDecimalOrHexNumber : parseInt(deviceIdDecimalOrHexNumber as string, 16)
    const kk = REDIS_KEYS.DBR0_DEVICE_STATUS(idDecimal)
    const kvs = await this.dbr0.hgetall(kk)
    if (!kvs || Object.keys(kvs).length === 0) return null
    const result: { [key: string]: any } = {}

    for (const [key, value] of Object.entries(kvs)) {
      if (key.startsWith('_')) continue;
      try {
        const obj = JSON.parse(value);
        result[key] = obj;
      } catch (e) {
        console.error("JSON parse: " + key, value, e)
        result[key] = value; // Keep as string if parsing fails
      }
    }
    return result;
  }
  async docGetOrSet(name: string, cb?: (name: string) => Promise<string>, ex = 86400 * 30): Promise<string> {

    const cacheKey = `spider:products:${name}`
    if (ex < 1) {
      await this.dbr.del(cacheKey)
      ex = 86400 * 30
    } else {
      const cached = await this.dbr.get(cacheKey)
      if (cached) return cached
    }
    if (!cb) return ''
    const result = await cb(name)
    await this.dbr.setex(cacheKey, ex, result)
    return await this.dbr.get(cacheKey) || ''
  }

}

let dbInstance: Database | null = null
export function db() {
  if (!dbInstance) {
    dbInstance = new Database(config.redisClusterNodes)
  }
  return dbInstance
}
