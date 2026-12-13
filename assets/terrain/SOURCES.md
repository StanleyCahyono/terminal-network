# Satellite ground colour

[EOxCloudless](https://cloudless.eox.at) by [EOX IT Services GmbH](https://eox.at) (Contains modified Copernicus Sentinel data 2016 & 2017).

The [2016 EOxCloudless mosaic](https://cloudless.eox.at/license-non-commercial) is distributed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). The [provider FAQ](https://cloudless.eox.at/documentation/faq) describes embedded use.

## Coverage and changes

Each of the 41 atlas sites has a 640 × 640 JPEG named after its facility ID. These north-up crops cover approximately 6.4 km on each side, sampled at 10 metres per pixel. They were cropped and resampled from the 2016 mosaic via the [EOX WMS](https://tiles.maps.eox.at/wms?service=WMS&request=GetCapabilities) using the `s2cloudless_3857` layer. The renderer uses them for regional ground colour, blended with modelled surfaces and structures.

The imagery predates many site changes. Aerial colours can differ from today's facilities and coastlines. The background cannot resolve individual road lanes, equipment or pipe alignments. The atlas geometry controls their position. Scenario sites retain approximate anchors.

## Reproduction

Run `node tools/build-terrain.mjs` with Node.js 22 or later and ImageMagick 6 or 7 for occasional PNG responses. It downloads only missing images. To refresh all crops, run `node tools/build-terrain.mjs --refresh`. The tool projects the catalogue locations to EPSG:3857 and applies the same east/south offsets as the neighbourhood data before requesting each crop. Runtime registration uses the atlas origin, scale and north vector. The 3D viewer reads the images locally.
