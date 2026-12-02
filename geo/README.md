# Coastlines

`indonesia.json` is the land drawn by the 3D network map (`netmap3d.js`): Indonesia, plus Malaysia, Singapore, Brunei, Timor-Leste, Papua New Guinea, the Philippines, Australia and the mainland neighbours, clipped to the map's box (91.5° to 145.5° E, 14.5° S to 10.5° N).

- **Source:** Natural Earth 1:10m admin-0 countries, version 4.1.0. Natural Earth is in the public domain.
- **Packaging:** the TopoJSON redistribution `world-atlas` 2.0.2 (`countries-10m.json`), © Mike Bostock, ISC licence.
- **Processing:** `tools/build-geo.cjs` decodes the TopoJSON, clips each country to the box, simplifies the rings (Douglas-Peucker, about 0.006° for Indonesia and 0.012° for neighbours) and drops islets too small to see. Points are hundredths of a degree, delta-encoded.

To rebuild (world-atlas is never added to `package.json`):

```
mkdir /tmp/wa && cd /tmp/wa && npm pack world-atlas@2.0.2 && tar xzf world-atlas-2.0.2.tgz
node tools/build-geo.cjs /tmp/wa/package/countries-10m.json geo/indonesia.json
```
