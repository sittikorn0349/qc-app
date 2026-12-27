// Lint gate for the app (review: catch clashes before they run, e.g. two functions with the same name
// in one scope, where the later one silently replaces the earlier). Run: npx eslint (see tests/lint.sh)
import globals from 'globals';
import html from 'eslint-plugin-html';
export default [
  { ignores: ['libs/**', 'tests/**', 'supabase/**', 'node_modules/**', 'android/**', '**/*.min.js'] },
  {
    files: ['*.js', 'seller/*.js', '*.html'],
    plugins: { html },
    languageOptions: {
      ecmaVersion: 2018, sourceType: 'script',
      globals: { ...globals.browser, QC: 'readonly', module: 'readonly', QCU: 'readonly', QCPlan: 'readonly', supabase: 'readonly', JSZip: 'readonly', jspdf: 'readonly', html2canvas: 'readonly', pdfjsLib: 'readonly' }
    },
    rules: {
      'no-redeclare': ['error', { builtinGlobals: false }],
      'no-func-assign': 'error',
      'no-dupe-keys': 'error',
      'no-dupe-args': 'error',
      'no-duplicate-case': 'error',
      'no-undef': 'error',
      'no-unreachable': 'error',
      'no-self-assign': 'error',
      'no-const-assign': 'error',
      'no-dupe-else-if': 'error',
      'use-isnan': 'error',
      'valid-typeof': 'error',
      'no-unsafe-negation': 'error'
    }
  }
];
