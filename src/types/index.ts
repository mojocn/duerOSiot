

export interface Device {
  id: string //eg: 1234567890
  cts: string //eg: 2025-07-31 09:28:10
  type: string //eg: S3PL-00112EU
  ul: string//user id list eg: 6,9,10
  rl: string//eg: 1,2:0,2:0
  inst: string//eg iotc_mojotv-1-cn

}


export interface DeviceInfo {
  id: string;//eg: 3030f9eb0640
  // idNumber:    number;//eg: calculated from above hex id
  type: string;//eg: S3PL-00112EU
  category: string;//eg: relay
  position: number;
  gen: number;//eg: 3
  channel: number;
  channels_count: number;
  mode: string;
  name: string;//eg: PlugOrSocket2  user customize name
  room_id: number;
  image: string;
  // cloud_options:  CloudOptions;
  bundle: boolean;
  ip: string;//eg: 192.168.8.42
  jti: string;
  modified: number;
  ssid: string;
  cloud_online: boolean;
  shared_by_me: boolean;
  appliance_type: number;
  relay_usage: string;
}


export interface PKey {
  id: string;
  pwd: string;

  /**
   * Indicating a Sub Account.
   * Numeric string, validated by the type-safety.
   */
  sub?: string;

  /**
   * Temporary access to the account, stored as "<PASSWORD>|<EXPIRATION-DATE>"
   */
  tmpk?: string;
}
export interface UKey {
  id: string;
  pwd: string;
  inst: string;
  email: string;
  dl: string;// Device list split by comma
  rl: string;
  [key: string]: string;
}


export interface OAuthClient {
  clientId: string
  clientSecret: string
  redirectUris: string[]
  name: string
  description?: string
  scopes?: string[]
  isActive?: boolean
  createdAt?: Date
  updatedAt?: Date
  createdBy?: string
}

export interface CreateOAuthClientRequest {
  name: string
  description?: string
  redirectUris: string[]
  scopes?: string[]
}

export interface UpdateOAuthClientRequest {
  name?: string
  description?: string
  redirectUris?: string[]
  scopes?: string[]
  isActive?: boolean
}

export interface OAuthCode {
  code: string
  clientId: string
  userId: string
  redirectUri: string
  scope: string[]
  expiresAt: Date
}

export interface AccessToken {
  token: string
  userId: string
  clientId: string
  scope: string[]
  expiresAt: Date
}

export interface RefreshToken {
  token: string
  userId: string
  clientId: string
  expiresAt: Date
}

export interface AdminUser {
  id: string
  email: string
  role: 'admin' | 'super_admin'
  createdAt: Date
}



export interface DeviceStatus {
  name:string //device name
  connectivity:'REACHABLE'|'UNREACHABLE'
  turnOnState?: "ON"|'OFF'//some meter has no switch
  brightness?: number
  temperature?: number // in Celsius
  humidity?:number//percentage
  electricityCapacity?: number // battery capacity in percentage but used as Watt
}