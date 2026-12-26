import os from 'node:os';
import { defineConfig, type Plugin, type PluginOption } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { WebSocketServer, WebSocket } from 'ws';

function getLanIpv4Addresses(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const list of Object.values(nets)) {
    if (!list) continue;
    for (const net of list) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  const priority = (ip: string) => {
    if (ip.startsWith('192.168.')) return 0;
    if (ip.startsWith('10.')) return 1;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return 2;
    return 3;
  };
  return ips.sort((a, b) => priority(a) - priority(b));
}

/**
 * Local WebSocket relay + LAN info plugin for real-time /remote <-> /projector sync over Wi-Fi
 * (works seamlessly over both HTTPS/WSS for Android Xiaomi 14T and HTTP/WS).
 */
function lumicastRelayPlugin(useHttps: boolean): Plugin {
  return {
    name: 'lumicast-ws-relay',
    configureServer(server) {
      // Expose LAN IPs so the in-app "Conectar Xiaomi 14T" QR modal works even from localhost
      server.middlewares.use('/api/network-info', (_req, res) => {
        const addr = server.httpServer?.address();
        const port = typeof addr === 'object' && addr ? addr.port : 5173;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            protocol: useHttps ? 'https' : 'http',
            port,
            lanIps: getLanIpv4Addresses(),
          })
        );
      });

      if (!server.httpServer) return;
      const wss = new WebSocketServer({ noServer: true });
      const clients = new Set<WebSocket>();

      server.httpServer.on('upgrade', (req, socket, head) => {
        if (req.url === '/lumicast-ws') {
          wss.handleUpgrade(req, socket, head, (ws) => {
            wss.emit('connection', ws, req);
          });
        }
      });

      wss.on('connection', (ws) => {
        clients.add(ws);
        ws.on('message', (data) => {
          const payload = data.toString();
          for (const client of clients) {
            if (client !== ws && client.readyState === WebSocket.OPEN) {
              client.send(payload);
            }
          }
        });
        ws.on('close', () => {
          clients.delete(ws);
        });
      });

      server.httpServer.once('listening', () => {
        const addr = server.httpServer?.address();
        const port = typeof addr === 'object' && addr ? addr.port : 5173;
        const proto = useHttps ? 'https' : 'http';
        const ips = getLanIpv4Addresses();
        if (ips.length > 0) {
          console.log('\n  [LumiCast Pro · Android / Xiaomi 14T Ready]');
          console.log(`  Mirror  : ${proto}://${ips[0]}:${port}/`);
          console.log(`  Remote  : ${proto}://${ips[0]}:${port}/remote`);
          console.log(`  Project : ${proto}://${ips[0]}:${port}/projector\n`);
        }
      });
    },
  };
}

export default defineConfig(() => {
  const isGhPages = process.env.GITHUB_PAGES === '1';
  const useHttps = !isGhPages && process.env.VITE_NO_HTTPS !== '1';
  const plugins: PluginOption[] = [
    react(),
    tailwindcss(),
    lumicastRelayPlugin(useHttps),
  ];
  if (useHttps) {
    plugins.push(basicSsl());
  }

  return {
    base: isGhPages ? '/lumicast-pro/' : '/',
    plugins,
    optimizeDeps: {
      entries: ['index.html'],
    },
    server: {
      host: true,
      port: 5173,
    },
    preview: {
      host: true,
      port: 4173,
    },
    build: {
      target: 'es2022',
    },
  };
});
