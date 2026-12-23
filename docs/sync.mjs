#!/usr/bin/env node
// Discover + mirror plugin browser bundles into the static site tree.
//
//   node docs/sync.mjs           # discover, mirror, write list.json/manifest.json
//   node docs/sync.mjs --check   # verify mirrors match sources byte-for-byte
//
// A directory under plugins/ is publishable when it has a package.json
// (whose "name" is the bundle identity) and a client.js containing the
// __ModuleLoader__.load marker. Everything else is skipped with a log line.
// Mirrored files are copied byte-identical — never transformed.
import { createHash } from 'node:crypto';
import { readdir, readFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const pluginsDir = join(root, 'plugins');
const outDir = join(here, 'plugins');
const checkMode = process.argv.includes('--check');

const MARKER = '__ModuleLoader__.load';

async function exists(path) {
  try {
    await readFile(path);
    return true;
  } catch {
    return false;
  }
}

async function listFilesRecursive(dir, base = dir) {
  const out = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await listFilesRecursive(full, base)));
    else if (entry.isFile()) out.push(relative(base, full));
  }
  return out;
}

/** Browser-half source files of one bundle, as [relativePath, absPath]. */
async function browserFiles(pluginDir) {
  const files = [];
  if (await exists(join(pluginDir, 'client.js'))) {
    files.push(['client.js', join(pluginDir, 'client.js')]);
  }
  if (await exists(join(pluginDir, 'icon.svg'))) {
    files.push(['icon.svg', join(pluginDir, 'icon.svg')]);
  }
  for (const rel of await listFilesRecursive(join(pluginDir, 'public'))) {
    files.push([join('public', rel), join(pluginDir, 'public', rel)]);
  }
  return files;
}

function slugFromName(name, dirName) {
  // "@local/2048" -> "2048"; fall back to the directory name.
  const last = String(name || '').split('/').pop();
  return last || dirName;
}

async function discover() {
  const entries = await readdir(pluginsDir, { withFileTypes: true });
  const bundles = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = join(pluginsDir, entry.name);
    const pkgPath = join(dir, 'package.json');
    const clientPath = join(dir, 'client.js');
    if (!(await exists(pkgPath))) {
      console.log(`skip ${entry.name}: no package.json`);
      continue;
    }
    if (!(await exists(clientPath))) {
      console.log(`skip ${entry.name}: no client.js`);
      continue;
    }
    const client = await readFile(clientPath, 'utf8');
    if (!client.includes(MARKER)) {
      console.log(`skip ${entry.name}: client.js lacks the ${MARKER} marker`);
      continue;
    }
    let pkg;
    try {
      pkg = JSON.parse(await readFile(pkgPath, 'utf8'));
    } catch (err) {
      console.log(`skip ${entry.name}: package.json is not valid JSON (${err.message})`);
      continue;
    }
    const slug = slugFromName(pkg.name, entry.name);
    bundles.push({ dir: entry.name, slug, id: pkg.name, files: await browserFiles(dir) });
  }
  return bundles;
}

async function hashFile(path) {
  return createHash('sha256').update(await readFile(path)).digest('hex');
}

async function main() {
  const bundles = await discover();
  if (bundles.length === 0) {
    console.error('no publishable bundles found under plugins/');
    process.exit(1);
  }

  // Expected mirror: docs/plugins/<slug>/<rel> -> source bytes, plus the
  // generated list.json / manifest.json at the docs/plugins root.
  const list = [];
  const manifest = {};
  for (const bundle of bundles) {
    const hasIcon = bundle.files.some(([rel]) => rel === 'icon.svg');
    list.push({
      id: bundle.id,
      client: `plugins/${bundle.slug}/client.js`,
      ...(hasIcon ? { icon: `plugins/${bundle.slug}/icon.svg` } : {}),
    });
    for (const [rel, abs] of bundle.files) {
      const bytes = await readFile(abs);
      manifest[`plugins/${bundle.slug}/${rel}`] = createHash('sha256').update(bytes).digest('hex');
    }
  }
  list.sort((a, b) => a.id.localeCompare(b.id));

  if (checkMode) {
    // Verify every expected mirror exists and matches its source byte-for-byte.
    const drift = [];
    for (const [rel, hash] of Object.entries(manifest)) {
      const full = join(here, rel);
      if (!(await exists(full))) {
        drift.push(`missing: ${rel}`);
        continue;
      }
      const actual = await hashFile(full);
      if (actual !== hash) drift.push(`differs: ${rel}`);
    }
    // Reject stale mirrors of bundles that no longer exist.
    let staleDirs = [];
    try {
      staleDirs = (await readdir(outDir, { withFileTypes: true }))
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .filter((name) => !bundles.some((b) => b.slug === name));
    } catch {
      /* docs/plugins absent: nothing stale */
    }
    for (const name of staleDirs) drift.push(`stale mirror directory: plugins/${name}`);

    if (drift.length) {
      console.error('docs/plugins is out of date — run `node docs/sync.mjs`:');
      for (const line of drift) console.error('  ' + line);
      process.exit(1);
    }
    console.log(`OK: ${bundles.length} bundle(s), ${Object.keys(manifest).length} file(s) in sync`);
    return;
  }

  // Mirror mode.
  await mkdir(outDir, { recursive: true });
  for (const bundle of bundles) {
    const dest = join(outDir, bundle.slug);
    await rm(dest, { recursive: true, force: true });
    for (const [rel, abs] of bundle.files) {
      const target = join(dest, rel);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, await readFile(abs));
    }
    console.log(`mirrored ${bundle.id} -> docs/plugins/${bundle.slug}/ (${bundle.files.length} file(s))`);
  }

  // Prune mirrors of bundles that no longer exist.
  try {
    const onDisk = (await readdir(outDir, { withFileTypes: true }))
      .filter((e) => e.isDirectory())
      .map((e) => e.name);
    for (const name of onDisk) {
      if (!bundles.some((b) => b.slug === name)) {
        await rm(join(outDir, name), { recursive: true, force: true });
        console.log(`pruned stale mirror docs/plugins/${name}`);
      }
    }
  } catch {
    /* nothing to prune */
  }

  await writeFile(join(outDir, 'list.json'), JSON.stringify(list, null, 2) + '\n');
  await writeFile(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`wrote docs/plugins/list.json (${list.length} entries) and manifest.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});