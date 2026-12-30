export const CONTACT_LIMITS = { email: 254, message: 5000 } as const;

/** « email » : null quand la personne n'attend pas de réponse. */
interface ContactMessage { email: string | null; message: string }

const EMAIL = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;

/** Renvoie un message nettoyé, ou null s'il est vide ou trop long, ou si l'adresse laissée est fausse. */
export function parseContact(body: unknown): ContactMessage | null {
    if (typeof body !== 'object' || body === null) return null;
    const read = (key: string) => {
        const value = (body as Record<string, unknown>)[key];
        return typeof value === 'string' ? value.trim() : '';
    };
    const [email, message] = [read('email'), read('message')];
    if (!message || message.length > CONTACT_LIMITS.message) return null;
    if (email && (email.length > CONTACT_LIMITS.email || !EMAIL.test(email))) return null;
    return { email: email || null, message };
}

const escapeHtml = (text: string) =>
    text.replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);

/** Début du message, pour le reconnaître dans la boîte de réception. */
const PREVIEW = 60;

/** E-mail reçu par le propriétaire du site, en version texte et HTML. */
export function contactEmail({ email, message }: ContactMessage) {
    const line = message.replace(/\s+/g, ' ');
    const note = email ? `Réponds à cet e-mail pour écrire directement à ${email}.` : "Pas d'adresse laissée : cette personne n'attend pas de réponse.";
    return {
        subject: `[Sakugaa] ${line.length > PREVIEW ? `${line.slice(0, PREVIEW).trimEnd()}…` : line}`,
        text: `${message}\n\n--\n${note}`,
        html: `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:24px 16px;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;padding:28px">
<p style="margin:0 0 20px;font-size:20px;font-weight:bold">Nouveau message</p>
<div style="border-top:1px solid #e5e7eb;padding:20px 0;font-size:16px;line-height:1.6;white-space:pre-wrap;word-break:break-word">${escapeHtml(message)}</div>
<p style="margin:0;border-top:1px solid #e5e7eb;padding-top:16px;font-size:13px;color:#6b7280">${escapeHtml(note)}</p>
</div></body></html>`,
    };
}
