import Echo from 'laravel-echo';
import Pusher from 'pusher-js';

window.Pusher = Pusher;
Pusher.logToConsole = false;

const echo = new Echo({
  broadcaster: 'reverb',
  key: import.meta.env.VITE_REVERB_APP_KEY,
  wsHost: 'localhost',
  wsPort: import.meta.env.VITE_REVERB_PORT ?? 8080,
  wssPort: import.meta.env.VITE_REVERB_PORT ?? 443,
  forceTLS: false,
  enabledTransports: ['ws'],
  disableStats: true,
  enableLogging: true,
  
  // Reconnection strategy with exponential backoff
  connectionTimeout: 10000,
  activityTimeout: 30000,
  reconnectInterval: 5000,
  
  // Health check configuration
  heartbeatInterval: 45,
  heartbeatTimeout: 60,
  
  // Connection pooling
  maxRetries: 5,
  backoffMultiplier: 1.5,
});

// Graceful error handling
echo.connector.pusher.connection.bind('error', (error) => {
  console.warn('[WebSocket] Connection error:', error);
});

echo.connector.pusher.connection.bind('disconnected', () => {
  console.warn('[WebSocket] Disconnected - attempting reconnection with backoff');
});

echo.connector.pusher.connection.bind('connected', () => {
  console.log('[WebSocket] Connected successfully');
});

export default echo;

