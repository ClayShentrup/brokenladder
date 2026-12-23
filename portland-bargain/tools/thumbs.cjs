// node tools/thumbs.cjs -> out/thumbnail{,-b,-c}.png (1280x720)
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const R = path.resolve(__dirname, '..'), F = 'file://' + R;
const T = [
  ['-d', 'twobills', 'center 20%', `<div class="bar" style="left:36px;right:auto;width:470px;top:auto;bottom:150px;padding:6px 0 14px"><div class="b" style="font-size:150px">$144</div></div><div class="bar" style="left:auto;right:36px;width:470px;top:auto;bottom:150px;padding:6px 0 14px"><div class="a" style="font-size:150px">$0</div></div><div class="bar" style="top:auto;bottom:0;padding:10px 0 18px"><div class="a" style="font-size:74px">portland's new "street fee"</div></div>`],
  ['', 'jam', 'center', `<div class="bar" style="top:auto;bottom:36px"><div class="a" style="font-size:70px">portland already</div><div class="b" style="font-size:112px">charges for traffic</div></div>`],
  ['-b', 'mailbox', 'center', `<div class="bar" style="top:auto;bottom:36px"><div class="a" style="font-size:66px">portland, let's</div><div class="b" style="font-size:112px">delete the street fee</div></div>`],
  ['-c', 'title', 'center', `<div class="bar" style="top:40px"><div class="a">the portland</div><div class="b" style="font-size:140px">bargain</div></div>`],
];
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  for (const [suf, img, pos, body] of T) {
    fs.writeFileSync('/tmp/_t.html', `<!doctype html><html><head><style>
@font-face{font-family:Oswald;src:url(${F}/src/fonts/oswald-latin-700-normal.woff2);font-weight:700}
body{margin:0;width:1280px;height:720px;position:relative;overflow:hidden;background:#000 url(${F}/gemini/plates/${img}.jpg) ${pos}/cover no-repeat;font-family:Oswald;text-transform:uppercase}
.bar{position:absolute;left:0;right:0;background:rgba(20,20,20,.9);padding:14px 40px 22px;text-align:center;box-shadow:14px 14px 0 #1f4d3a}
.a{color:#efe6d2;font-size:76px;font-weight:700;line-height:1.05}.b{color:#e88aa0;font-size:104px;font-weight:700;line-height:1.0}
</style></head><body>${body}</body></html>`);
    await p.goto('file:///tmp/_t.html'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(R, 'out', `thumbnail${suf}.png`) });
  }
  await b.close();
})();
