// Package the same production bundle for use without an HTTP server.
import fs from 'node:fs'
const read = (file) => fs.readFileSync('dist/' + file, 'utf8')
const html = read('index.html')
const js = read(html.match(/src="(.+?\.js)"/)[1])
const css = read(html.match(/href="(.+?\.css)"/)[1])
const result = html
  .replace(/<script type="module"[^>]*><\/script>/, '')
  .replace(/<link rel="manifest"[^>]*>/, '')
  .replace(
    './icon.svg',
    () => 'data:image/svg+xml;base64,' + Buffer.from(read('icon.svg')).toString('base64'),
  )
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>')
  .replace(
    '</body>',
    () => '<script type="module">' + js.replaceAll('</script', '<\\/script') + '</script></body>',
  )
fs.writeFileSync('dist/ER-sim.html', result)
