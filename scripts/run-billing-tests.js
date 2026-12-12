const { spawnSync } = require('node:child_process');
const { rmSync } = require('node:fs');
const path = require('node:path');

// Testes de unidade da cobrança (entitlement + webhook do Asaas) e do código de vínculo do WhatsApp. Mesmo esquema do run-period-tests:
// compila só os módulos puros com tsc e roda com node --test. Não usa banco, rede nem .env.
const projectRoot = process.cwd();
const outDir = path.join(projectRoot, '.tmp', 'billing-tests');
const tscBin = path.join(projectRoot, 'node_modules', 'typescript', 'bin', 'tsc');

const testFiles = [
  'tests/billing/entitlement.test.ts',
  'tests/billing/asaas-webhook.test.ts',
  'tests/billing/whatsapp-link-code.test.ts',
];

const sourceFiles = [
  ...testFiles,
  'lib/billing/entitlement-core.ts',
  'lib/billing/usage-core.ts',
  'lib/billing/document.ts',
  'lib/billing/asaas/rules.ts',
  'lib/billing/asaas/webhook-processor.ts',
  'lib/whatsapp/link-code.ts',
];

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: projectRoot,
    stdio: 'inherit',
    shell: false,
  });

  if (typeof result.status === 'number' && result.status !== 0) {
    process.exit(result.status);
  }

  if (result.error) {
    console.error(result.error);
    process.exit(1);
  }
}

try {
  rmSync(outDir, { recursive: true, force: true });

  run(process.execPath, [
    tscBin,
    '--module',
    'commonjs',
    '--target',
    'es2020',
    '--moduleResolution',
    'node',
    '--strict',
    '--esModuleInterop',
    '--skipLibCheck',
    '--types',
    'node',
    '--outDir',
    outDir,
    '--rootDir',
    '.',
    ...sourceFiles,
  ]);

  run(process.execPath, ['--test', ...testFiles.map((file) => path.join(outDir, file.replace(/\.ts$/, '.js')))]);
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
