/* The page as the Claude app gets it: three.js r128 as a plain script (R128=<path of three.min.js r128>) instead of the module build. */
const fs = require("fs");
exports.r128 = () => !process.env.R128 ? null : async (p) => {
  await p.route(/index\.html|\/$/, async (r) => { const s = await r.fetch(); let t = await s.text();
    t = t.replace(/<script type="importmap">[\s\S]*?<\/script>/, "").replace(/<script type="module"[^>]*><\/script>/, '<script src="/__r128.js"></script><script src="js/vendor/RGBELoader.js"></script><script src="js/vendor/GLTFLoader.js"></script><script src="js/vendor/SkeletonUtils.js"></script>'); await r.fulfill({ response: s, body: t }); });
  await p.route("**/__r128.js", (r) => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(process.env.R128, "utf8") }));
};
