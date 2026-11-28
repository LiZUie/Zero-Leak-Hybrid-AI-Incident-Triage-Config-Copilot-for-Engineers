const REDACTION_RULES = [
  {
    type: 'Private Key Block',
    regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    placeholder: '<REDACTED_PRIVATE_KEY>',
  },
  {
    type: 'AWS Access Key ID',
    regex: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g,
    placeholder: '<REDACTED_AWS_KEY_ID>',
  },
  {
    type: 'Database URI Credentials',
    regex: /\b((?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/)([^:\s]+):([^@\s]+)@([^\s]+)/gi,
    placeholder: '<REDACTED_USER>:<REDACTED_PASS>',
    replaceFn: (_, proto, _user, _pass, hostPath) => `${proto}<REDACTED_USER>:<REDACTED_PASS>@${hostPath}`,
  },
  {
    type: 'Bearer / JWT Token',
    regex: /(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi,
    placeholder: '<REDACTED_BEARER_TOKEN>',
    replaceFn: (_, prefix) => `${prefix}<REDACTED_BEARER_TOKEN>`,
  },
  {
    type: 'Cisco / OSPF Auth Key',
    regex: /((?:message-digest-key\s+\d+\s+md5|authentication-key|secret|password)\s+(?:0|5|7|8|9)?\s*)([^\s\n]+)/gi,
    placeholder: '<REDACTED_NETWORK_SECRET>',
    replaceFn: (_, prefix) => `${prefix}<REDACTED_NETWORK_SECRET>`,
  },
  {
    type: 'Secret / Password Env Var',
    regex: /\b([A-Z0-9_]*(?:SECRET|PASSWORD|PASSWD|TOKEN|API_KEY|ACCESS_KEY|PRIVATE_KEY)[A-Z0-9_]*)\s*[:=]\s*([^\s\n'"]+)/gi,
    placeholder: '<REDACTED_SECRET>',
    replaceFn: (_, key) => `${key}=<REDACTED_SECRET>`,
  },
  {
    type: 'Private IPv4 (RFC1918)',
    regex: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3})\b/g,
    placeholder: '<INTERNAL_IP>',
  },
  {
    type: 'Email Address (PII)',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    placeholder: '<REDACTED_EMAIL>',
  },
];

function maskPreview(raw) {
  if (!raw || raw.length <= 8) return '***';
  return `${raw.slice(0, 4)}...${raw.slice(-3)}`;
}

export function sanitizeLogsLocally(rawText) {
  if (!rawText || !rawText.trim()) {
    return { sanitizedText: '', redactions: [], totalRedacted: 0 };
  }

  let output = rawText;
  const redactions = [];

  for (const rule of REDACTION_RULES) {
    const matches = [...output.matchAll(rule.regex)];
    if (matches.length === 0) continue;

    for (const match of matches) {
      redactions.push({
        type: rule.type,
        preview: maskPreview(match[0]),
        replacement: rule.placeholder || '<REDACTED_CREDENTIAL>',
      });
    }

    if (rule.replaceFn) {
      output = output.replace(rule.regex, rule.replaceFn);
    } else {
      output = output.replace(rule.regex, rule.placeholder);
    }
  }

  return {
    sanitizedText: output,
    redactions,
    totalRedacted: redactions.length,
  };
}
