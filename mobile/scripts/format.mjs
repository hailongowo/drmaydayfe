import { globSync, readFileSync, writeFileSync } from 'node:fs';
import ts from 'typescript';

const check = process.argv.includes('--check');
const options = {
  ...ts.getDefaultFormatCodeSettings('\n'),
  indentSize: 2,
  tabSize: 2,
  convertTabsToSpaces: true,
};

const files = globSync(['*.js', 'scripts/**/*.mjs', '{src,test}/**/*.{ts,tsx}']);
const service = ts.createLanguageService({
  ...ts.sys,
  getCompilationSettings: () => ({ allowJs: true }),
  getScriptFileNames: () => files,
  getScriptVersion: () => '1',
  getScriptSnapshot: file => ts.ScriptSnapshot.fromString(readFileSync(file, 'utf8')),
  getDefaultLibFileName: ts.getDefaultLibFilePath,
}, undefined, ts.LanguageServiceMode.Syntactic);

for (const file of files) {
  const input = readFileSync(file, 'utf8');
  const edits = service.getFormattingEditsForDocument(file, options);
  let output = input;
  for (const { span, newText } of edits.reverse()) {
    output = output.slice(0, span.start) + newText + output.slice(span.start + span.length);
  }
  output = output.replace(/[ \t]+$/gm, '').replaceAll('\r\n', '\n').trimEnd() + '\n';
  if (input === output) continue;
  if (check) {
    console.error(file);
    process.exitCode = 1;
  } else {
    writeFileSync(file, output);
  }
}
