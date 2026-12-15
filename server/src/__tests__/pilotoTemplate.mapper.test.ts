// Tests del armado de las plantillas del piloto: el orden de bodyParams debe ser el de las variables dadas de alta en Meta
// (PILOTO_DROGA_DEL_PAGO.md §2). Si Meta recibe otro orden o número de parámetros, el cliente ve datos cruzados o falla el envío.
import { describe, it, expect } from 'vitest';
import { buildPilotoTemplate, parsePilotoTemplateName, toPilotoClientData } from '../mappers/pilotoTemplate.mapper';
import { PilotoError } from '../errors/PilotoErrores';
import type { PilotoClientData } from '../types/piloto.types';

const maria: PilotoClientData = { name: 'María López', streak: 7, level: 2, limit: 10000 };
// Nombre tal como viene en BD: "APELLIDO PATERNO APELLIDO MATERNO PRIMER NOMBRE SEGUNDO NOMBRE".
const clienteBd: PilotoClientData = { ...maria, name: 'LOPEZ HERNANDEZ MARIA GUADALUPE' };

// spec-55 E2 R1: los datos del cliente para las plantillas del piloto, una sola forma de armarlos (panel, recordatorios y
// gancho): el nombre del crédito y la racha, el nivel y el límite del perfil.
describe('toPilotoClientData', () => {
  it('nombre del crédito + racha, nivel y límite del perfil', () => {
    expect(toPilotoClientData({ credit: { nombre: 'RUIZ LOPEZ ANA MARIA' }, cliente: { racha: 4, nivel: 2, limite: 8000 } })).toStrictEqual({
      name: 'RUIZ LOPEZ ANA MARIA', streak: 4, level: 2, limit: 8000
    });
  });
});

describe('parsePilotoTemplateName', () => {
  it.each([['faltan_dos_dias_pago_racha'], ['streak_alert'], ['due_date_action'], ['prox_credito_gancho']])('acepta %s', (name) => {
    expect(parsePilotoTemplateName({ rawName: name })).toBe(name);
  });

  it('rechaza una plantilla que no es del piloto', () => {
    expect(() => parsePilotoTemplateName({ rawName: 'recordatorio_de_pago1' })).toThrow(PilotoError);
  });
});

describe('buildPilotoTemplate · faltan_dos_dias_pago_racha (día −2)', () => {
  const beneficio = 'un límite más alto en tu próximo crédito';

  it('body: {{1}} primer nombre · {{2}} monto sin $ · {{3}} racha · {{4}} beneficio; sin variable en el encabezado', () => {
    const armada = buildPilotoTemplate({ client: clienteBd, template: { name: 'faltan_dos_dias_pago_racha', amount: '$1,500', benefit: beneficio } });
    expect(armada.bodyParams).toEqual(['MARIA', '1,500', '7', beneficio]);
    expect(armada.headerText).toBeUndefined();
  });

  it('no pide fecha (la plantilla no la lleva)', () => {
    expect(() => buildPilotoTemplate({ client: clienteBd, template: { name: 'faltan_dos_dias_pago_racha', amount: '750', benefit: beneficio } })).not.toThrow();
  });

  it('la vista previa es el texto de Meta con los valores del cliente', () => {
    const { preview } = buildPilotoTemplate({ client: clienteBd, template: { name: 'faltan_dos_dias_pago_racha', amount: '750', benefit: beneficio } });
    expect(preview).toContain('*¡No rompas tu racha!*');
    expect(preview).toContain('Hola _MARIA,_ en *2 días toca tu pago de: $750* 🗓️');
    expect(preview).toContain('🔥 Llevas *7 pagos* seguidos a tiempo.');
    expect(preview).toContain(`puedes desbloquear: *${beneficio}* 🎁`);
    expect(preview).toContain('_Beneficios sujetos a aprobación._');
  });

  it.each([[undefined], [''], ['   ']])('beneficio %s → FALTA_BENEFICIO', (valor) => {
    expect(() =>
      buildPilotoTemplate({ client: clienteBd, template: { name: 'faltan_dos_dias_pago_racha', amount: '750', ...(valor !== undefined && { benefit: valor }) } })
    ).toThrow(expect.objectContaining({ pilotoCode: 'FALTA_BENEFICIO' }));
  });

  it('Meta no acepta saltos de línea en una variable → BENEFICIO_INVALIDO', () => {
    expect(() => buildPilotoTemplate({ client: clienteBd, template: { name: 'faltan_dos_dias_pago_racha', amount: '750', benefit: 'más plazos\ny mejor límite' } }))
      .toThrow(expect.objectContaining({ pilotoCode: 'BENEFICIO_INVALIDO' }));
  });

  it('más de 60 caracteres → BENEFICIO_INVALIDO; justo 60 sí pasa', () => {
    const base = { name: 'faltan_dos_dias_pago_racha' as const, amount: '750' };
    expect(() => buildPilotoTemplate({ client: clienteBd, template: { ...base, benefit: 'a'.repeat(61) } }))
      .toThrow(expect.objectContaining({ pilotoCode: 'BENEFICIO_INVALIDO' }));
    expect(buildPilotoTemplate({ client: clienteBd, template: { ...base, benefit: 'a'.repeat(60) } }).bodyParams[3]).toBe('a'.repeat(60));
  });

  it('los espacios de más se compactan (Meta rechaza más de 4 seguidos)', () => {
    const { bodyParams } = buildPilotoTemplate({ client: clienteBd, template: { name: 'faltan_dos_dias_pago_racha', amount: '750', benefit: '  más     plazos  ' } });
    expect(bodyParams[3]).toBe('más plazos');
  });

  it('monto inválido → MONTO_INVALIDO', () => {
    expect(() => buildPilotoTemplate({ client: clienteBd, template: { name: 'faltan_dos_dias_pago_racha', amount: 'abc', benefit: beneficio } }))
      .toThrow(expect.objectContaining({ pilotoCode: 'MONTO_INVALIDO' }));
  });
});

describe('buildPilotoTemplate · streak_alert (día −1)', () => {
  it('body: {{1}} nombre · {{2}} monto sin $ (la plantilla ya lo trae) · {{3}} fecha · {{4}} y {{5}} la misma racha', () => {
    const { bodyParams } = buildPilotoTemplate({ client: maria, template: { name: 'streak_alert', amount: '$1,500', dueDate: 'mañana, vie 30 oct' } });
    expect(bodyParams).toEqual(['María López', '1,500', 'mañana, vie 30 oct', '7', '7']);
  });

  it('el encabezado lleva solo el primer nombre (3ª palabra: PATERNO MATERNO NOMBRE), no el apellido', () => {
    const { headerText } = buildPilotoTemplate({ client: clienteBd, template: { name: 'streak_alert', amount: '750', dueDate: 'vie 30 oct' } });
    expect(headerText).toBe('MARIA');
  });

  it('con un solo apellido ("PATERNO NOMBRE") toma el nombre', () => {
    const { headerText } = buildPilotoTemplate({ client: { ...maria, name: 'LOPEZ MARIA' }, template: { name: 'streak_alert', amount: '750', dueDate: 'hoy' } });
    expect(headerText).toBe('MARIA');
  });

  it('con un nombre completo largo el encabezado cabe en 60 caracteres y el body lleva el nombre completo', () => {
    const largo = { ...maria, name: 'HERNANDEZ GUTIERREZ MARIA GUADALUPE' };
    const { headerText, bodyParams } = buildPilotoTemplate({ client: largo, template: { name: 'streak_alert', amount: '750', dueDate: 'vie 30 oct' } });
    expect(headerText).toBe('MARIA');
    expect(`Mañana toca tu pago, no rompas tu racha ${headerText}!`.length).toBeLessThanOrEqual(60);
    expect(bodyParams[0]).toBe('HERNANDEZ GUTIERREZ MARIA GUADALUPE');
  });

  it('due_date_action no lleva variable en el encabezado', () => {
    const { headerText } = buildPilotoTemplate({ client: maria, template: { name: 'due_date_action', amount: '750', dueDate: 'hoy' } });
    expect(headerText).toBeUndefined();
  });

  it('la vista previa trae los mismos valores que recibe el cliente', () => {
    const { preview } = buildPilotoTemplate({ client: clienteBd, template: { name: 'streak_alert', amount: '750', dueDate: 'vie 30 oct' } });
    expect(preview).toContain('*Mañana toca tu pago, no rompas tu racha MARIA!*');
    expect(preview).toContain('Hola LOPEZ HERNANDEZ MARIA GUADALUPE, mañana toca tu pago de $*750* (vence *vie 30 oct*).');
    expect(preview).toContain('*🔥 Tu racha: 7*, sigue así!');
    expect(preview).toContain('*7 pagos en tiempo y forma*');
  });
});

describe('buildPilotoTemplate · due_date_action (día 0)', () => {
  it('body: {{1}} nombre · {{2}} monto con $ · {{3}} fecha · {{4}} racha', () => {
    const { bodyParams } = buildPilotoTemplate({ client: maria, template: { name: 'due_date_action', amount: '$1,500', dueDate: 'hoy, jue 29 oct' } });
    expect(bodyParams).toEqual(['María López', '$1,500', 'hoy, jue 29 oct', '7']);
  });

  it.each([[undefined], [''], ['abc'], ['0']])('monto %s → MONTO_INVALIDO', (monto) => {
    expect(() => buildPilotoTemplate({ client: maria, template: { name: 'due_date_action', dueDate: 'hoy', ...(monto !== undefined && { amount: monto }) } }))
      .toThrow(expect.objectContaining({ pilotoCode: 'MONTO_INVALIDO' }));
  });

  it('sin fecha → FALTA_FECHA', () => {
    expect(() => buildPilotoTemplate({ client: maria, template: { name: 'due_date_action', amount: '750', dueDate: '  ' } }))
      .toThrow(expect.objectContaining({ pilotoCode: 'FALTA_FECHA' }));
  });
});

describe('buildPilotoTemplate · prox_credito_gancho (renovación)', () => {
  it('body: {{1}} nombre · {{2}} racha · {{3}} nivel · {{4}} límite SIN $ (el $ ya está en el texto)', () => {
    const { bodyParams } = buildPilotoTemplate({ client: maria, template: { name: 'prox_credito_gancho' } });
    expect(bodyParams).toEqual(['María López', '7', '2', '10,000']);
  });

  it('cliente con límite 0 (renovación no autorizada) → no se le puede mandar el gancho', () => {
    expect(() => buildPilotoTemplate({ client: { ...maria, limit: 0 }, template: { name: 'prox_credito_gancho' } }))
      .toThrow(expect.objectContaining({ pilotoCode: 'RENOVACION_NO_AUTORIZADA', status: 409 }));
  });

  it('no pide monto ni fecha (salen de BD) y el límite sale con un solo $', () => {
    const { preview } = buildPilotoTemplate({ client: maria, template: { name: 'prox_credito_gancho' } });
    expect(preview).toContain('Tu nuevo límite disponible: *$10,000.*');
    expect(preview).not.toContain('$$');
  });
});

// Fijan lo que hoy manda cada plantilla ANTES del arrastre de DomainError (spec-12, "No rompan nada"): parámetros,
// encabezado y vista previa completos. due_date_action y prox_credito_gancho: texto dado de alta en Meta
// (PILOTO_DROGA_DEL_PAGO.md §2.2 y §2.3). streak_alert (encabezado con variable, 5 parámetros) y
// faltan_dos_dias_pago_racha: su versión vigente en Meta no está en ese documento; se fija la del mapper.
describe('buildPilotoTemplate · cada plantilla completa (parámetros, encabezado y vista previa)', () => {
  const beneficio = 'un límite más alto en tu próximo crédito';

  it('faltan_dos_dias_pago_racha', () => {
    expect(buildPilotoTemplate({ client: clienteBd, template: { name: 'faltan_dos_dias_pago_racha', amount: '750', benefit: beneficio } })).toStrictEqual({
      bodyParams: ['MARIA', '750', '7', beneficio],
      preview:
        '*¡No rompas tu racha!*\n\n' +
        'Hola _MARIA,_ en *2 días toca tu pago de: $750* 🗓️\n\n' +
        '🔥 Llevas *7 pagos* seguidos a tiempo.\n' +
        `Si acumulas pagos en tiempo y forma, aumenta tu racha y con eso puedes desbloquear: *${beneficio}* 🎁\n\n` +
        'Mantén tu racha 🔥 y sube de nivel con TandaYa 💪\n' +
        '_Beneficios sujetos a aprobación._'
    });
  });

  it('streak_alert', () => {
    expect(buildPilotoTemplate({ client: clienteBd, template: { name: 'streak_alert', amount: '$1,500', dueDate: 'vie 30 oct' } })).toStrictEqual({
      headerText: 'MARIA',
      bodyParams: ['LOPEZ HERNANDEZ MARIA GUADALUPE', '1,500', 'vie 30 oct', '7', '7'],
      preview:
        '*Mañana toca tu pago, no rompas tu racha MARIA!*\n\n' +
        'Hola LOPEZ HERNANDEZ MARIA GUADALUPE, mañana toca tu pago de $*1,500* (vence *vie 30 oct*).\n\n' +
        '*🔥 Tu racha: 7*, sigue así!\n\n' +
        '¡Llevas una racha de *7 pagos en tiempo y forma*! 🔥 Así es como subes de nivel con TandaYa. No la rompas 💪'
    });
  });

  it('due_date_action (texto de Meta §2.2)', () => {
    expect(buildPilotoTemplate({ client: maria, template: { name: 'due_date_action', amount: '1500', dueDate: 'hoy, jue 29 oct' } })).toStrictEqual({
      bodyParams: ['María López', '$1,500', 'hoy, jue 29 oct', '7'],
      preview:
        '*¡No rompas tu racha de pago!*\n\n' +
        'Hola María López, hoy toca tu pago 💪\n\n' +
        'Monto del pago: $1,500\n' +
        'Vence: hoy, jue 29 oct\n\n' +
        '🔥 Tu racha: 7\n\n' +
        '¡Llevas una racha de 7 pagos en tiempo y forma! 🔥 Así es como subes de nivel con TandaYa. ¡Sigue así!'
    });
  });

  it('prox_credito_gancho (texto de Meta §2.3)', () => {
    expect(buildPilotoTemplate({ client: maria, template: { name: 'prox_credito_gancho' } })).toStrictEqual({
      bodyParams: ['María López', '7', '2', '10,000'],
      preview:
        '🔥 María López, *¡Tu siguiente impulso te espera!*\n\n' +
        '🔥 Por tu racha de *7 pagos* en tiempo y forma, obtuviste el *Nivel 2* con TandaYa y tu cofre digital está casi lleno. 🚀\n\n' +
        'Si renuevas y llegas a *3 créditos seguidos bien pagados*, al tercero *subes* de nivel por tu buen comportamiento y te pueden abrir *mejores condiciones*.\n\n' +
        '💰 Tu nuevo límite disponible: *$10,000.*\n' +
        '¿Listo para cargar tu siguiente Tanda?'
    });
  });
});

describe('primer nombre y nombre de plantilla: bordes', () => {
  it.each([
    { label: 'una sola palabra', nombre: 'MARIA' },
    { label: 'espacios de más entre y alrededor de las palabras', nombre: '  LOPEZ   HERNANDEZ  MARIA  GUADALUPE ' }
  ])('primer nombre con $label → MARIA', ({ nombre }) => {
    const { headerText } = buildPilotoTemplate({ client: { ...maria, name: nombre }, template: { name: 'streak_alert', amount: '750', dueDate: 'hoy' } });
    expect(headerText).toBe('MARIA');
  });

  it('el nombre de plantilla del panel se recorta antes de validarlo', () => {
    expect(parsePilotoTemplateName({ rawName: '  streak_alert ' })).toBe('streak_alert');
  });

  it('plantilla que no es del piloto → PLANTILLA_INVALIDA (400)', () => {
    expect(() => parsePilotoTemplateName({ rawName: 'recordatorio_de_pago1' })).toThrow(
      expect.objectContaining({ pilotoCode: 'PLANTILLA_INVALIDA', code: 'PLANTILLA_INVALIDA', status: 400 })
    );
  });
});
