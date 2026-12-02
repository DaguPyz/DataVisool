/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import path from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';

const appRoot = fileURLToPath(new URL('../', import.meta.url));
const sdkSource = path.resolve(appRoot, '../datavisool-sdk/src');
const pluginContracts = path.join(sdkSource, 'plugin/contracts');
const serviceKeyFile = path.join(sdkSource, 'plugin/ServiceKey.ts');

export function createPluginSourceProgram(files) {
    const config = ts.getParsedCommandLineOfConfigFile(path.join(appRoot, 'tsconfig.json'), {}, {
        ...ts.sys,
        onUnRecoverableConfigFileDiagnostic(diagnostic) {
            throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
        },
    });
    if (config.errors.length) {
        throw new Error(config.errors.map(error => ts.flattenDiagnosticMessageText(error.messageText, '\n')).join('\n'));
    }
    return ts.createProgram(files, {
        ...config.options,
        paths: {
            ...config.options.paths,
            '@datavisool/sdk/plugin': [path.join(sdkSource, 'plugin.ts')],
            '@datavisool/sdk/plugin/contracts/*': [path.join(pluginContracts, '*.ts')],
        },
    });
}

export function declaration(checker, name) {
    let symbol = checker.getSymbolAtLocation(name);
    if (symbol && (symbol.flags & ts.SymbolFlags.Alias)) symbol = checker.getAliasedSymbol(symbol);
    return symbol?.valueDeclaration ?? symbol?.declarations?.[0];
}

/** Read the ID and value type from an exported SDK service key without executing plugin code. */
export function resolveServiceKey(checker, reference) {
    if (!reference) return;
    const variable = declaration(checker, reference);
    if (!variable || !ts.isVariableDeclaration(variable) || !ts.isIdentifier(variable.name)
        || !variable.initializer || !ts.isCallExpression(variable.initializer)) return;
    const file = variable.getSourceFile().fileName;
    const statement = variable.parent.parent;
    if (!file.startsWith(pluginContracts + path.sep)
        || !(variable.parent.flags & ts.NodeFlags.Const)
        || !ts.isVariableStatement(statement)
        || !statement.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword)) return;

    const factory = declaration(checker, variable.initializer.expression);
    const [id] = variable.initializer.arguments;
    const [type] = variable.initializer.typeArguments ?? [];
    if (factory?.getSourceFile().fileName !== serviceKeyFile || !id || !ts.isStringLiteralLike(id) || !type) return;
    return {name: id.text, key: variable.name.text, file, type};
}
