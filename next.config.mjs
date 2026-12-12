/** Static export: `pnpm build` writes the whole site to ./out, ready for any static host. */
const nextConfig = { output: 'export', images: { unoptimized: true }, devIndicators: false };
export default nextConfig;
