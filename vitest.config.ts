import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config.ts'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      projects: [
        {
          extends: true,
          test: {
            name: 'node',
            environment: 'node',
            include: ['shared/**/*.test.ts', 'server/**/*.test.ts'],
            // O 1º teste de cada arquivo sobe o PGlite e migra o template; sob carga passa de 5 s.
            testTimeout: 30_000,
          },
        },
        {
          extends: true,
          test: {
            name: 'jsdom',
            environment: 'jsdom',
            include: ['src/**/*.test.{ts,tsx}'],
            setupFiles: ['./src/test/setup.ts'],
            // Testes de tela com mock e timers passam de 5 s quando a suíte inteira roda em paralelo.
            testTimeout: 15_000,
          },
        },
      ],
    },
  }),
)
