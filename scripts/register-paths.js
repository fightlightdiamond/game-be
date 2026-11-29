const { register } = require('tsconfig-paths');

register({
  baseUrl: 'dist/services',
  paths: {
    '@bet-herox/contracts': ['libs/contracts/src/index.js'],
    '@bet-herox/deadline': ['libs/deadline/src/deadline.js'],
    '@bet-herox/ledger-stream': ['libs/ledger-stream/src/stream.js'],
    '@bet-herox/login-grant': ['libs/login-grant/src/grant.js'],
    '@bet-herox/match-stream': ['libs/match-stream/src/index.js'],
    '@bet-herox/public-bus': ['libs/public-bus/src/bus.js'],
    '@bet-herox/roster-level': ['libs/roster-level/src/index.js'],
    '@bet-herox/service-host': ['libs/service-host/src/index.js'],
    '@bet-herox/stake-pressure': ['libs/stake-pressure/src/pressure.js'],
  },
});
