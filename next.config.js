const path = require("node:path");
const {
  PHASE_DEVELOPMENT_SERVER,
  PHASE_PRODUCTION_BUILD,
} = require("next/constants");

const nextConfig = {
  // next.js config
  allowedDevOrigins: [
    "ubuntu-4gb-fsn1-1.tailed9e74.ts.net",
    "*.tailed9e74.ts.net",
  ],
  reactCompiler: true,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "latest",
  },
  compiler: {
    styledComponents: true,
  },
  turbopack: {
    root: __dirname,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  async headers() {
    return [
      {
        source: "/.well-known/apple-app-site-association",
        headers: [
          {
            key: "Content-Type",
            value: "application/json",
          },
        ],
      },
      {
        source: "/.well-known/assetlinks.json",
        headers: [
          {
            key: "Content-Type",
            value: "application/json",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/docs/become-contributor/colang",
        destination: "/docs/become-contributor/conlang",
        permanent: true,
      },
    ];
  },
  // PostHog reverse proxy to avoid ad blockers
  async rewrites() {
    return [
      {
        source: "/ingest/static/:path*",
        destination: "https://us-assets.i.posthog.com/static/:path*",
      },
      {
        source: "/ingest/:path*",
        destination: "https://us.i.posthog.com/:path*",
      },
    ];
  },
  // Required for PostHog trailing slash API requests
  skipTrailingSlashRedirect: true,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "opencollective.com",
        port: "",
        pathname: "/duostories/contribute/**",
      },
      {
        protocol: "https",
        hostname: "stories-cdn.duolingo.com",
        port: "",
        pathname: "/image/**",
      },
    ],
  },
};

module.exports = (phase, context) => {
  if (phase !== PHASE_DEVELOPMENT_SERVER && phase !== PHASE_PRODUCTION_BUILD) {
    return nextConfig;
  }

  const { withCn } = require("cn/next");
  return withCn(nextConfig, {
    cwd: path.join(__dirname, "src"),
    out: "lib/cn-tables.ts",
  })(phase, context);
};
