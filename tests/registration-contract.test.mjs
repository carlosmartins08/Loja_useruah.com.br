import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../lib/registration-contract.ts', import.meta.url), 'utf8');
const objectValidationSource = await readFile(new URL('../lib/object-validation.ts', import.meta.url), 'utf8');
const compilerOptions = {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
};
const objectValidationModule = ts.transpileModule(objectValidationSource, compilerOptions).outputText;
const objectValidationUrl = `data:text/javascript;base64,${Buffer.from(objectValidationModule).toString('base64')}`;
const compiled = ts.transpileModule(source, compilerOptions).outputText.replace(
  "from '@/lib/object-validation';",
  `from '${objectValidationUrl}';`
);
assert.equal(compiled.includes('@/lib/object-validation'), false, 'object-validation alias must resolve before loading the contract');
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
const {
  canonicalizeRegistrationDraft,
  isValidEmail,
  isValidRegistrationPayload,
  isValidRegistrationUpdatePayload,
  MAX_REGISTRATION_FULL_NAME_LENGTH,
  MAX_REGISTRATION_PASSWORD_LENGTH,
  REGISTRATION_DRAFT_TEXT_FIELDS,
} = await import(moduleUrl);

const EXPECTED_DRAFT_TEXT_FIELDS = [
  'fullName', 'email', 'phone', 'cpf', 'interest', 'institutionName', 'cnpj', 'communitySize',
  'leaderName', 'whatsapp', 'artisticName', 'creativeEmail', 'portfolioUrl', 'manifesto',
];
assert.deepEqual(REGISTRATION_DRAFT_TEXT_FIELDS, EXPECTED_DRAFT_TEXT_FIELDS);

const validDraft = Object.fromEntries(EXPECTED_DRAFT_TEXT_FIELDS.map((field) => [field, '']));
validDraft.termsAccepted = false;

function registrationPayload(draft = validDraft, persona = 'ALMA', email = 'pessoa@example.com') {
  return {
    persona,
    fullName: 'Pessoa Teste',
    email,
    termsAccepted: true,
    draft,
  };
}

test('registration draft accepts current form fields and rejects unknown or mistyped fields', async (t) => {
  await t.test('shares the email syntax contract with login input validation', () => {
    assert.equal(isValidEmail('pessoa@example.com'), true);
    assert.equal(isValidEmail(' person@example.com '), true);
    assert.equal(isValidEmail('abcd'), false);
    assert.equal(isValidEmail('pessoa@'), false);
  });

  await t.test('accepts the shared fields sent by the current form', () => {
    assert.equal(isValidRegistrationPayload({ ...registrationPayload(), password: 'secret123' }), true);
    assert.equal(isValidRegistrationUpdatePayload(registrationPayload()), true);
  });

  await t.test('rejects password and administrative metadata from draft', () => {
    assert.equal(isValidRegistrationPayload({
      ...registrationPayload({ ...validDraft, password: 'secret123' }),
      password: 'secret123',
    }), false);
    assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, lastActionBy: 'forged' })), false);
    assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, lastReminderAt: 'forged' })), false);
  });

  await t.test('rejects unexpected top-level fields and password in profile updates', () => {
    assert.equal(isValidRegistrationUpdatePayload({ ...registrationPayload(), password: 'secret123' }), false);
    assert.equal(isValidRegistrationUpdatePayload({ ...registrationPayload(), role: 'platform_admin' }), false);
    assert.equal(isValidRegistrationPayload({ ...registrationPayload(), password: 'secret123', status: 'active' }), false);
  });

  await t.test('rejects non-string fields and non-boolean draft consent', () => {
    assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, phone: { value: '123' } })), false);
    assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, termsAccepted: 'true' })), false);
  });

  await t.test('enforces the declared top-level name and password boundaries', () => {
    assert.equal(isValidRegistrationUpdatePayload({ ...registrationPayload(), fullName: 'A'.repeat(3) }), true);
    assert.equal(isValidRegistrationUpdatePayload({ ...registrationPayload(), fullName: 'Ab' }), false);
    assert.equal(isValidRegistrationUpdatePayload({ ...registrationPayload(), fullName: 'A'.repeat(MAX_REGISTRATION_FULL_NAME_LENGTH) }), true);
    assert.equal(isValidRegistrationUpdatePayload({ ...registrationPayload(), fullName: 'A'.repeat(MAX_REGISTRATION_FULL_NAME_LENGTH + 1) }), false);
    assert.equal(isValidRegistrationPayload({ ...registrationPayload(), password: 'x'.repeat(6) }), true);
    assert.equal(isValidRegistrationPayload({ ...registrationPayload(), password: 'x'.repeat(5) }), false);
    assert.equal(isValidRegistrationPayload({ ...registrationPayload(), password: 'x'.repeat(MAX_REGISTRATION_PASSWORD_LENGTH) }), true);
    assert.equal(isValidRegistrationPayload({ ...registrationPayload(), password: 'x'.repeat(MAX_REGISTRATION_PASSWORD_LENGTH + 1) }), false);
  });

  await t.test('applies the UI maximum to all draft name fields while keeping them optional', () => {
    for (const field of ['fullName', 'leaderName', 'artisticName']) {
      assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, [field]: '' })), true);
      assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, [field]: 'A'.repeat(MAX_REGISTRATION_FULL_NAME_LENGTH) })), true);
      assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, [field]: 'A'.repeat(MAX_REGISTRATION_FULL_NAME_LENGTH + 1) })), false);
    }
  });

  await t.test('uses top-level consent as the canonical metadata value', () => {
    assert.equal(canonicalizeRegistrationDraft({ ...validDraft, termsAccepted: false }, true).termsAccepted, true);
    assert.equal(canonicalizeRegistrationDraft({ ...validDraft, termsAccepted: true }, false).termsAccepted, false);
  });

  await t.test('preserves incomplete profiles but validates non-empty ALMA and FAROL contact fields', () => {
    assert.equal(isValidRegistrationUpdatePayload(registrationPayload()), true);
    assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, phone: 'telefone' })), false);
    assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, cpf: '12345' })), false);
    assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, phone: '(11) 99999-9999', cpf: '123.456.789-01' })), true);
    assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, phone: '123456789' })), false);
    assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, phone: '1234567890' })), true);
    assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, phone: '123456789012' })), false);
    assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, phone: 'abc1234567890' })), false);
    assert.equal(isValidRegistrationPayload({ ...registrationPayload({ ...validDraft, phone: '12345' }), password: 'secret123' }), false);

    const farol = (draft) => registrationPayload(draft, 'FAROL');
    assert.equal(isValidRegistrationUpdatePayload(farol({ ...validDraft, cnpj: '' })), true);
    assert.equal(isValidRegistrationUpdatePayload(farol({ ...validDraft, cnpj: '12.345.678/0001-90', whatsapp: '(11) 99999-9999' })), true);
    assert.equal(isValidRegistrationUpdatePayload(farol({ ...validDraft, cnpj: '12.345.678/0001-9' })), false);
    assert.equal(isValidRegistrationUpdatePayload(farol({ ...validDraft, whatsapp: 'telefone' })), false);
  });

  await t.test('rejects oversized raw contact values within the request body limit', () => {
    const padding = ' '.repeat(12_000);
    const oversizedPhone = registrationPayload({ ...validDraft, phone: `${padding}1234567890` });
    const oversizedEmail = registrationPayload({ ...validDraft, email: `${padding}pessoa@example.com` });
    assert.ok(Buffer.byteLength(JSON.stringify(oversizedPhone)) < 16 * 1024);
    assert.ok(Buffer.byteLength(JSON.stringify(oversizedEmail)) < 16 * 1024);
    assert.equal(isValidRegistrationUpdatePayload(oversizedPhone), false);
    assert.equal(isValidRegistrationUpdatePayload(oversizedEmail), false);
    assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, cpf: `${padding}12345678901` })), false);
    assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, creativeEmail: `${padding}artista@example.com` }, 'SOPRO')), false);
    assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, whatsapp: `${padding}1234567890` }, 'FAROL')), false);
    assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, cnpj: `${padding}12345678000190` }, 'FAROL')), false);
    assert.equal(isValidRegistrationUpdatePayload(registrationPayload({ ...validDraft, whatsapp: `${padding}1234567890` }, 'ALMA')), false);
  });

  await t.test('validates non-empty SOPRO email and portfolio URL syntax', () => {
    const sopro = (draft) => registrationPayload(draft, 'SOPRO', 'artista@example.com');
    assert.equal(isValidRegistrationUpdatePayload(sopro({ ...validDraft, creativeEmail: 'artista@example.com', portfolioUrl: 'https://example.com/portfolio' })), true);
    assert.equal(isValidRegistrationUpdatePayload(sopro({ ...validDraft, creativeEmail: 'not-an-email', portfolioUrl: 'https://example.com' })), false);
    assert.equal(isValidRegistrationUpdatePayload(sopro({ ...validDraft, creativeEmail: 'artista@example.com', portfolioUrl: 'not-a-url' })), false);
    assert.equal(isValidRegistrationUpdatePayload(sopro({ ...validDraft, creativeEmail: 'artista@example.com', portfolioUrl: 'javascript:alert(1)' })), false);
    assert.equal(isValidRegistrationUpdatePayload(sopro({ ...validDraft, creativeEmail: 'artista@example.com', portfolioUrl: 'mailto:artista@example.com' })), false);
    assert.equal(isValidRegistrationUpdatePayload(sopro({ ...validDraft, creativeEmail: 'artista@example.com', portfolioUrl: 'ftp://example.com' })), false);
    assert.equal(isValidRegistrationUpdatePayload(sopro({ ...validDraft, creativeEmail: 'artista@example.com', portfolioUrl: 'http://example.com/portfolio' })), true);
    assert.equal(isValidRegistrationUpdatePayload(sopro({ ...validDraft, creativeEmail: 'artista@example.com', portfolioUrl: 'https://user:secret@example.com' })), false);
    assert.equal(isValidRegistrationUpdatePayload(sopro({ ...validDraft, creativeEmail: `a${'a'.repeat(250)}@example.com` })), false);
  });
});
