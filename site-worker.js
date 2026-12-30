// Cloudflare Worker entry for Viking Raid's static web build.
// All files come from the assets directory (www) built by npm run build:web.
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
