module.exports = {
  apps: [
    {
      name: 'squadsplit-api-prod',
      script: './dist/index.js',
      exec_mode: 'cluster',
      instances: 'max',
      env: {
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: 4000,
      },
    },
    {
      name: 'squadsplit-api-qa',
      script: './dist/index.js',
      exec_mode: 'fork',
      instances: 1,
      env: {
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: 4001,
      },
    },
  ],
}
