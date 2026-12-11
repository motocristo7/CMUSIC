export type SecurityViolationType = 'phone' | 'email' | 'social' | 'external_link';

export interface SecurityCheckResult {
  allowed: boolean;
  violations: SecurityViolationType[];
  warningMessage: string | null;
  isPaymentQuery: boolean;
  paymentGuidance: string | null;
}

const VIOLATION_LABELS: Record<SecurityViolationType, string> = {
  phone: 'números de teléfono',
  email: 'correos electrónicos',
  social: 'redes sociales o mensajería externa',
  external_link: 'enlaces externos',
};

const SPELLED_NUMBER_WORDS =
  /\b(?:cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\b(?:[\s,.-]+\b(?:cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\b){4,}/i;

/**
 * Strict anti-bypass detector for Tienda CMUSIC:
 * Prohibits phone numbers, emails, social media handles/mentions, and external links.
 */
export function inspectStoreTextSecurity(rawText: string): SecurityCheckResult {
  const text = rawText.trim();
  const violations: SecurityViolationType[] = [];

  if (!text) {
    return {
      allowed: true,
      violations: [],
      warningMessage: null,
      isPaymentQuery: false,
      paymentGuidance: null,
    };
  }

  // 1. External links / URLs / domains
  const hasExternalLink =
    /(?:https?:\/\/|www\.)\S+/i.test(text) ||
    /\b(?:wa\.me|t\.me|bit\.ly|tinyurl\.com|linktr\.ee|youtu\.be|instagram\.com|facebook\.com|fb\.me|tiktok\.com|twitter\.com|x\.com|mercadolibre|olx)\b/i.test(
      text
    ) ||
    /\b[a-z0-9-]{2,}\.(?:com|net|org|ve|co|es|io|me|app|shop|store|online|xyz|info)\b/i.test(
      text
    );

  if (hasExternalLink) {
    violations.push('external_link');
  }

  // 2. Email addresses (including obfuscated "arroba" or provider hints)
  const hasEmail =
    /[a-z0-9._%+-]+\s*(?:@|\[\s*at\s*\]|\(\s*at\s*\)|\barroba\b)\s*[a-z0-9.-]+/i.test(text) ||
    /\b(?:gmail|hotmail|outlook|yahoo|icloud|protonmail)\b/i.test(text);

  if (hasEmail) {
    violations.push('email');
  }

  // 3. Phone numbers (Venezuelan 0412/0414/0424/0416/0426/+58, international, spaced/dashed, or spelled out)
  const digitsOnlyRuns = text.match(/(?:\+?\d[\d\s().-]{6,}\d)/g) ?? [];
  const hasNumericPhone = digitsOnlyRuns.some((run) => {
    const digits = run.replace(/\D/g, '');
    // Avoid false positives on prices like "$1,250.00" or year ranges; phone numbers have >= 7 digits
    return digits.length >= 7 && digits.length <= 15;
  });
  const hasVzlaPrefix = /\b(?:\+?58[\s.-]*)?0?4(?:12|14|16|24|26)\b/i.test(text);
  const hasSpelledPhone = SPELLED_NUMBER_WORDS.test(text);

  if (hasNumericPhone || hasVzlaPrefix || hasSpelledPhone) {
    violations.push('phone');
  }

  // 4. Social media handles & off-platform messaging apps
  const hasSocialHandle = /(?:^|[\s(])@[a-z0-9._]{2,30}\b/i.test(text);
  const hasSocialPlatform =
    /\b(?:whatsapp|whasap|wasap|wsp|wp|insta|instagram|ig|tiktok|tik\s*tok|facebook|fb|telegram|tg|twitter|snapchat|discord|messenger|dm\s+por|escr[ií]beme\s+al\s+privado|mi\s+n[uú]mero|mi\s+tel[eé]fono|mi\s+correo|mi\s+cel)\b/i.test(
      text
    );

  if (hasSocialHandle || hasSocialPlatform) {
    violations.push('social');
  }

  // 5. Payment questions or alternative/external payment method suggestions
  const isPaymentQuery =
    /\b(?:c[oó]mo\s+(?:se\s+)?pag(?:a|o|ar)|m[eé]todo(?:s)?\s+de\s+pago|forma(?:s)?\s+de\s+pago|pagar|pago\s*m[oó]vil|zelle|paypal|binance|usdt|cripto|transferencia|efectivo|divisas|bol[ií]vares|por\s+fuera|pago\s+directo|otro\s+m[eé]todo|cu[aá]l\s+es\s+la\s+cuenta|datos\s+bancarios|garant[ií]a)\b/i.test(
      text
    );

  const paymentGuidance = isPaymentQuery
    ? 'Aviso oficial de seguridad: La garantía de compra de Tienda CMUSIC SOLO es válida pagando a través del sistema oficial de la plataforma. No aceptamos ni respaldamos pagos externos, transferencias directas fuera del sistema ni acuerdos por otros métodos.'
    : null;

  let warningMessage: string | null = null;
  if (violations.length > 0) {
    const listed = violations.map((v) => VIOLATION_LABELS[v]).join(', ');
    warningMessage = `Bloqueado por seguridad de la plataforma: está estrictamente prohibido compartir ${listed}. Toda consulta y compra debe realizarse únicamente dentro del sistema oficial de Tienda CMUSIC.`;
  }

  return {
    allowed: violations.length === 0,
    violations,
    warningMessage,
    isPaymentQuery,
    paymentGuidance,
  };
}

/**
 * Generates an authoritative response from the CMUSIC Store Security Assistant.
 */
export function generateSecurityAssistantReply(userText: string): {
  reply: string;
  blocked: boolean;
} {
  const check = inspectStoreTextSecurity(userText);

  if (!check.allowed) {
    const listed = check.violations.map((v) => VIOLATION_LABELS[v]).join(', ');
    const extraPayment = check.isPaymentQuery
      ? '\n\nAdemás, recuerda que la garantía de compra solo es válida pagando a través del sistema oficial de la plataforma.'
      : '';
    return {
      blocked: true,
      reply: `Mensaje bloqueado. Como asistente de seguridad de Tienda CMUSIC, prohíbo estrictamente compartir ${listed}. Para proteger tu compra y tu cuenta, mantén toda comunicación y transacción exclusivamente dentro de la plataforma.${extraPayment}`,
    };
  }

  if (check.isPaymentQuery) {
    return {
      blocked: false,
      reply:
        'Para proteger tu compra de instrumentos musicales, todos los pagos deben realizarse exclusivamente mediante el botón oficial "Pagar con Garantía Oficial CMUSIC" dentro de la publicación. Te indico expresamente que la garantía de compra solo es válida pagando a través del sistema oficial de la plataforma; cualquier pago externo o por otro método queda fuera de nuestra protección.',
    };
  }

  if (/\b(?:env[ií]o|entrega|retiro|garant[ií]a|estafa|segur|proteg|norma|regla)\b/i.test(userText)) {
    return {
      blocked: false,
      reply:
        'Nuestra prioridad absoluta es proteger a compradores y vendedores de instrumentos musicales en Tienda CMUSIC: 1) Está estrictamente prohibido compartir teléfonos, correos, redes sociales o enlaces externos. 2) La garantía de compra solo es válida pagando a través del sistema oficial de la plataforma. 3) Toda publicación pasa por verificación de fotos con fondo blanco.',
    };
  }

  return {
    blocked: false,
    reply:
      'Soy el Asistente de Seguridad de Tienda CMUSIC. Puedes consultarme sobre las reglas de protección de la tienda o cómo comprar de forma segura. Recuerda que está estrictamente prohibido compartir teléfonos, correos, redes sociales o enlaces externos, y que la garantía de compra solo es válida pagando a través del sistema oficial de la plataforma.',
  };
}
