import { defineConfig } from 'vite';

// Set by the Tauri CLI when the dev server must be reachable from a device.
const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
	clearScreen: false,
	server: {
		port: 1420,
		strictPort: true,
		host: host || false,
		hmr: host ? { protocol: 'ws', host, port: 1421 } : undefined,
		watch: { ignored: ['**/src-tauri/**'] },
		// The plugin's JS package is linked from the repository root.
		fs: { allow: ['../..'] },
	},
});
