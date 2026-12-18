// Yoğun el yazısı üretir (tekrarlanabilir). Sayfa başına cnt çizgi, çizgi başına np nokta; çeşitli kalem türleri.
module.exports.fill = (p, pagesCnt, opt = {}) => p.evaluate(([pc, o]) => {
  let rnd = o.seed || 7; const R = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
  for (const [n, cnt] of Object.entries(pc)) {
    const a = strokes[n] = [];
    for (let i = 0; i < cnt; i++) {
      const x = .02 + R() * .94, y = .02 + R() * .94, len = .01 + R() * .04, np = o.np || (2 + Math.floor(R() * 40)), pts = [];
      for (let k = 0; k < np; k++) { const t = k / Math.max(1, np - 1); pts.push({ x: x + t * len, y: y + Math.sin(t * 9 + i) * .008, pr: .2 + .7 * Math.abs(Math.sin(t * 4 + i)) }); }
      const st = { points: pts, color: ['#29202a', '#1f3f8a', '#8a1f3f', '#e0c020'][i % 4], width: 1 + R() * 5, ps: i % 3 ? 1 : 0, pv: 1 };
      if (o.mixed !== false) { const k = i % 11;
        if (k === 1) st.erase = true; if (k === 2) st.tip = 'chisel'; if (k === 3) st.tip = 'brush'; if (k === 4) st.tip = 'square'; if (k === 5) st.opacity = .4;
        if (k === 6) st.dash = 'dash'; if (k === 7) st.dash = 'dot'; if (k === 8) { st.straight = true; st.points = [pts[0], pts[pts.length - 1]]; } if (k === 9) st.points = [pts[0]]; }
      a.push(st);
    }
  }
  save(); flushSave();
}, [pagesCnt, opt]);
