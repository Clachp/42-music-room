import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
      'no-console': process.env.NODE_ENV === 'production' ? 'warn' : 'off',
      'no-debugger': process.env.NODE_ENV === 'production' ? 'warn' : 'off',
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.name='fetch']",
          message:
            "Use apiFetch()/request() from '@services/apiFetch' instead of the raw fetch(). " +
            'Native (Capacitor) sessions authenticate via a Bearer token that raw fetch() ' +
            "never attaches - only apiFetch() does, alongside 401 refresh handling.",
        },
      ],
    },
  },
  {
    // Raw fetch() is legitimate here: apiFetch.ts *is* the wrapper, these
    // Authentication.service.ts calls run before any session/token exists,
    // and LocationAutofillInput.tsx calls a public third-party API, not ours.
    files: [
      'src/services/apiFetch.ts',
      'src/services/Authentication.service.ts',
      'src/shared/components/location-autofill/LocationAutofillInput.tsx',
    ],
    rules: {
      'no-restricted-syntax': 'off',
    },
  },
)
