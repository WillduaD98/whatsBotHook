// Tests de la traducción del rechazo de Meta a un error del piloto que se muestra en el panel.
import { describe, it, expect } from 'vitest';
import { toPilotoErrorFromMeta } from '../mappers/metaTemplateError.mapper';

describe('toPilotoErrorFromMeta', () => {
  it.each([
    [132000, 'META_VARIABLES_NO_COINCIDEN'],
    [131008, 'META_VARIABLES_NO_COINCIDEN'],
    [132012, 'META_VARIABLES_NO_COINCIDEN'],
    [132001, 'META_PLANTILLA_NO_EXISTE'],
    [132005, 'META_TEXTO_MUY_LARGO'],
    [132015, 'META_PLANTILLA_PAUSADA'],
    [132016, 'META_PLANTILLA_PAUSADA']
  ])('código de Meta %i → %s', (code, esperado) => {
    expect(toPilotoErrorFromMeta({ response: { error: { code, message: 'x' } } })?.code).toBe(esperado);
  });

  it('el detalle trae el código y la descripción de Meta (details tiene prioridad sobre message)', () => {
    const traducido = toPilotoErrorFromMeta({ response: {
      error: { code: 132000, message: '(#132000) Number of parameters does not match', error_data: { details: 'header: expected 1, got 0' } }
    } });
    expect(traducido?.detail).toBe('#132000 header: expected 1, got 0');
  });

  it('un código que no conocemos igual se muestra, como META_RECHAZO con la descripción de Meta', () => {
    expect(toPilotoErrorFromMeta({ response: { error: { code: 190, message: 'Invalid OAuth access token' } } })).toEqual({
      code: 'META_RECHAZO',
      detail: '#190 Invalid OAuth access token'
    });
  });

  it('sin respuesta de Meta (red, timeout) → null: sigue siendo un 500', () => {
    expect(toPilotoErrorFromMeta({ response: undefined })).toBeNull();
    expect(toPilotoErrorFromMeta({ response: {} })).toBeNull();
  });

  // Fijan la forma completa ANTES de la ronda 5b (PilotoErrorDeMeta a inglés): solo puede cambiar el nombre de los campos.
  it('código conocido → traducción completa: error del piloto y detalle "#<código> <descripción>"', () => {
    expect(toPilotoErrorFromMeta({ response: { error: { code: 132005, message: 'Param text too long' } } })).toStrictEqual({
      code: 'META_TEXTO_MUY_LARGO',
      detail: '#132005 Param text too long'
    });
  });

  it('error sin código → META_RECHAZO con "#?" en el detalle', () => {
    expect(toPilotoErrorFromMeta({ response: { error: { message: 'Something went wrong' } } })).toStrictEqual({
      code: 'META_RECHAZO',
      detail: '#? Something went wrong'
    });
  });

  it('sin details ni message → "sin descripción"', () => {
    expect(toPilotoErrorFromMeta({ response: { error: { code: 132000 } } })).toStrictEqual({
      code: 'META_VARIABLES_NO_COINCIDEN',
      detail: '#132000 sin descripción'
    });
  });

  it('error_data sin details → usa message', () => {
    expect(toPilotoErrorFromMeta({ response: { error: { code: 132001, message: 'template name does not exist', error_data: {} } } })).toStrictEqual({
      code: 'META_PLANTILLA_NO_EXISTE',
      detail: '#132001 template name does not exist'
    });
  });
});
