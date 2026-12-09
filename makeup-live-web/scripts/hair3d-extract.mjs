// Pecah koleksi rambut 3D (GLB) menjadi satu GLB ringan per gaya + penghalang kepala, dalam koordinat
// model wajah kanonik MediaPipe (cm, y ke atas, z ke arah kamera). Engine tinggal memakai matriks pose
// wajah dari MediaPipe untuk menempelkannya ke kepala pengguna.
//
// Pemakaian: node scripts/hair3d-extract.mjs <koleksi.glb> [folder-keluaran]
//
// Disesuaikan untuk "FREE 21 Realtime man Hairstyles collection" (Vincent Page, CC-BY-4.0): tiap rambut
// duduk di salinan kepala yang sama, berjajar dalam grid. Ujung hidung kepala itu dipetakan ke ujung hidung
// kanonik (landmark 4) dan satuan meter diubah ke cm.
import { Logger, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  meshopt,
  prune,
  simplify,
  transformMesh,
  weld,
} from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [input, outDir = "apps/web/public/models/hair3d"] = process.argv.slice(2);
if (!input) {
  console.error(
    "Pemakaian: node scripts/hair3d-extract.mjs <koleksi.glb> [folder-keluaran]",
  );
  process.exit(1);
}

/** Geometri kepala dasar di GLB sumber (meter, ruang dunia). */
const GRID_X = 0.35;
const GRID_Z = 0.5;
const NOSE_Y = 1.51;
const NOSE_Z_FROM_GRID = 0.113;
/** Ujung hidung model wajah kanonik MediaPipe (landmark 4), cm. */
const CANON_NOSE = [0, -0.46, 7.59];
/** Rambut di atas batas ini disederhanakan (HP kelas menengah). */
const MAX_TRIS = 15000;
/** Penghalang kepala: cukup kasar, tidak terlihat. */
const OCCLUDER_TRIS = 2500;

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO()
  .setLogger(new Logger(Logger.Verbosity.WARN))
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder });

/** Matriks kolom (gl-matrix) dari kepala grid → ruang kanonik. */
function toCanonical(headX, gridZ) {
  const s = 100;
  const t = [
    CANON_NOSE[0] - s * headX,
    CANON_NOSE[1] - s * NOSE_Y,
    CANON_NOSE[2] - s * (gridZ + NOSE_Z_FROM_GRID),
  ];
  return [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, t[0], t[1], t[2], 1];
}

function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}

function apply(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

function worldBounds(node) {
  const m = node.getWorldMatrix();
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const prim of node.getMesh().listPrimitives()) {
    const pos = prim.getAttribute("POSITION");
    const v = [0, 0, 0];
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, v);
      const w = apply(m, v[0], v[1], v[2]);
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], w[k]);
        max[k] = Math.max(max[k], w[k]);
      }
    }
  }
  return { min, max };
}

function triCount(mesh) {
  return mesh
    .listPrimitives()
    .reduce(
      (s, p) =>
        s +
        (p.getIndices()?.getCount() ?? p.getAttribute("POSITION").getCount()) /
          3,
      0,
    );
}

/** Buang semua node kecuali `keep`, pindahkan `keep` ke akar scene dengan transform yang sudah dipanggang. */
async function isolate(doc, keepName, matrix) {
  const root = doc.getRoot();
  const keep = root.listNodes().find((n) => n.getName() === keepName);
  const mesh = keep.getMesh();
  transformMesh(mesh, matrix);
  const node = doc.createNode(keepName).setMesh(mesh);
  for (const scene of root.listScenes()) scene.dispose();
  doc.createScene("hair").addChild(node);
  root.setDefaultScene(root.listScenes()[0]);
  for (const n of root.listNodes()) if (n !== node) n.dispose();
  // UV dipertahankan walau material tanpa tekstur: app memakai tekstur helaian buatan sendiri.
  await doc.transform(prune({ keepAttributes: true }));
  return mesh;
}

const source = await io.read(input);
const extras = source.getRoot().getAsset().extras ?? {};
mkdirSync(outDir, { recursive: true });

const hairNodes = source
  .getRoot()
  .listNodes()
  .filter((n) => n.getMesh() && /^hair\d+_/i.test(n.getName()));

const styles = [];
for (const src of hairNodes) {
  const { min, max } = worldBounds(src);
  const headX = Math.round((min[0] + max[0]) / 2 / GRID_X) * GRID_X;
  const gridZ = Math.round((min[2] + max[2]) / 2 / GRID_Z) * GRID_Z;
  const matrix = mul(toCanonical(headX, gridZ), src.getWorldMatrix());

  const doc = await io.readBinary(await io.writeBinary(source));
  const mesh = await isolate(doc, src.getName(), matrix);
  await doc.transform(weld());
  const before = triCount(mesh);
  if (before > MAX_TRIS) {
    await doc.transform(
      simplify({
        simplifier: MeshoptSimplifier,
        ratio: MAX_TRIS / before,
        error: 0.002,
      }),
    );
  }
  const tris = Math.round(triCount(mesh));
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "medium" }));

  const code = src
    .getName()
    .split("_")[0]
    .toLowerCase()
    .replace(/^hair0?/, "hair");
  const file = `${code}.glb`;
  const bin = await io.writeBinary(doc);
  writeFileSync(join(outDir, file), bin);
  const bottom = (min[1] - NOSE_Y) * 100;
  styles.push({
    code,
    name: code.replace("hair", "Gaya "),
    src: `/models/hair3d/${file}`,
    length: bottom < -25 ? "long" : bottom < -12 ? "medium" : "short",
    tris,
  });
  console.log(
    `${file}: ${Math.round(before)} → ${tris} tris, ${(bin.byteLength / 1024).toFixed(0)} KB`,
  );
}

// Penghalang kepala: segitiga kepala dasar di grid (0, 0), dari mesh base yang paling utuh.
{
  const doc = await io.readBinary(await io.writeBinary(source));
  // Kepala dasar tersebar di beberapa mesh; kumpulkan segitiga di grid (0, 0) dari semuanya, ambil yang terbanyak.
  const bases = doc
    .getRoot()
    .listNodes()
    .filter((n) => n.getMesh() && /basemesh.*lambert/i.test(n.getName()));
  let best = { positions: [], indices: [] };
  for (const base of bases) {
    const m = mul(toCanonical(0, 0), base.getWorldMatrix());
    const positions = [];
    const indices = [];
    for (const prim of base.getMesh().listPrimitives()) {
      const pos = prim.getAttribute("POSITION");
      const idx = prim.getIndices();
      const v = [0, 0, 0];
      const world = [];
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, v);
        world.push(apply(m, v[0], v[1], v[2]));
      }
      const inHead = (p) => Math.abs(p[0]) < 12 && Math.abs(p[2] + 2) < 14;
      const remap = new Map();
      for (let t = 0; t < idx.getCount(); t += 3) {
        const tri = [
          idx.getScalar(t),
          idx.getScalar(t + 1),
          idx.getScalar(t + 2),
        ];
        if (!tri.every((i) => inHead(world[i]))) continue;
        for (const i of tri) {
          if (!remap.has(i)) {
            remap.set(i, positions.length / 3);
            positions.push(...world[i]);
          }
          indices.push(remap.get(i));
        }
      }
    }
    if (indices.length > best.indices.length) best = { positions, indices };
  }
  const { positions, indices } = best;
  for (const scene of doc.getRoot().listScenes()) scene.dispose();
  for (const n of doc.getRoot().listNodes()) n.dispose();
  await doc.transform(prune());
  const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  const prim = doc
    .createPrimitive()
    .setAttribute(
      "POSITION",
      doc
        .createAccessor()
        .setType("VEC3")
        .setArray(new Float32Array(positions))
        .setBuffer(buffer),
    )
    .setIndices(
      doc
        .createAccessor()
        .setType("SCALAR")
        .setArray(new Uint32Array(indices))
        .setBuffer(buffer),
    );
  doc
    .createScene("occluder")
    .addChild(
      doc.createNode("head").setMesh(doc.createMesh("head").addPrimitive(prim)),
    );
  doc.getRoot().setDefaultScene(doc.getRoot().listScenes()[0]);
  await doc.transform(weld());
  const before = indices.length / 3;
  await doc.transform(
    simplify({
      simplifier: MeshoptSimplifier,
      ratio: Math.min(1, OCCLUDER_TRIS / before),
      error: 0.01,
    }),
  );
  await doc.transform(
    prune(),
    meshopt({ encoder: MeshoptEncoder, level: "medium" }),
  );
  const bin = await io.writeBinary(doc);
  writeFileSync(join(outDir, "head-occluder.glb"), bin);
  console.log(
    `head-occluder.glb: ${before} → ${Math.round(triCount(doc.getRoot().listMeshes()[0]))} tris, ${(bin.byteLength / 1024).toFixed(0)} KB`,
  );
}

styles.sort((a, b) =>
  a.code.localeCompare(b.code, undefined, { numeric: true }),
);
const manifest = {
  occluder: "/models/hair3d/head-occluder.glb",
  source: {
    title: extras.title ?? "",
    author: extras.author ?? "",
    license: extras.license ?? "",
    url: extras.source ?? "",
  },
  styles,
};
writeFileSync(
  join(outDir, "manifest.json"),
  `${JSON.stringify(manifest, null, 2)}\n`,
);
console.log(`manifest.json: ${styles.length} gaya`);
