module.exports = {
  apps: [
    {
      name: 'duerOSiot',
      script: 'dist/main.js',
      instances: 1,
      exec_mode: 'fork',
      interpreter: "node",
      env: {
        NODE_ENV: 'development',
        PORT: '3005',
        ALI_AI_KEY: 'sk-xxxxx',
        PASSWORD_SALT: 'xx-xxxxx#$%-xxxx',
        ADMIN_EMAIL: 'eric.zhou@xxx.com',
        ADMIN_PASSWORD: 'xxxxx',
        DUER_BOT_ID: "e9858c82-4484-637a-a3f0-xxxx",
        REDIS_CLUSTER_NODES: '127.31.100.142:6380,127.31.100.142:6381,127.31.100.144:6380'
      },
   
      // Process management
      watch: false,
      ignore_watch: ['node_modules', 'logs', '.git'],
      // Restart configuration
      restart_delay: 4000,
      max_restarts: 10,
      min_uptime: '10s',

      // Additional options
      kill_timeout: 5000,
      wait_ready: true,
      listen_timeout: 3000,

      // Logging
      log_file: './logs/combined.log',
      out_file: './logs/out.log',
      error_file: './logs/error.log',
      log_date_format: 'YYYY-MM-DD HH:mm Z'
    }
  ],
};
