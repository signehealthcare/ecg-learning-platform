import react from '@vitejs/plugin-react'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

/** Writes dist/sw.js with the list of files to keep offline (app code, styles, icons, the home-page heart). */
function serviceWorker(): Plugin {
  return {
    name: 'wavementor-sw',
    apply: 'build',
    closeBundle() {
      const dist = 'dist'
      const walk = (d: string): string[] => readdirSync(d).flatMap(f => statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)])
      const files = walk(dist).map(f => '/' + relative(dist, f).split('\\').join('/'))
        .filter(f => /^\/(assets|icons|models\/bp3d-section)\//.test(f) || ['/index.html', '/favicon.svg', '/manifest.webmanifest'].includes(f))
      const version = Date.now().toString(36)
      const sw = readFileSync('src/sw-template.js', 'utf8').replace('__VERSION__', version).replace('__PRECACHE__', JSON.stringify(files))
      writeFileSync(join(dist, 'sw.js'), sw)
    },
  }
}

// Website and store apps: absolute base and real routes.
// Single-file preview (claude.ai artifact): VITE_HASH_ROUTER=1 gives a relative base and hash routes.
const preview = !!process.env.VITE_HASH_ROUTER

// Vercel preview deployments (any branch except main) are behind Vercel login, so they are the clinical
// reviewer site and show draft units. The production site shows signed-off units only.
if (process.env.VERCEL_ENV === 'preview' && !process.env.VITE_REVIEWER_MODE) process.env.VITE_REVIEWER_MODE = '1'

export default defineConfig({
  base: preview ? './' : '/',
  plugins: preview ? [react()] : [react(), serviceWorker()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
})
