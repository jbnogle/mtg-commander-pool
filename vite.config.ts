import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Relative paths so the build works under any GitHub Pages repo name.
export default defineConfig({ base: './', plugins: [react()] })
