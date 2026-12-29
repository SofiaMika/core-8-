import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Keep the upstream license notices with the offline build.
const notices = {
  name: 'core-8-notices',
  apply: 'build',
  transformIndexHtml(html) {
    const packages = ['react', 'react-dom', 'scheduler', '@fontsource/jetbrains-mono', '@fontsource/pixelify-sans']
    const licenses = packages.map(pkg => pkg + '\n' +
      readFileSync(new URL('./node_modules/' + pkg + '/LICENSE', import.meta.url), 'utf8'))
    return html.replace('</body>', '<!--\n' + licenses.join('\n\n').replaceAll('--', '–') + '\n-->\n</body>')
  },
}

export default defineConfig({
  plugins: [notices, viteSingleFile()],
  esbuild: { jsx: 'automatic' },
  build: { target: 'es2020', reportCompressedSize: false },
})
