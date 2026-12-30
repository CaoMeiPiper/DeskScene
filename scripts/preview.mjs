import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
const pets = process.argv.includes('--pets')
const dist = resolve('dist')
const files = new Map()
let assets
if (pets) {
  const { build } = await import('vite')
  const { output } = await build({
    build: { write: false },
    plugins: [
      {
        name: 'deskscene-friends-showroom',
        enforce: 'pre',
        transform(source, id) {
          if (id.replaceAll('\\', '/').endsWith('/src/main.ts'))
            return "import '../scripts/pets-showroom.mjs'\n" + source
        },
      },
    ],
  })
  for (const asset of output)
    files.set(asset.fileName, asset.type === 'chunk' ? asset.code : String(asset.source))
  files.set('mark.svg', await readFile('public/mark.svg', 'utf8'))
  assets = [...files.keys()].filter((name) => /^assets\/[^/]+\.(?:js|css)$/.test(name)).map((s) => s.slice(7))
} else {
  assets = (await readdir(resolve(dist, 'assets'))).filter((x) => /\.(?:js|css)$/.test(x))
}
const read = (name) => (pets ? files.get(name) : readFile(resolve(dist, name), 'utf8'))
if (assets.length !== 2) throw Error('Build the regular offline bundle before generating the preview.')
const logo = 'data:image/svg+xml;base64,' + Buffer.from(await read('mark.svg')).toString('base64')
const js = (await read('assets/' + assets.find((k) => k.endsWith('.js'))))
  .replaceAll('/mark.svg', logo)
  .replaceAll(/<\/script/gi, '<\\/script')
const css = (await read('assets/' + assets.find((k) => k.endsWith('.css')))).replaceAll(
  /<\/style/gi,
  '<\\/style',
)
const html = (await read('index.html'))
  .replaceAll('/mark.svg', logo)
  .replace(/<link [^>]*href="\/assets\/[^>]*>/, () => '<style>' + css + '</style>')
  .replace(/<script [^>]*src="\/assets\/[^"]+"><\/script>/, () => '<script type="module">' + js + '</script>')
  .replace(
    '<title>DeskScene</title>',
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'\"><title>DeskScene · 离线预览</title>",
  )
const file = resolve(
  process.argv.slice(2).find((arg) => arg !== '--pets') ||
    (pets ? 'dist/DeskScene-Pets.html' : 'dist/DeskScene.html'),
)
await mkdir(dirname(file), { recursive: true })
const page = pets ? html.replace('DeskScene · 离线预览', 'DeskScene · 伙伴时光') : html
if (pets && !page.includes('ds.pets.showroom.v2')) throw Error('Missing playground entry')
await writeFile(file, page)
console.log('Created', file, Buffer.byteLength(page), 'bytes')
