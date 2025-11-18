


//from .env.example
export const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3005'),
  passwordSalt: process.env.PASSWORD_SALT || 'CNsap23-asdj6a#$%^78jujl1', // used by php in api2.mojotv.cn
  adminEmail: process.env.ADMIN_EMAIL || 'eric.zhou@mojotv.cn',
  adminPassword: process.env.ADMIN_PASSWORD || '12345678',
  redisClusterNodes: process.env.REDIS_CLUSTER_NODES||'',
  duerOsBotId: process.env.DUER_BOT_ID || '',
}
export const CONST_VARS = {
  manufacturerName: 'mojotv',
}
