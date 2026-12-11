// Vercel CLI puts os.hostname() into an HTTP header; this PC's hostname is Korean,
// which fails with "Cannot convert argument to a ByteString". Preload this file:
//   $env:NODE_OPTIONS = '--require C:/Users/user/Desktop/blog/scripts/vercel-ascii-hostname.cjs'
const os = require('os');
os.hostname = () => 'blog-laptop';
