import { defineConfig } from 'vite'

export default defineConfig({
  build: { license: { fileName: 'licenses.md' }, rolldownOptions: { input: ['index.html', 'simulator/index.html'] } }
})
