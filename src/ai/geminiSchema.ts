import { irJsonSchema } from '../core';

const NODE_DEF_REF = '#/$defs/IRNode';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function resolveLocalRef(
  root: Record<string, unknown>,
  ref: string,
): Record<string, unknown> | null {
  if (!ref.startsWith('#/')) {
    return null;
  }
  let current: unknown = root;
  for (const segment of ref.slice(2).split('/')) {
    if (!isPlainObject(current)) {
      return null;
    }
    current = current[segment];
  }
  return isPlainObject(current) ? current : null;
}

/**
 * Simplifica um campo de nó do JSON Schema (Zod) para o subconjunto leve suportado
 * pelo compilador de autômatos (FSM) do Gemini Structured Outputs:
 * resolve `$ref` locais de tipos primitivos compartilhados, preserva a recursão do nó
 * como `{ $ref: '#/$defs/IRNode' }` e remove regex `pattern`, `minLength`/`maxLength`,
 * `minimum`/`maximum` e `prefixItems` que causam "too many states for serving".
 * A validação estrita completa continua garantida por `validateIR()` + loop de reparo.
 */
function simplifyFieldSchema(
  root: Record<string, unknown>,
  schema: Record<string, unknown>,
  nodeRefTarget: string,
  visited: ReadonlySet<string>,
): Record<string, unknown> {
  const ref = schema['$ref'];
  if (typeof ref === 'string') {
    if (ref === nodeRefTarget || ref === '#/properties/root' || visited.has(ref)) {
      return { $ref: NODE_DEF_REF };
    }
    const target = resolveLocalRef(root, ref);
    if (!target) {
      return { $ref: NODE_DEF_REF };
    }
    const nextVisited = new Set(visited);
    nextVisited.add(ref);
    return simplifyFieldSchema(root, target, nodeRefTarget, nextVisited);
  }

  const type = schema['type'];
  if (type === 'array') {
    const items = schema['items'];
    if (isPlainObject(items)) {
      return { type: 'array', items: simplifyFieldSchema(root, items, nodeRefTarget, visited) };
    }
    const prefixItems = schema['prefixItems'];
    if (Array.isArray(prefixItems) && prefixItems.length > 0 && isPlainObject(prefixItems[0])) {
      return {
        type: 'array',
        items: simplifyFieldSchema(root, prefixItems[0], nodeRefTarget, visited),
      };
    }
    return { type: 'array', items: { type: 'number' } };
  }

  if (type === 'integer' || type === 'number' || type === 'boolean' || type === 'string') {
    return { type };
  }

  return { type: 'string' };
}

function collectNodeVariants(raw: Record<string, unknown>): {
  readonly nodeRefTarget: string;
  readonly variants: readonly Record<string, unknown>[];
} {
  const rootProps = isPlainObject(raw['properties']) ? raw['properties'] : undefined;
  const rawRoot = rootProps && isPlainObject(rootProps['root']) ? rootProps['root'] : undefined;
  if (!rawRoot) {
    return { nodeRefTarget: '#/properties/root', variants: [] };
  }

  const rootRef = typeof rawRoot['$ref'] === 'string' ? rawRoot['$ref'] : '#/properties/root';
  const resolvedRoot =
    typeof rawRoot['$ref'] === 'string'
      ? (resolveLocalRef(raw, rawRoot['$ref']) ?? rawRoot)
      : rawRoot;

  const unionList = Array.isArray(resolvedRoot['anyOf'])
    ? resolvedRoot['anyOf']
    : Array.isArray(resolvedRoot['oneOf'])
      ? resolvedRoot['oneOf']
      : [];

  const variants = unionList.filter((entry): entry is Record<string, unknown> =>
    isPlainObject(entry),
  );
  return { nodeRefTarget: rootRef, variants };
}

/**
 * Deriva de `irJsonSchema()` um JSON Schema compacto compatível com `responseJsonSchema` do Gemini:
 * - remove `$schema` e qualquer irmão não-`$` em `$ref`;
 * - consolida as 13 variantes de `anyOf` em um único `$defs.IRNode` com `type.enum`, evitando
 *   explosão de estados ("too many states for serving") no decodificador restrito do Gemini;
 * - mantém arestas recursivas (`child`, `children`, `base`, `subtract`) opcionais e sem `minItems >= 1`.
 */
export function buildGeminiIrSchema(): Record<string, unknown> {
  const raw = irJsonSchema();
  const { nodeRefTarget, variants } = collectNodeVariants(raw);

  const nodeTypes: string[] = [];
  const mergedNodeProps: Record<string, unknown> = {};

  for (const variant of variants) {
    const props = isPlainObject(variant['properties']) ? variant['properties'] : undefined;
    if (!props) continue;

    for (const [propName, propSchema] of Object.entries(props)) {
      if (!isPlainObject(propSchema)) continue;

      if (propName === 'type') {
        const typeConst = propSchema['const'];
        if (typeof typeConst === 'string' && !nodeTypes.includes(typeConst)) {
          nodeTypes.push(typeConst);
        }
        continue;
      }

      if (!(propName in mergedNodeProps)) {
        mergedNodeProps[propName] = simplifyFieldSchema(raw, propSchema, nodeRefTarget, new Set());
      }
    }
  }

  const orderedNodeProps: Record<string, unknown> = {
    id: { type: 'string' },
    type: { type: 'string', enum: nodeTypes },
    ...mergedNodeProps,
  };

  return {
    type: 'object',
    properties: {
      schemaVersion: { type: 'integer', enum: [1] },
      units: { type: 'string', enum: ['mm'] },
      name: { type: 'string' },
      root: { $ref: NODE_DEF_REF },
    },
    required: ['schemaVersion', 'units', 'root'],
    $defs: {
      IRNode: {
        type: 'object',
        properties: orderedNodeProps,
        required: ['id', 'type'],
      },
    },
  };
}
