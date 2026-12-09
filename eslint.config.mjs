import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', '**/.angular/**', 'docs/**', '.changeset/**'] },
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,mjs,js}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
);
