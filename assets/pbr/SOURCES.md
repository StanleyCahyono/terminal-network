# Photographic surfaces and outdoor reflection light

The files in this directory are CC0 assets downloaded from Poly Haven. They are bundled locally, so runtime rendering does not depend on a third-party asset service.

| Files | Original asset | Authors |
| --- | --- | --- |
| `concrete_floor_worn_001_*.jpg` | [Concrete Floor Worn 001](https://polyhaven.com/a/concrete_floor_worn_001) | Dimitrios Savva and Rico Cilliers |
| `aerial_asphalt_01_*.jpg` | [Aerial Asphalt 01](https://polyhaven.com/a/aerial_asphalt_01) | See original asset page |
| `outdoor-sky.hdr` | [Industrial Sunset 02 (Pure Sky)](https://polyhaven.com/a/industrial_sunset_02_puresky) | See original asset page |

The JPEG maps are original 2K albedo, OpenGL normal and roughness images. The HDR is the original 2K RGBE panorama. It supplies reflection light. It contains no terminal geography and does not replace the local mapped buildings or roads. [Poly Haven asset license](https://polyhaven.com/license).

`RGBELoader.js`, `GLTFExporter.js` and `BufferGeometryUtils.js` in `vendor` come from Three.js release r170 and use the existing `vendor/three.LICENSE` MIT license. Import paths point to the vendored Three.js module.

## Yard surface detail

`yard-grain.png` is an original AI-generated four-material texture sheet for this project. Top left is asphalt, top right concrete, bottom left grass and bottom right gravel. The WebGL shader mirrors the central 96% of each 627-pixel quadrant over two metres and uses mip filtering to avoid shimmering as the camera pulls back. The resulting 301 texels per metre are visual detail. The surface wear does not represent observed conditions at a specific facility.
