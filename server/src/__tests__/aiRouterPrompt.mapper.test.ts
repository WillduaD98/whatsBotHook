// El prompt de la IA que dirige los mensajes que hoy dan "no te entendí" (mappers/aiRouterPrompt.mapper.ts, spec-23),
// sin red. Esperados desde spec-23:
// - "Lista de destinos" (aprobada por WD: "1.- si"): los 12 destinos con su descripción y sus ejemplos, tal cual.
// - "Inventario de construcción" (4) y "Precisiones" del paso 1 (d)/(e): al texto del cliente primero se le tapan las
//   secuencias de 4 o más dígitos (un # por dígito) y después se recorta a 300 code points con "…" (literal).
import { describe, expect, it } from 'vitest';
import { buildAiRouterSystemPrompt, buildAiRouterUserText } from '../mappers/aiRouterPrompt.mapper.js';

/** La línea de cada destino, con la descripción y los ejemplos de la tabla del spec. */
const ROUTE_LINES = [
  '- QUIERO_CREDITO: quiere pedir un crédito o préstamo. Ejemplos: "me pueden prestar", "ocupo un préstamo pa mi negocio"',
  '- REQUISITOS: pregunta qué papeles o condiciones piden. Ejemplos: "q ocupo para el credito", "piden aval?"',
  '- MONTOS_PLAZOS: pregunta cuánto prestan, a cuántas semanas, cuánto se paga. Ejemplos: "hasta cuanto dan", "cuanto pago a la semana"',
  '- COMO_FUNCIONA: pregunta cómo funciona el crédito o el proceso. Ejemplos: "como es el tramite", "como le hago"',
  '- CONFIANZA: duda si es real, si es fraude, quiénes son. Ejemplos: "es seguro?", "no es estafa?"',
  '- HORARIOS: pregunta a qué hora atienden. Ejemplos: "a q hora abren", "atienden sabado?"',
  '- SUCURSAL: pregunta dónde están o la dirección. Ejemplos: "donde estan ubicados", "tienen oficina en leon?"',
  '- DATOS_PAGO: quiere saber a dónde pagar, la cuenta, la CLABE, la referencia, el número de concepto o cuánto debe. Ejemplos: "a q cuenta deposito", "pasame la clabe", "cual es el numero de concepto"',
  '- YA_PAGUE: dice que ya pagó o quiere mandar su comprobante. Ejemplos: "ya deposite en oxxo", "te mando mi ticket"',
  '- ATENCION: pide hablar con una persona, o tiene una queja o un problema que el bot no resuelve. Ejemplos: "quiero hablar con alguien", "me cobraron de mas"',
  '- SALUDO: solo saluda o agradece, sin pedir nada. Ejemplos: "buenas tardes", "ok gracias"',
  '- NO_SE: cualquier otra cosa, o si no está claro. Ejemplos: "como ves esta linea de codigo", "jajaja"'
];

describe('buildAiRouterSystemPrompt · instrucciones y los 12 destinos', () => {
  const prompt = buildAiRouterSystemPrompt();

  it.each(ROUTE_LINES)('trae la línea %j', (line) => {
    expect(prompt.split('\n')).toContain(line);
  });

  it('los 12 destinos van después de "Destinos:", en el orden de la tabla, y el prompt no cambia entre llamadas', () => {
    const lines = prompt.split('\n');
    const start = lines.indexOf('Destinos:');
    expect(lines.slice(start + 1)).toStrictEqual(ROUTE_LINES);
    expect(buildAiRouterSystemPrompt()).toBe(prompt);
  });
});

describe('buildAiRouterUserText · lo que se le manda a la IA del mensaje del cliente', () => {
  it.each([
    ['sin dígitos largos → igual', 'hasta cuanto dan a 8 semanas', 'hasta cuanto dan a 8 semanas'],
    ['teléfono y crédito → tapados', 'soy 5512345678 crédito 001234', 'soy ########## crédito ######'],
    ['301 caracteres → 300 + "…"', 'a'.repeat(301), `${'a'.repeat(300)}…`],
    ['300 exactos → igual', 'a'.repeat(300), 'a'.repeat(300)]
  ])('%s', (_label, text, sent) => {
    expect(buildAiRouterUserText({ text })).toBe(sent);
  });

  it('primero se tapa y después se recorta: un número largo al final no se manda partido', () => {
    expect(buildAiRouterUserText({ text: `${'a'.repeat(296)}5512345678` })).toBe(`${'a'.repeat(296)}####…`);
  });
});
