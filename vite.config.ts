import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import vue from '@vitejs/plugin-vue'
import dts from 'vite-plugin-dts'
import { defineConfig } from 'vite'

const alias = {
  'glass-design-vue': fileURLToPath(new URL('./src/index.ts', import.meta.url)),
}

export default defineConfig(({ mode }) => {
  if (mode === 'test') {
    return {
      plugins: [vue()],
      resolve: { alias },
      test: {
        environment: 'jsdom',
        include: ['test/**/*.spec.ts'],
        setupFiles: ['test/setup.ts'],
      },
    }
  }

  if (mode === 'lab') {
    return {
      root: fileURLToPath(new URL('./lab', import.meta.url)),
      plugins: [vue(), react()],
      resolve: { alias },
      server: { port: 5188 },
    }
  }

  if (mode.startsWith('playground')) {
    return {
      root: fileURLToPath(new URL('./playground', import.meta.url)),
      plugins: [vue()],
      resolve: { alias },
      build: {
        outDir: fileURLToPath(new URL('./playground/dist', import.meta.url)),
        emptyOutDir: true,
      },
      server: { port: 5183 },
    }
  }

  return {
    plugins: [
      vue(),
      dts({
        include: ['src'],
        entryRoot: 'src',
        insertTypesEntry: true,
      }),
    ],
    build: {
      lib: {
        entry: {
          index: fileURLToPath(new URL('./src/index.ts', import.meta.url)),
          tokens: fileURLToPath(new URL('./src/tokens.ts', import.meta.url)),
        },
        formats: ['es', 'cjs'],
        fileName: (format, name) => `${name}.${format === 'es' ? 'js' : 'cjs'}`,
      },
      rollupOptions: { external: ['vue'], output: { exports: 'named' } },
      cssCodeSplit: false,
      sourcemap: true,
      minify: false,
    },
  }
})
