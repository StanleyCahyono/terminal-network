// North-up, site-centred colour context. Source, date and licence are in
// assets/terrain/SOURCES.md. No live imagery or server key is required.
import * as T from './vendor/three.module.min.js';

const cache = new Map();
const coverage = 6400; // metres across each offline crop

// Inverse of the neighbourhood projector in site-context.js. The texture
// loader flips the image vertically, so geographic north increases v.
export function terrainTransform({origin:[x,z],north:[nx,nz],scale}) {
  const k = 1/(coverage*scale*(nx*nx+nz*nz));
  return new T.Matrix3().set(
    -nz*k, nx*k, .5+(nz*x-nx*z)*k,
     nx*k, nz*k, .5-(nx*x+nz*z)*k,
        0,    0, 1
  );
}

export function terrain(site) {
  let image = cache.get(site.id);
  if (image) cache.delete(site.id);
  else {
    let settle;
    const ready = new Promise(resolve=>{ settle=resolve; });
    const url = new URL('./assets/terrain/'+site.id+'.jpg',import.meta.url);
    const map = new T.TextureLoader().load(url.href,()=>settle(true),undefined,()=>settle(false));
    map.colorSpace = T.SRGBColorSpace;
    map.userData.sharedPhoto = true;
    image = {map,ready};
  }
  // Both halves of the yard and simulation rebuilds reuse the same map.
  // Retain the current and previous backgrounds only.
  cache.set(site.id,image);
  if (cache.size>2) {
    const oldest = cache.keys().next().value;
    cache.get(oldest).map.dispose();
    cache.delete(oldest);
  }
  return {...image,transform:terrainTransform(site)};
}
