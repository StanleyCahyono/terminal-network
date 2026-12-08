// Tank farms traced from satellite imagery, for terminals where the picture is clearer than OpenStreetMap. Each tank is
// [x, y, diameter] in metres, x east and y south (north up), measured on the image at about one metre per pixel and
// checked against the mapped diameters at Plumpang and Surabaya. `o` is the farm's fence. Where the tank rows run at an
// angle (Plumpang), `rot` turns the farm by that many degrees so the pipe rack can run straight along the main road
// between the rows, as it does on site; the north arrow shows the turn. These replace the OpenStreetMap tanks in
// site-fit.js and are drawn as they stand: no folding, no easing apart, each tank in its own bund.
const raw = {
  SBY: {
    t: [[212.5, 58.8, 34], [258.8, 52.5, 37.5], [313.8, 50, 25], [345, 45, 25], [373.8, 58.8, 25], [378.8, 90, 25], [258.3, 116.3, 27.5], [313.8, 115, 36],
      [163.3, 128.8, 11], [177, 126, 10.5], [215.5, 145, 39], [265.8, 155, 28], [168.8, 165, 37.5], [326.3, 176.3, 38], [178.8, 215, 37.5], [227.5, 206.3, 26],
      [272.5, 202.5, 27.5], [340, 243.8, 37.5], [246.3, 265, 40], [186.3, 270, 37.5], [290, 300, 40], [346.3, 300, 41], [196.3, 318.8, 37.5], [243.8, 317.5, 35],
      [318.8, 335, 17], [342.5, 338.8, 18], [367.5, 343.8, 16], [501.3, 122.5, 17.5]],
    o: [[148, 24], [400, 24], [393, 366], [158, 360]],
    g: [[520, 330, 62, 10, -25, 11]], // filling shed from close-up photos: 11 lanes across a 62 m canopy, turned 25° off east-west
  },
  PLM: {
    rot: -13.8, // the rack runs on the road between the two long rows
    t: [[113, 88, 30], [162, 98, 34], [211, 111, 36], [262, 123, 36], [312, 136, 36], [357, 148, 36], [417, 146, 48],
      [101, 138, 30], [149, 149, 36], [199, 161, 36], [249, 174, 36], [300, 186, 36], [346, 198, 36], [390, 209, 36],
      [498, 166, 46], [570, 184, 46], [637, 200, 48], [693, 214, 48], [482, 238, 46], [552, 255, 46], [620, 272, 48], [676, 286, 44],
      [764, 232, 36], [812, 248, 16], [834, 253, 16], [746, 303, 36]],
    o: [[82, 44], [470, 128], [905, 226], [902, 338], [700, 330], [470, 288], [62, 186]],
  },
  UPG: {
    rack: ['x', 375], // down the central road from the jetty, between the west and east farms
    t: [[338, 83, 22], [368, 82, 26], [338, 114, 26], [370, 111, 20], [363, 147, 42], [255, 103, 16], [274, 99, 14], [290, 97, 14], [288, 125, 26],
      [412, 186, 22], [488, 220, 36], [378, 218, 24], [413, 226, 24], [443, 222, 24], [474, 254, 26], [447, 253, 14],
      [349, 290, 46], [284, 337, 34], [333, 353, 46], [276, 386, 44], [323, 403, 34], [455, 289, 26], [464, 326, 34], [451, 363, 28]],
    o: [],
  },
  BIK: {
    rack: ['y', 232], // along the south side of the farm, toward the filling sheds
    t: [[149, 129, 16], [172, 115, 18], [199, 124, 18], [143, 158, 18], [170, 168, 18], [199, 178, 16], [133, 186, 18], [160, 196, 18],
      [235, 145, 34], [277, 163, 34], [243, 189, 16], [193, 211, 26]],
    o: [[95, 68], [320, 138], [292, 352], [60, 290]],
  },
  PNJ: {
    rack: ['x', 312], // down the east side of the farm, toward the gantry and offices
    t: [[230, 150, 36], [253, 184, 14], [297, 198, 48], [210, 205, 40], [255, 228, 38], [193, 255, 34], [240, 277, 36], [181, 301, 34], [235, 340, 46],
      [172, 355, 46], [219, 390, 34], [152, 420, 50], [208, 440, 38]],
    o: [[190, 108], [335, 122], [322, 300], [300, 470], [118, 462]],
  },
  VPK: { // this image is at about 2 m per pixel; the figures here are already in metres
    t: [[416, 86, 30], [462, 86, 30], [506, 88, 30], [150, 130, 24], [176, 130, 24], [206, 130, 24], [238, 128, 24], [272, 126, 24], [354, 126, 28], [396, 126, 28], [430, 126, 28], [466, 122, 12], [486, 122, 12], [180, 164, 20], [208, 162, 26], [240, 162, 26], [272, 160, 26], [372, 188, 12], [520, 160, 14], [522, 176, 14], [540, 168, 14], [496, 204, 34], [534, 208, 34], [484, 246, 34], [526, 246, 34], [192, 304, 12], [212, 306, 12], [192, 328, 12], [212, 328, 12], [238, 314, 24], [270, 316, 24], [298, 316, 24], [328, 318, 24], [370, 346, 18], [392, 346, 18], [416, 346, 12], [370, 372, 18], [392, 372, 18], [414, 374, 12]],
    o: [[120, 60], [560, 60], [560, 410], [120, 410]],
  },
  BOY: {
    rack: ['y', 298], // along the south side of the farm, toward the pump house and gantry
    t: [[191, 138, 22], [256, 121, 42], [257, 180, 42], [260, 237, 42], [319, 131, 32], [321, 189, 32], [323, 246, 32], [369, 127, 46], [372, 184, 46], [373, 240, 46],
      [247, 282, 14], [272, 280, 14], [311, 279, 14]],
    o: [[212, 86], [410, 86], [410, 300], [212, 300]],
  },
};
// turn a farm about its centre: positions and fence turn, north turns with them. `rack` says where the main pipe rack
// really runs on the photo: ['y', v] along the line y = v (east–west), ['x', v] along x = v (north–south, so the farm is
// turned a quarter so the rack runs left to right on the plan). The plan puts the rack there (`cut`, in the turned frame).
function place(r) {
  const rot = (r.rot || 0) + (r.rack && r.rack[0] === 'x' ? -90 : 0), a = rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), P = r.t.concat(r.o);
  const mx = P.reduce((q, p) => q + p[0], 0) / P.length, my = P.reduce((q, p) => q + p[1], 0) / P.length;
  const R = ([x, y]) => [+((x - mx) * c - (y - my) * s).toFixed(1), +((x - mx) * s + (y - my) * c).toFixed(1)];
  const out = { t: r.t.map(p => [...R(p), p[2]]), o: r.o.map(R), n: [+(s).toFixed(3), +(-c).toFixed(3)] };
  if (r.g) out.g = r.g.map(([x, y, l, w, a, nb]) => [...R([x, y]), l, w, +(a + rot).toFixed(1), nb, { across: true, src: 'photo' }]);
  if (r.rack) out.cut = R(r.rack[0] === 'x' ? [r.rack[1], my] : [mx, r.rack[1]])[1];
  return out;
}
export const PHOTO = Object.fromEntries(Object.entries(raw).map(([id, r]) => [id, place(r)]));
